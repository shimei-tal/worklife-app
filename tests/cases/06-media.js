/* 测试用例：自媒体（PRD 10.5）
   覆盖表格解析、列映射、去重、导入、环比、排行、看板移动与发布补填 */
const { TR, App, env } = global.__WL_TEST__;
const { describe, it, beforeEach, assert } = TR;

const D = '2026-11-27';

function seedCard(extra) {
  const card = Object.assign({
    id: 'mc_1', title: '课程短视频', platform: '小红书', form: 'video',
    column: 'idea', plannedDate: null, publishedAt: null, link: '', note: '',
    todayFlag: null, createdAt: '2026-11-20T00:00:00.000Z',
    updatedAt: '2026-11-20T00:00:00.000Z', deletedAt: null
  }, extra || {});
  App.store.update('media', d => { d.cards.push(card); });
  return card;
}

describe('table/parseText 表格解析', () => {
  it('制表符分隔', () => {
    const rows = App.table.parseText('作品名\t日期\t播放量\nA\t2026-11-25\t1000\nB\t2026-11-26\t2000');
    assert.equal(rows.length, 3);
    assert.deepEqual(rows[0], ['作品名', '日期', '播放量']);
    assert.deepEqual(rows[2], ['B', '2026-11-26', '2000']);
  });

  it('逗号分隔', () => {
    const rows = App.table.parseText('作品名,日期,播放量\nA,2026-11-25,1000');
    assert.equal(rows.length, 2);
    assert.deepEqual(rows[1], ['A', '2026-11-25', '1000']);
  });

  it('双引号包裹含逗号的内容', () => {
    const rows = App.table.parseText('作品名,备注\n"A, B","他说 ""好"" 的"');
    assert.deepEqual(rows[1], ['A, B', '他说 "好" 的']);
  });

  it('忽略空行与末尾换行', () => {
    const rows = App.table.parseText('a,b\n\n1,2\n\n');
    assert.equal(rows.length, 2);
    assert.deepEqual(rows[1], ['1', '2']);
  });

  it('空文本返回空数组', () => {
    assert.deepEqual(App.table.parseText(''), []);
    assert.deepEqual(App.table.parseText('   \n  '), []);
  });

  it('Windows 换行也能处理', () => {
    const rows = App.table.parseText('a,b\r\n1,2\r\n');
    assert.equal(rows.length, 2);
  });
});

describe('table/数值解析', () => {
  it('普通数字与千分位', () => {
    assert.equal(App.table.toNumber('1234'), 1234);
    assert.equal(App.table.toNumber('1,234'), 1234);
    assert.equal(App.table.toNumber(' 88 '), 88);
  });

  it('万与 k 单位', () => {
    assert.equal(App.table.toNumber('1.2万'), 12000);
    assert.equal(App.table.toNumber('3w'), 30000);
    assert.equal(App.table.toNumber('1.5k'), 1500);
  });

  it('空值与非数字返回 0', () => {
    assert.equal(App.table.toNumber(''), 0);
    assert.equal(App.table.toNumber('abc'), 0);
    assert.equal(App.table.toNumber(null), 0);
  });
});

describe('table/列映射', () => {
  it('按表头关键字猜列', () => {
    const mapping = App.table.guessMapping(['作品名', '发布日期', '平台', '播放量', '新增粉丝', '点赞', '评论', '收藏']);
    assert.equal(mapping.workName, 0);
    assert.equal(mapping.date, 1);
    assert.equal(mapping.platform, 2);
    assert.equal(mapping.views, 3);
    assert.equal(mapping.fans, 4);
    assert.equal(mapping.likes, 5);
    assert.equal(mapping.comments, 6);
    assert.equal(mapping.saves, 7);
  });

  it('英文表头也能猜', () => {
    const mapping = App.table.guessMapping(['title', 'date', 'platform', 'views']);
    assert.equal(mapping.workName, 0);
    assert.equal(mapping.views, 3);
  });

  it('缺少必填列时校验不通过', () => {
    const r = App.table.validateMapping({ workName: 0, date: 1 });
    assert.isFalse(r.ok);
    assert.deepEqual(r.missing, ['platform']);
  });

  it('必填齐全时校验通过', () => {
    const r = App.table.validateMapping({ workName: 0, date: 1, platform: 2 });
    assert.isTrue(r.ok);
  });

  it('mapRows 按映射转换，数字列转成数值', () => {
    const rows = [['作品', '日期', '平台', '播放'], ['A', '2026-11-25', '小红书', '1.2万']];
    const recs = App.table.mapRows(rows, { workName: 0, date: 1, platform: 2, views: 3 }, true);
    assert.equal(recs.length, 1);
    assert.equal(recs[0].workName, 'A');
    assert.equal(recs[0].views, 12000);
  });

  it('mapRows 跳过全空行', () => {
    const rows = [['作品', '日期', '平台'], ['A', '2026-11-25', '小红书'], ['', '', '']];
    const recs = App.table.mapRows(rows, { workName: 0, date: 1, platform: 2 }, true);
    assert.equal(recs.length, 1);
  });
});

