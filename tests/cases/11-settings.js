/* 测试用例：数据与设置（PRD 10.11）*/
const { TR, App, env } = global.__WL_TEST__;
const { describe, it, beforeEach, assert } = TR;

const D = '2026-11-27';

function seedSomeData() {
  App.store.update('plan', d => {
    d.items.push({
      id: 'pl_1', title: '剪视频', date: D, time: null, priority: null, note: '',
      done: false, doneAt: null, createdAt: '2026-11-27T00:00:00.000Z',
      updatedAt: '2026-11-27T00:00:00.000Z', deletedAt: null
    });
  });
  App.store.update('media', d => {
    d.cards.push({ id: 'mc_1', title: '内容A', column: 'idea', deletedAt: null });
    d.records.push({ id: 'md_1', workName: 'A', date: D, platform: '小红书', views: 100 });
  });
  App.store.update('food', d => {
    d.days[D] = { breakfast: ['豆浆'], lunch: [], dinner: [], snack: [] };
  });
}

describe('settings/导出', () => {
  beforeEach(() => env.reset());

  it('导出内容包含 schemaVersion 与九个模块', () => {
    seedSomeData();
    const payload = App.settings.buildExport();
    assert.equal(payload.schemaVersion, 1);
    assert.isNotNull(payload.exportedAt);
    App.schema.MODULES.forEach(m => assert.ok(m in payload.data, '缺模块 ' + m));
  });

  it('导出文本是合法 JSON', () => {
    seedSomeData();
    const text = App.settings.exportText();
    let parsed = null;
    try { parsed = JSON.parse(text); } catch (e) { /* 留给下面断言 */ }
    assert.isNotNull(parsed);
    assert.equal(parsed.data.plan.items.length, 1);
  });

  it('文件名带当天日期', () => {
    assert.equal(App.settings.exportFileName(D), 'worklife-backup-2026-11-27.json');
  });

  it('导出后记录最近导出时间', () => {
    assert.isNull(App.store.read('meta').lastExportAt);
    App.settings.markExported();
    assert.isNotNull(App.store.read('meta').lastExportAt);
  });
});

describe('settings/导入校验', () => {
  beforeEach(() => env.reset());

  it('拒绝非法 JSON', () => {
    const r = App.settings.parseImport('{不是json');
    assert.isFalse(r.ok);
    assert.ok(r.error.indexOf('JSON') >= 0);
  });

  it('拒绝缺少 schemaVersion 的内容', () => {
    const r = App.settings.parseImport(JSON.stringify({ data: {} }));
    assert.isFalse(r.ok);
    assert.ok(r.error.indexOf('schemaVersion') >= 0);
  });

  it('拒绝来自更高版本的备份', () => {
    const r = App.settings.parseImport(JSON.stringify({ schemaVersion: 99, data: {} }));
    assert.isFalse(r.ok);
    assert.ok(r.error.indexOf('更高版本') >= 0);
  });

  it('拒绝缺少某个模块的备份', () => {
    const payload = App.store.exportPayload();
    delete payload.data.play;
    const r = App.settings.parseImport(JSON.stringify(payload));
    assert.isFalse(r.ok);
    assert.ok(r.error.indexOf('游戏娱乐') >= 0);
  });

  it('合法备份通过并给出各模块条数预览', () => {
    seedSomeData();
    const text = App.settings.exportText();
    const r = App.settings.parseImport(text);
    assert.isTrue(r.ok);
    const planPreview = r.preview.filter(p => p.key === 'plan')[0];
    assert.equal(planPreview.count, 1);
    const mediaPreview = r.preview.filter(p => p.key === 'media')[0];
    assert.equal(mediaPreview.count, 2);
  });
});

