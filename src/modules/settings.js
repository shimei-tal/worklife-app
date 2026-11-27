/* 数据与设置：数据概况、导出、导入校验与回滚、回收站、偏好、风险提示 */
window.App = window.App || {};
App.views = App.views || {};

App.settings = (function () {
  /** 组装导出数据 */
  function buildExport() {
    return App.store.exportPayload();
  }

  /** 生成导出文件名：worklife-backup-YYYY-MM-DD.json */
  function exportFileName(date) {
    const day = date || App.clock.todayIso();
    return 'worklife-backup-' + day + '.json';
  }

  /** 导出为字符串（浏览器里会下载，这里只负责内容） */
  function exportText() {
    return JSON.stringify(buildExport(), null, 2);
  }

  /**
   * 校验导入文本
   * 返回 { ok, error, payload, preview }
   */
  function parseImport(text) {
    let payload;
    try {
      payload = JSON.parse(String(text || ''));
    } catch (err) {
      return { ok: false, error: '文件不是合法的 JSON，无法读取' };
    }
    const check = App.schema.validate(payload);
    if (!check.ok) return { ok: false, error: check.error };

    const preview = App.schema.MODULES.map(function (m) {
      return {
        key: m,
        label: App.schema.MODULE_LABEL[m],
        count: App.schema.moduleCount(m, payload.data[m])
      };
    });
    return { ok: true, payload: payload, preview: preview, version: check.version };
  }

  /**
   * 执行导入。调用前必须已经通过 parseImport。
   * 会先强制存快照，失败则回滚到快照内容。
   */
  function applyImport(payload) {
    const check = App.schema.validate(payload);
    if (!check.ok) return { ok: false, error: check.error };

    // 覆盖前先留一份当前状态
    const backup = App.store.snapshot();
    const before = {};
    App.schema.MODULES.forEach(function (m) { before[m] = App.store.read(m); });

    try {
      App.schema.MODULES.forEach(function (m) {
        App.store.write(m, payload.data[m]);
      });
    } catch (err) {
      // 回滚
      App.schema.MODULES.forEach(function (m) {
        try { App.store.write(m, before[m]); } catch (e) { /* 尽力而为 */ }
      });
      return { ok: false, error: '写入过程中出错，已恢复导入前的数据：' + (err && err.message ? err.message : String(err)) };
    }

    return { ok: true, snapshotTakenAt: backup ? backup.takenAt : null, modules: App.schema.MODULES.slice() };
  }

  /** 导入统计：各模块条数 */
  function dataOverview() {
    const data = {};
    App.schema.MODULES.forEach(function (m) {
      data[m] = {
        label: App.schema.MODULE_LABEL[m],
        count: App.schema.moduleCount(m, App.store.read(m))
      };
    });
    const trash = App.store.read('trash');
    const meta = App.store.read('meta');
    return {
      modules: data,
      trashCount: (trash.items || []).length,
      lastModified: meta.lastModified,
      lastExportAt: meta.lastExportAt,
      usageBytes: App.store.usageBytes(),
      snapshots: App.store.listSnapshots().map(function (s) {
        return { index: s.index, takenAt: s.takenAt };
      })
    };
  }

  function markExported() {
    App.store.update('meta', function (m) {
      m.lastExportAt = App.clock.nowIsoString();
      return m;
    });
  }

  /* ---------- 回收站 ---------- */
  function trashItems(module) {
    const items = (App.store.read('trash').items || []).slice();
    const filtered = module ? items.filter(function (t) { return t.module === module; }) : items;
    return filtered.sort(function (a, b) {
      return String(b.deletedAt).localeCompare(String(a.deletedAt));
    });
  }

  function restoreTrash(trashId) {
    const trash = App.store.read('trash');
    const entry = (trash.items || []).filter(function (t) { return t.trashId === trashId; })[0];
    if (!entry) return { ok: false, error: '回收站里没有这一条' };

    const module = entry.module;
    const item = entry.item;

    try {
      if (module === 'memo') {
        App.store.update('memo', function (d) { d.items.push(item); });
      } else if (module === 'plan') {
        App.store.update('plan', function (d) { d.items.push(item); });
      } else if (module === 'media') {
        App.store.update('media', function (d) {
          if (item && 'column' in item) d.cards.push(item);
          else d.records.push(item);
        });
      } else if (module === 'dev') {
        App.store.update('dev', function (d) {
          if (item && 'projectId' in item) d.requests.push(item);
          else d.projects.push(item);
        });
      } else if (module === 'consult') {
        App.store.update('consult', function (d) {
          if (item && 'clientId' in item && 'points' in item) d.logs.push(item);
          else if (item && 'clientId' in item) d.cases.push(item);
          else d.clients.push(item);
        });
      } else if (module === 'fitness') {
        App.store.update('fitness', function (d) { d.records.push(item); });
      } else if (module === 'play') {
        App.store.update('play', function (d) {
          if (item && 'weekHours' in item) d.playing.push(item);
          else if (item && 'status' in item) d.playing.push(item);
          else d.wishlist.push(item);
        });
      } else if (module === 'food') {
        App.store.update('food', function (d) {
          const day = item.date;
          if (!d.days[day]) d.days[day] = { breakfast: [], lunch: [], dinner: [], snack: [] };
          if (!Array.isArray(d.days[day][item.meal])) d.days[day][item.meal] = [];
          d.days[day][item.meal].push(item.text);
        });
      } else {
        return { ok: false, error: '不支持恢复这个模块的条目' };
      }
    } catch (err) {
      return { ok: false, error: '恢复失败：' + (err && err.message ? err.message : String(err)) };
    }

    App.store.update('trash', function (d) {
      d.items = (d.items || []).filter(function (t) { return t.trashId !== trashId; });
    });
    return { ok: true, module: module };
  }

  function purgeTrash(trashId) {
    let removed = false;
    App.store.update('trash', function (d) {
      const before = (d.items || []).length;
      d.items = (d.items || []).filter(function (t) { return t.trashId !== trashId; });
      removed = d.items.length !== before;
    });
    return removed;
  }

  function emptyTrash() {
    let count = 0;
    App.store.update('trash', function (d) {
      count = (d.items || []).length;
      d.items = [];
    });
    return count;
  }

  /* ---------- 偏好 ---------- */
  function getPrefs() {
    const p = App.store.read('prefs') || {};
    return {
      weekStart: p.weekStart === 0 ? 0 : 1,
      fitnessGoal: Number(p.fitnessGoal) > 0 ? Number(p.fitnessGoal) : 2,
      defaultSort: p.defaultSort || 'time'
    };
  }

  function setPrefs(patch) {
    const next = Object.assign(getPrefs(), patch);
    if (next.weekStart !== 0 && next.weekStart !== 1) return { ok: false, error: '一周起始日只能是周一或周日' };
    if (!(Number(next.fitnessGoal) > 0)) return { ok: false, error: '健身周目标要大于 0' };
    App.store.update('prefs', function () { return next; });
    return { ok: true, prefs: next };
  }

  return {
    buildExport: buildExport,
    exportFileName: exportFileName,
    exportText: exportText,
    parseImport: parseImport,
    applyImport: applyImport,
    dataOverview: dataOverview,
    markExported: markExported,
    trashItems: trashItems,
    restoreTrash: restoreTrash,
    purgeTrash: purgeTrash,
    emptyTrash: emptyTrash,
    getPrefs: getPrefs,
    setPrefs: setPrefs
  };
})();