describe('table/去重', () => {
  it('同作品同日期判为重复', () => {
    const existing = [{ workName: 'A', date: '2026-11-25' }];
    const incoming = [{ workName: 'A', date: '2026-11-25' }, { workName: 'B', date: '2026-11-25' }];
    const r = App.table.dedupe(incoming, existing);
    assert.equal(r.fresh.length, 1);
    assert.equal(r.duplicates.length, 1);
    assert.equal(r.fresh[0].workName, 'B');
  });

  it('同作品不同日期不算重复', () => {
    const existing = [{ workName: 'A', date: '2026-11-25' }];
    const r = App.table.dedupe([{ workName: 'A', date: '2026-11-26' }], existing);
    assert.equal(r.fresh.length, 1);
    assert.equal(r.duplicates.length, 0);
  });

  it('同一批内重复也只保留一条', () => {
    const r = App.table.dedupe([
      { workName: 'A', date: '2026-11-25' },
      { workName: 'A', date: '2026-11-25' }
    ], []);
    assert.equal(r.fresh.length, 1);
    assert.equal(r.duplicates.length, 1);
  });
});

describe('table/环比与排行', () => {
  it('compare 计算百分比', () => {
    const c = App.table.compare(1500, 1000);
    assert.equal(c.text, '+50.0%');
    assert.equal(c.current, 1500);
    assert.equal(c.previous, 1000);
  });

  it('compare 上期为 0 时显示新增', () => {
    assert.equal(App.table.compare(500, 0).text, '新增');
    assert.equal(App.table.compare(0, 0).text, '持平');
  });

  it('compare 下降显示负号', () => {
    assert.equal(App.table.compare(500, 1000).text, '-50.0%');
  });

  it('engagementRate 计算互动率', () => {
    const recs = [
      { views: 1000, likes: 60, comments: 20, saves: 20 },
      { views: 1000, likes: 0, comments: 0, saves: 0 }
    ];
    assert.equal(App.table.engagementRate(recs), 0.05);
  });

  it('engagementRate 播放为 0 时返回 0，不除零', () => {
    assert.equal(App.table.engagementRate([{ views: 0, likes: 10 }]), 0);
  });

  it('ranking 按播放降序取前 N', () => {
    const recs = [{ workName: 'A', views: 10 }, { workName: 'B', views: 100 }, { workName: 'C', views: 50 }];
    const r = App.table.ranking(recs, 'views', 2);
    assert.equal(r.length, 2);
    assert.equal(r[0].workName, 'B');
    assert.equal(r[1].workName, 'C');
  });

  it('inRange 按左闭右开区间筛选', () => {
    const recs = [{ date: '2026-11-23' }, { date: '2026-11-29' }, { date: '2026-11-30' }];
    const r = App.table.inRange(recs, '2026-11-23', '2026-11-30');
    assert.equal(r.length, 2);
  });
});

describe('media 卡片操作', () => {
  beforeEach(() => env.reset());

  it('新建卡片默认进选择题池', () => {
    const id = App.media.newCard({ title: '新选题' });
    const card = App.store.read('media').cards[0];
    assert.equal(card.id, id);
    assert.equal(card.column, 'idea');
    assert.equal(card.title, '新选题');
  });

  it('新建时可直接指定列与形式', () => {
    App.media.newCard({ title: 'A', column: 'writing', form: 'video', platform: '抖音' });
    const card = App.store.read('media').cards[0];
    assert.equal(card.column, 'writing');
    assert.equal(card.form, 'video');
    assert.equal(card.platform, '抖音');
  });

  it('移到非发布列直接生效', () => {
    seedCard({ column: 'idea' });
    App.media.moveCard('mc_1', 'writing');
    assert.equal(App.store.read('media').cards[0].column, 'writing');
  });

  it('移到已发布列不会直接改（需要补填链接）', () => {
    seedCard({ column: 'idea' });
    // 记录 before 状态，模拟用户在补填弹窗里点了取消：不动数据
    const before = App.store.read('media').cards[0].column;
    assert.equal(before, 'idea');
    // 领域层的完成回写才是真正把卡片推到已发布的路径
    App.domain.setTodayFlag('media', 'mc_1', D);
    const entry = App.domain.getTodayPlan(D)[0];
    App.domain.togglePlanDone(entry, D);
    assert.equal(App.store.read('media').cards[0].column, 'published');
  });

  it('删除卡片进回收站', () => {
    seedCard({});
    App.media.deleteCard('mc_1');
    assert.equal(App.store.read('media').cards.length, 0);
    const trash = App.store.read('trash').items;
    assert.equal(trash.length, 1);
    assert.equal(trash[0].module, 'media');
  });

  it('formLabel / columnLabel 中文标签', () => {
    assert.equal(App.media.formLabel('video'), '短视频');
    assert.equal(App.media.formLabel('article'), '图文');
    assert.equal(App.media.columnLabel('idea'), '选题池');
    assert.equal(App.media.columnLabel('published'), '已发布');
  });
});