describe('settings/导入执行与回滚', () => {
  beforeEach(() => env.reset());

  it('导入后数据被替换成备份内容', () => {
    seedSomeData();
    const snapshotText = App.settings.exportText(); // 含 1 条计划

    // 清空后导入
    App.store.clearAll();
    assert.equal(App.store.read('plan').items.length, 0);

    const parsed = App.settings.parseImport(snapshotText);
    const r = App.settings.applyImport(parsed.payload);
    assert.isTrue(r.ok);
    assert.equal(App.store.read('plan').items.length, 1);
    assert.equal(App.store.read('plan').items[0].title, '剪视频');
    assert.equal(App.store.read('media').records.length, 1);
    assert.deepEqual(App.store.read('food').days[D].breakfast, ['豆浆']);
  });

  it('导入前自动生成一份快照', () => {
    App.store.update('play', d => {
      d.playing.push({ id: 'g1', name: '老数据', status: 'playing', weekHours: {}, deletedAt: null });
    });
    const before = App.store.listSnapshots().length;
    const parsed = App.settings.parseImport(JSON.stringify(App.store.exportPayload()));
    App.settings.applyImport(parsed.payload);
    assert.isTrue(App.store.listSnapshots().length > before, '应多出一份快照');
  });

  it('导入结构不合法时拒绝且不改动现有数据', () => {
    seedSomeData();
    const bad = { schemaVersion: 1, data: { plan: { items: [] } } };
    const r = App.settings.applyImport(bad);
    assert.isFalse(r.ok);
    assert.equal(App.store.read('plan').items.length, 1, '现有数据必须原样保留');
    assert.equal(App.store.read('media').records.length, 1);
  });

  it('写入中途出错时回滚到导入前数据', () => {
    seedSomeData();
    const goodPayload = JSON.parse(App.settings.exportText());

    // 让第 3 个模块写入时抛错
    const realWrite = App.store.write;
    let count = 0;
    App.store.write = function (key, value) {
      count++;
      if (count === 3) throw new Error('模拟写入失败');
      return realWrite(key, value);
    };
    let result;
    try {
      result = App.settings.applyImport(goodPayload);
    } finally {
      App.store.write = realWrite;
    }
    assert.isFalse(result.ok);
    assert.ok(result.error.indexOf('已恢复导入前的数据') >= 0);
    assert.equal(App.store.read('plan').items.length, 1, '回滚后计划应恢复');
    assert.equal(App.store.read('media').records.length, 1, '回滚后自媒体应恢复');
  });
});

describe('settings/回收站', () => {
  beforeEach(() => env.reset());

  it('删除后能在回收站里看到', () => {
    App.store.update('plan', d => {
      d.items.push({ id: 'pl_1', title: '要删的', date: D, done: false, deletedAt: null });
    });
    const item = App.store.read('plan').items[0];
    App.ui.softDelete('plan', 'pl_1', item, '要删的');
    const trash = App.settings.trashItems();
    assert.equal(trash.length, 1);
    assert.equal(trash[0].label, '要删的');
  });

  it('按模块筛选回收站', () => {
    App.ui.softDelete('plan', 'a', { id: 'a' }, 'A');
    App.ui.softDelete('media', 'b', { id: 'b' }, 'B');
    assert.equal(App.settings.trashItems('plan').length, 1);
    assert.equal(App.settings.trashItems('media').length, 1);
    assert.equal(App.settings.trashItems().length, 2);
  });

  it('恢复计划条目后回到计划列表', () => {
    const item = { id: 'pl_x', title: '恢复我', date: D, done: false, deletedAt: null };
    App.ui.softDelete('plan', 'pl_x', item, '恢复我');
    const trashId = App.settings.trashItems()[0].trashId;
    const r = App.settings.restoreTrash(trashId);
    assert.isTrue(r.ok);
    assert.equal(App.store.read('plan').items.length, 1);
    assert.equal(App.store.read('plan').items[0].title, '恢复我');
    assert.equal(App.settings.trashItems().length, 0);
  });

  it('恢复自媒体卡片与数据记录进入正确的数组', () => {
    App.ui.softDelete('media', 'mc_1', { id: 'mc_1', title: '卡片', column: 'idea' }, '卡片');
    App.ui.softDelete('media', 'md_1', { id: 'md_1', workName: 'A', date: D, views: 5 }, 'A');
    const list = App.settings.trashItems('media');
    assert.equal(list.length, 2);
    list.forEach(t => App.settings.restoreTrash(t.trashId));
    assert.equal(App.store.read('media').cards.length, 1);
    assert.equal(App.store.read('media').records.length, 1);
  });

  it('恢复咨询客户与沟通记录', () => {
    App.ui.softDelete('consult', 'cl_1', { id: 'cl_1', name: '张老师', status: 'active' }, '张老师');
    App.ui.softDelete('consult', 'cm_1', { id: 'cm_1', clientId: 'cl_1', at: D, points: '聊了' }, '聊了');
    App.settings.trashItems('consult').forEach(t => App.settings.restoreTrash(t.trashId));
    const consult = App.store.read('consult');
    assert.equal(consult.clients.length, 1);
    assert.equal(consult.logs.length, 1);
  });

  it('恢复饮食单条内容回到对应餐次', () => {
    App.ui.softDelete('food', D + ':lunch:0', { date: D, meal: 'lunch', text: '面条' }, '面条');
    const t = App.settings.trashItems('food')[0];
    App.settings.restoreTrash(t.trashId);
    assert.deepEqual(App.store.read('food').days[D].lunch, ['面条']);
  });

  it('彻底删除后回收站不再显示', () => {
    App.ui.softDelete('plan', 'a', { id: 'a' }, 'A');
    const trashId = App.settings.trashItems()[0].trashId;
    assert.isTrue(App.settings.purgeTrash(trashId));
    assert.equal(App.settings.trashItems().length, 0);
  });

  it('彻底删除不影响原模块数据', () => {
    App.store.update('plan', d => {
      d.items.push({ id: 'pl_keep', title: '留着', date: D, done: false, deletedAt: null });
    });
    App.ui.softDelete('plan', 'pl_other', { id: 'pl_other' }, 'other');
    const trashId = App.settings.trashItems()[0].trashId;
    App.settings.purgeTrash(trashId);
    assert.equal(App.store.read('plan').items.length, 1);
  });

  it('清空回收站返回清理条数', () => {
    App.ui.softDelete('plan', 'a', { id: 'a' }, 'A');
    App.ui.softDelete('media', 'b', { id: 'b' }, 'B');
    assert.equal(App.settings.emptyTrash(), 2);
    assert.equal(App.settings.trashItems().length, 0);
  });

  it('恢复不存在的条目返回失败', () => {
    const r = App.settings.restoreTrash('nope');
    assert.isFalse(r.ok);
  });
});

