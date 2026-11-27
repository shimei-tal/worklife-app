/* 存储层：按模块分键读写 + 快照 + 订阅。模块之间只通过这里读写数据。 */
window.App = window.App || {};

App.store = (function () {
  const S = App.schema;
  const MAX_SNAPSHOTS = 3;
  const SNAPSHOT_EVERY = 5; // 每 N 次写入滚动存一份快照

  let backend = null; // 可被测试替换
  const pending = {};

  function getBackend() {
    if (backend) return backend;
    try {
      backend = window.localStorage;
    } catch (err) {
      backend = null;
    }
    return backend;
  }

  function useBackend(b) { backend = b; }

  function resetBackend() { backend = null; }

  function rawGet(key) {
    const be = getBackend();
    if (!be) return null;
    try { return be.getItem(key); } catch (err) { return null; }
  }

  function rawSet(key, value) {
    const be = getBackend();
    if (!be) return false;
    try { be.setItem(key, value); return true; }
    catch (err) {
      console.error('[store] 写入失败', err);
      return false;
    }
  }

  function rawRemove(key) {
    const be = getBackend();
    if (!be) return;
    try { be.removeItem(key); } catch (err) { /* ignore */ }
  }

  function clone(value) {
    if (value === undefined) return undefined;
    return JSON.parse(JSON.stringify(value));
  }

  function fullKey(key) {
    return S.KEYS[key] || key;
  }

  /** 读取模块数据；不存在或损坏时返回模板 */
  function read(key) {
    const k = fullKey(key);
    const raw = rawGet(k);
    if (raw === null) {
      const t = S.template(key);
      return t === null ? null : t;
    }
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') throw new Error('bad data');
      return parsed;
    } catch (err) {
      console.error('[store] 数据损坏，已回退为空模板：' + k, err);
      const t = S.template(key);
      return t === null ? null : t;
    }
  }

  function serialize(key, value) {
    const k = fullKey(key);
    const text = JSON.stringify(value);
    // localStorage 通常 5MB / 键不设限；单键 1.5MB 以上做预警
    if (text.length > 1.5 * 1024 * 1024) {
      console.warn('[store]「' + k + '」体积已超过 1.5MB，建议导出一份备份后清理历史数据');
    }
    return text;
  }

  function afterWrite(key) {
    const meta = read('meta');
    meta.lastModified = App.clock.nowIsoString();
    meta.writeCount = (Number(meta.writeCount) || 0) + 1;
    meta.schemaVersion = S.VERSION;
    rawSet(S.KEYS.meta, JSON.stringify(meta));

    if (meta.writeCount % SNAPSHOT_EVERY === 0) snapshot(false);

    App.events.emit('store:changed', { key: key, meta: meta });
  }

  /** 整体覆盖写入 */
  function write(key, value) {
    const k = fullKey(key);
    const text = serialize(key, value);
    const ok = rawSet(k, text);
    if (!ok) throw new Error('本地存储写入失败，可能是浏览器存储空间已满');
    afterWrite(key);
    return value;
  }

  /** 函数式更新：fn 收到当前值（可安全修改），返回值即新值 */
  function update(key, fn) {
    const current = read(key);
    const draft = current === null ? S.template(key) : clone(current);
    const returned = fn(draft);
    // 允许两种写法：直接改 draft，或返回一个新对象
    const next = returned === undefined ? draft : returned;
    write(key, next);
    return clone(next);
  }

  function remove(key) {
    rawRemove(fullKey(key));
    afterWrite(key);
  }

  const snapKey = function (index) { return S.KEYS.snap + index; };

  function takeSnapshotPayload() {
    const data = {};
    S.MODULES.forEach(function (m) { data[m] = read(m); });
    return { schemaVersion: S.VERSION, takenAt: App.clock.nowIsoString(), data: data };
  }

  /** 存一份快照，滚动保留 3 份（0 为最新） */
  function snapshot() {
    try {
      // 0 -> 1, 1 -> 2, 新数据写入 0
      for (let i = MAX_SNAPSHOTS - 1; i > 0; i--) {
        const prev = rawGet(snapKey(i - 1));
        if (prev !== null) rawSet(snapKey(i), prev);
      }
      const payload = takeSnapshotPayload();
      rawSet(snapKey(0), JSON.stringify(payload));
      return payload;
    } catch (err) {
      console.error('[store] 生成快照失败', err);
      return null;
    }
  }

  function listSnapshots() {
    const out = [];
    for (let i = 0; i < MAX_SNAPSHOTS; i++) {
      const raw = rawGet(snapKey(i));
      if (raw === null) continue;
      try {
        const parsed = JSON.parse(raw);
        out.push({ index: i, takenAt: parsed.takenAt, data: parsed.data });
      } catch (err) { /* 跳过损坏快照 */ }
    }
    return out;
  }

  /** 从快照恢复；default 0 表示最新一份 */
  function restoreSnapshot(index) {
    const raw = rawGet(snapKey(index));
    if (raw === null) return { ok: false, error: '这份快照不存在' };
    let parsed;
    try { parsed = JSON.parse(raw); }
    catch (err) { return { ok: false, error: '快照内容损坏，无法读取' }; }
    if (!parsed || !parsed.data) return { ok: false, error: '快照内容不完整' };
    // 恢复前先给当前状态留一份
    snapshot();
    S.MODULES.forEach(function (m) {
      if (parsed.data[m] !== undefined) rawSet(S.KEYS[m], JSON.stringify(parsed.data[m]));
    });
    afterWrite('snapshot');
    return { ok: true, takenAt: parsed.takenAt };
  }

  function exportPayload() {
    const data = {};
    S.MODULES.forEach(function (m) { data[m] = read(m); });
    return {
      app: 'worklife',
      schemaVersion: S.VERSION,
      exportedAt: App.clock.nowIsoString(),
      data: data
    };
  }

  function allKeys() {
    return Object.keys(S.KEYS).filter(function (k) { return k !== 'snap'; }).map(function (k) { return S.KEYS[k]; });
  }

  function usageBytes() {
    let total = 0;
    allKeys().forEach(function (k) {
      const v = rawGet(k);
      if (v) total += v.length;
    });
    return total;
  }

  function subscribe(fn) { return App.events.on('store:changed', fn); }

  /** 清空全部业务数据（保留偏好），用于「重来一次」与验收测试 */
  function clearAll() {
    S.MODULES.forEach(function (m) { rawRemove(S.KEYS[m]); });
    rawRemove(S.KEYS.trash);
    afterWrite('clear');
  }

  return {
    read: read,
    write: write,
    update: update,
    remove: remove,
    subscribe: subscribe,
    snapshot: snapshot,
    listSnapshots: listSnapshots,
    restoreSnapshot: restoreSnapshot,
    exportPayload: exportPayload,
    usageBytes: usageBytes,
    clearAll: clearAll,
    useBackend: useBackend,
    resetBackend: resetBackend,
    _rawGet: rawGet,
    _rawSet: rawSet,
    _clone: clone
  };
})();