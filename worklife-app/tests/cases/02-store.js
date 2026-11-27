/* 测试用例：存储层、快照、订阅、schema */
const { TR, App, env } = global.__WL_TEST__;
const { describe, it, beforeEach, assert } = TR;

describe('core/store 存储层', () => {
  beforeEach(() => env.reset());

  it('未写入时读取返回模板', () => {
    const plan = App.store.read('plan');
    assert.deepEqual(plan, { items: [] });
    const media = App.store.read('media');
    assert.equal(media.cards.length, 0);
    assert.equal(media.records.length, 0);
  });

  it('写入后能读到相同内容', () => {
    App.store.write('home', { daily: { '2026-11-27': { oneLine: '剪视频' } } });
    const home = App.store.read('home');
    assert.equal(home.daily['2026-11-27'].oneLine, '剪视频');
  });

  it('读取返回独立副本，修改不影响存储', () => {
    App.store.write('plan', { items: [{ id: 'p1', title: 'A' }] });
    const a = App.store.read('plan');
    a.items.push({ id: 'p2', title: 'B' });
    const b = App.store.read('plan');
    assert.equal(b.items.length, 1);
  });

  it('update 基于当前值做函数式修改', () => {
    App.store.update('plan', d => { d.items.push({ id: 'x', title: '第一' }); });
    App.store.update('plan', d => { d.items.push({ id: 'y', title: '第二' }); });
    const plan = App.store.read('plan');
    assert.equal(plan.items.length, 2);
    assert.equal(plan.items[1].title, '第二');
  });

  it('写入后 meta.lastModified 被更新', () => {
    assert.isNull(App.store.read('meta').lastModified);
    App.store.write('plan', { items: [] });
    assert.isNotNull(App.store.read('meta').lastModified);
  });

  it('writeCount 随写入累加', () => {
    App.store.write('plan', { items: [] });
    App.store.write('plan', { items: [] });
    assert.equal(App.store.read('meta').writeCount, 2);
  });

  it('订阅者在写入时收到通知', () => {
    let calls = 0;
    let lastKey = null;
    const off = App.store.subscribe(payload => { calls++; lastKey = payload.key; });
    App.store.write('food', { days: {} });
    off();
    App.store.write('food', { days: {} });
    assert.equal(calls, 1);
    assert.equal(lastKey, 'food');
  });

  it('数据损坏时回退为空模板而不是崩溃', () => {
    env.storage.setItem('worklife.plan', '{不是合法json');
    const plan = App.store.read('plan');
    assert.deepEqual(plan, { items: [] });
  });

  it('连续写入后滚动保留 3 份快照', () => {
    for (let i = 0; i < 5; i++) {
      App.store.update('plan', d => { d.items.push({ id: 'p' + i, title: 'T' + i }); });
    }
    const snaps = App.store.listSnapshots();
    assert.equal(snaps.length, 1);
    assert.equal(snaps[0].index, 0);
    assert.isNotNull(snaps[0].takenAt);
    // 第 5 次写入时快照里已有 5 条
    assert.equal(snaps[0].data.plan.items.length, 5);
  });

  it('第 5 / 10 / 15 次写入各生成一份快照', () => {
    for (let i = 1; i <= 5; i++) App.store.write('plan', { items: [] });
    let snaps = App.store.listSnapshots();
    assert.equal(snaps.length, 1);
    for (let i = 6; i <= 10; i++) App.store.write('plan', { items: [] });
    snaps = App.store.listSnapshots();
    assert.equal(snaps.length, 2);
    for (let i = 11; i <= 20; i++) App.store.write('plan', { items: [] });
    snaps = App.store.listSnapshots();
    assert.equal(snaps.length, 3);
  });

  it('快照内容可读回并包含各模块数据', () => {
    App.store.write('play', { playing: [{ id: 'g1', name: '塞尔达' }], wishlist: [] });
    const payload = App.store.snapshot();
    assert.isNotNull(payload);
    assert.equal(payload.data.play.playing.length, 1);
    assert.equal(payload.schemaVersion, 1);
  });

  it('restoreSnapshot 能恢复数据', () => {
    App.store.write('play', { playing: [{ id: 'g1', name: '塞尔达' }], wishlist: [] });
    App.store.snapshot();
    App.store.write('play', { playing: [], wishlist: [] });
    const snap = App.store.listSnapshots()[0];
    const result = App.store.restoreSnapshot(snap.index);
    assert.isTrue(result.ok, '恢复应成功');
    const play = App.store.read('play');
    assert.equal(play.playing.length, 1);
  });

  it('restoreSnapshot 对不存在的快照返回失败', () => {
    const result = App.store.restoreSnapshot(2);
    assert.isFalse(result.ok);
    assert.isNotNull(result.error);
  });

  it('exportPayload 含 schemaVersion 与九个模块', () => {
    const payload = App.store.exportPayload();
    assert.equal(payload.schemaVersion, 1);
    assert.isNotNull(payload.exportedAt);
    App.schema.MODULES.forEach(m => {
      assert.ok(m in payload.data, '缺少模块：' + m);
    });
  });

  it('clearAll 清空数据但保留可读模板', () => {
    App.store.write('plan', { items: [{ id: 'a', title: 'A' }] });
    App.store.clearAll();
    assert.equal(App.store.read('plan').items.length, 0);
  });

  it('usageBytes 返回非零容量', () => {
    App.store.write('plan', { items: [{ id: 'a', title: '一些内容' }] });
    assert.ok(App.store.usageBytes() > 0);
  });

  it('保存失败时抛出明确错误', () => {
    const brokenBackend = {
      getItem() { return null; },
      setItem() { throw new Error('QuotaExceededError'); },
      removeItem() {}
    };
    App.store.useBackend(brokenBackend);
    let message = '';
    try { App.store.write('plan', { items: [] }); }
    catch (err) { message = err.message; }
    App.store.useBackend(null);
    assert.ok(message.indexOf('写入失败') >= 0, '应抛出写入失败错误，实际：' + message);
  });
});