describe('settings/偏好', () => {
  beforeEach(() => env.reset());

  it('默认值', () => {
    const p = App.settings.getPrefs();
    assert.equal(p.weekStart, 1);
    assert.equal(p.fitnessGoal, 2);
    assert.equal(p.defaultSort, 'time');
  });

  it('改一周起始日', () => {
    const r = App.settings.setPrefs({ weekStart: 0 });
    assert.isTrue(r.ok);
    assert.equal(App.settings.getPrefs().weekStart, 0);
    assert.equal(App.domain.prefsWeekStart(), 0);
  });

  it('非法一周起始日被拒绝', () => {
    const r = App.settings.setPrefs({ weekStart: 5 });
    assert.isFalse(r.ok);
    assert.equal(App.settings.getPrefs().weekStart, 1);
  });

  it('改健身周目标后首页同步', () => {
    App.settings.setPrefs({ fitnessGoal: 4 });
    assert.equal(App.settings.getPrefs().fitnessGoal, 4);
    assert.equal(App.domain.getHomeSummary(D).fitness.goal, 4);
  });

  it('非法健身目标被拒绝', () => {
    assert.isFalse(App.settings.setPrefs({ fitnessGoal: 0 }).ok);
    assert.isFalse(App.settings.setPrefs({ fitnessGoal: -3 }).ok);
    assert.equal(App.settings.getPrefs().fitnessGoal, 2);
  });

  it('改默认排序', () => {
    App.settings.setPrefs({ defaultSort: 'manual' });
    assert.equal(App.settings.getPrefs().defaultSort, 'manual');
  });
});

describe('settings/数据概况', () => {
  beforeEach(() => env.reset());

  it('各模块条数与实际一致', () => {
    seedSomeData();
    const ov = App.settings.dataOverview();
    assert.equal(ov.modules.plan.count, 1);
    assert.equal(ov.modules.media.count, 2);
    assert.equal(ov.modules.food.count, 1);
  });

  it('回收站条数与快照数量', () => {
    App.ui.softDelete('plan', 'a', { id: 'a' }, 'A');
    App.store.snapshot();
    const ov = App.settings.dataOverview();
    assert.equal(ov.trashCount, 1);
    assert.equal(ov.snapshots.length, 1);
  });

  it('占用空间大于 0', () => {
    seedSomeData();
    assert.ok(App.settings.dataOverview().usageBytes > 0);
  });
});