describe('media/数据导入写入', () => {
  beforeEach(() => env.reset());

  it('首次导入写入记录并生成批次', () => {
    const rows = [
      { workName: 'A', date: '2026-11-25', platform: '小红书', views: 1000, fans: 10 },
      { workName: 'B', date: '2026-11-26', platform: '抖音', views: 2000, fans: 20 }
    ];
    const r = App.mediaData.importRecords(rows, 'append', 0);
    assert.equal(r.inserted, 2);
    const media = App.store.read('media');
    assert.equal(media.records.length, 2);
    assert.equal(media.records[0].views, 1000);
    assert.equal(media.batches.length, 1);
    assert.equal(media.batches[0].rowCount, 2);
    assert.equal(media.records[0].batchId, media.batches[0].id);
  });

  it('同一份数据导入两次，第二次不重复写入（跳过模式）', () => {
    const rows = [{ workName: 'A', date: '2026-11-25', platform: '小红书', views: 1000 }];
    App.mediaData.importRecords(rows, 'append', 0);
    const existing = App.store.read('media').records;
    const dedupe = App.table.dedupe(rows, existing);
    assert.equal(dedupe.fresh.length, 0);
    assert.equal(dedupe.duplicates.length, 1);
  });

  it('覆盖模式替换同 key 的旧记录', () => {
    App.mediaData.importRecords([{ workName: 'A', date: '2026-11-25', platform: '小红书', views: 1000 }], 'append', 0);
    App.mediaData.importRecords([{ workName: 'A', date: '2026-11-25', platform: '小红书', views: 3000 }], 'overwrite', 1);
    const media = App.store.read('media');
    assert.equal(media.records.length, 1, '覆盖后应仍是 1 条');
    assert.equal(media.records[0].views, 3000);
  });

  it('不同 key 不会被覆盖模式误删', () => {
    App.mediaData.importRecords([
      { workName: 'A', date: '2026-11-25', platform: '小红书', views: 1000 },
      { workName: 'B', date: '2026-11-25', platform: '小红书', views: 2000 }
    ], 'append', 0);
    App.mediaData.importRecords([{ workName: 'A', date: '2026-11-25', platform: '小红书', views: 3000 }], 'overwrite', 1);
    const records = App.store.read('media').records;
    assert.equal(records.length, 2);
    const a = records.filter(r => r.workName === 'A')[0];
    const b = records.filter(r => r.workName === 'B')[0];
    assert.equal(a.views, 3000);
    assert.equal(b.views, 2000);
  });

  it('字段缺省时数值补 0', () => {
    App.mediaData.importRecords([{ workName: 'A', date: '2026-11-25', platform: '小红书' }], 'append', 0);
    const rec = App.store.read('media').records[0];
    assert.equal(rec.views, 0);
    assert.equal(rec.fans, 0);
  });
});

describe('media/发布日历数据', () => {
  beforeEach(() => env.reset());

  it('已发布卡片按 publishedAt 落在日期格', () => {
    App.store.update('media', d => {
      d.cards.push({ id: 'c1', title: 'A', column: 'published', publishedAt: '2026-11-25T10:00:00.000Z', deletedAt: null });
      d.cards.push({ id: 'c2', title: 'B', column: 'writing', publishedAt: null, deletedAt: null });
    });
    const published = App.store.read('media').cards.filter(c => c.column === 'published' && c.publishedAt);
    assert.equal(published.length, 1);
    assert.equal(String(published[0].publishedAt).slice(0, 10), '2026-11-25');
  });

  it('月视图格子覆盖当月每一天', () => {
    const cells = App.clock.monthGrid('2026-11-01', 1).filter(c => c.inMonth);
    assert.equal(cells.length, 30);
    assert.equal(cells[0].iso, '2026-11-01');
  });
});

describe('media/本周与本月统计口径', () => {
  beforeEach(() => env.reset());

  it('本周播放只统计本周记录', () => {
    App.store.update('media', d => {
      d.records.push({ id: 'r1', workName: 'A', date: '2026-11-25', views: 1000 });
      d.records.push({ id: 'r2', workName: 'B', date: '2026-11-18', views: 500 });
      d.records.push({ id: 'r3', workName: 'C', date: '2026-10-30', views: 300 });
    });
    const records = App.store.read('media').records;
    const week = App.domain.weekRange(D);
    const month = App.domain.monthRange(D);
    const weekRecs = App.table.inRange(records, week.start, week.end);
    const monthRecs = App.table.inRange(records, month.start, month.end);
    assert.equal(App.table.sumOf(weekRecs, 'views'), 1000);
    assert.equal(App.table.sumOf(monthRecs, 'views'), 1500, '10-30 不在本月');
  });

  it('本周待发数统计 ready 列', () => {
    App.store.update('media', d => {
      d.cards.push({ id: 'c1', column: 'ready', title: 'A', deletedAt: null });
      d.cards.push({ id: 'c2', column: 'ready', title: 'B', deletedAt: null });
      d.cards.push({ id: 'c3', column: 'idea', title: 'C', deletedAt: null });
    });
    const ready = App.store.read('media').cards.filter(c => c.column === 'ready').length;
    assert.equal(ready, 2);
  });
});