describe('core/schema 结构定义与校验', () => {
  beforeEach(() => env.reset());

  it('template 每次返回新对象', () => {
    const a = App.schema.template('plan');
    const b = App.schema.template('plan');
    a.items.push({ id: '1' });
    assert.equal(b.items.length, 0);
  });

  it('MODULES 包含九个业务模块与偏好', () => {
    const expect = ['home', 'memo', 'plan', 'media', 'dev', 'consult', 'fitness', 'food', 'play', 'prefs'];
    assert.deepEqual(App.schema.MODULES, expect);
  });

  it('validate 拒绝非对象', () => {
    assert.isFalse(App.schema.validate(null).ok);
    assert.isFalse(App.schema.validate('字符串').ok);
  });

  it('validate 拒绝缺少 schemaVersion', () => {
    const r = App.schema.validate({ data: {} });
    assert.isFalse(r.ok);
    assert.ok(r.error.indexOf('schemaVersion') >= 0);
  });

  it('validate 拒绝缺少 data', () => {
    const r = App.schema.validate({ schemaVersion: 1 });
    assert.isFalse(r.ok);
  });

  it('validate 拒绝更高版本', () => {
    const r = App.schema.validate({ schemaVersion: 99, data: {} });
    assert.isFalse(r.ok);
    assert.ok(r.error.indexOf('更高版本') >= 0);
  });

  it('validate 拒绝缺少某个模块', () => {
    const data = {};
    App.schema.MODULES.forEach(m => { data[m] = App.schema.template(m); });
    delete data.play;
    const r = App.schema.validate({ schemaVersion: 1, data });
    assert.isFalse(r.ok);
    assert.ok(r.error.indexOf('游戏娱乐') >= 0);
  });

  it('validate 接受完整备份', () => {
    const payload = App.store.exportPayload();
    const r = App.schema.validate(payload);
    assert.isTrue(r.ok);
    assert.equal(r.version, 1);
  });

  it('moduleCount 统计各模块条目数', () => {
    assert.equal(App.schema.moduleCount('plan', { items: [{}, {}] }), 2);
    assert.equal(App.schema.moduleCount('media', { cards: [{}], records: [{}, {}] }), 3);
    assert.equal(App.schema.moduleCount('food', { days: { a: {}, b: {} } }), 2);
    assert.equal(App.schema.moduleCount('prefs', {}), 0);
  });

  it('migrate 对同版本直接通过', () => {
    const r = App.schema.migrate(1, { schemaVersion: 1 });
    assert.isTrue(r.ok);
  });

  it('migrate 拒绝更高版本', () => {
    const r = App.schema.migrate(5, {});
    assert.isFalse(r.ok);
  });
});