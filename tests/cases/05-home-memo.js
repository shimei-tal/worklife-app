/* 测试用例：首页与快速备忘（PRD 10.3） */
const { TR, App, env } = global.__WL_TEST__;
const { describe, it, beforeEach, assert } = TR;

const D = '2026-11-27';

function addManual(title, date, time) {
  const id = App.id.next('pl');
  App.store.update('plan', d => {
    d.items.push({
      id, title, date: date || D, time: time || null, priority: null, note: '',
      done: false, doneAt: null, createdAt: App.clock.nowIsoString(), updatedAt: '', deletedAt: null
    });
  });
  return id;
}

describe('home/今日一句话', () => {
  beforeEach(() => env.reset());

  it('按日期存取', () => {
    App.store.update('home', d => {
      d.daily[D] = { oneLine: '把课程视频剪完' };
    });
    assert.equal(App.store.read('home').daily[D].oneLine, '把课程视频剪完');
  });

  it('不同日期互不影响', () => {
    App.store.update('home', d => {
      d.daily[D] = { oneLine: 'A' };
      d.daily['2026-11-28'] = { oneLine: 'B' };
    });
    const home = App.store.read('home');
    assert.equal(home.daily[D].oneLine, 'A');
    assert.equal(home.daily['2026-11-28'].oneLine, 'B');
  });
});

describe('home/今日计划摘要', () => {
  beforeEach(() => env.reset());

  it('只统计未完成数量', () => {
    addManual('A');
    addManual('B');
    addManual('C');
    const entries = App.domain.getTodayPlan(D);
    App.domain.togglePlanDone(entries[0], D);
    const s = App.domain.getHomeSummary(D);
    assert.equal(s.plan.pending.length, 2);
    assert.equal(s.plan.done, 1);
    assert.equal(s.plan.total, 3);
  });

  it('超过 5 条时摘要只取前 5 条（由界面切片，数据层给出全量待办）', () => {
    for (let i = 0; i < 7; i++) addManual('T' + i);
    const s = App.domain.getHomeSummary(D);
    assert.equal(s.plan.pending.length, 7);
    assert.equal(s.plan.pending.slice(0, 5).length, 5);
  });

  it('计划摘要包含来源标记信息', () => {
    App.store.update('media', d => {
      d.cards.push({ id: 'mc_1', title: '内容A', column: 'idea', todayFlag: D });
    });
    const s = App.domain.getHomeSummary(D);
    assert.equal(s.plan.pending.length, 1);
    assert.equal(s.plan.pending[0].source, 'media');
  });
});

describe('memo/快速备忘与转任务', () => {
  beforeEach(() => env.reset());

  it('新增备忘', () => {
    const id = App.memo.add('记得交电费');
    assert.isNotNull(id);
    const items = App.memo.listAll();
    assert.equal(items.length, 1);
    assert.equal(items[0].content, '记得交电费');
    assert.isNull(items[0].convertedTo);
  });

  it('空内容不新增', () => {
    App.memo.add('   ');
    assert.equal(App.memo.listAll().length, 0);
  });

  it('转成今日计划条目', () => {
    const id = App.memo.add('写本周选题');
    const r = App.domain.convertMemo(id, 'plan');
    assert.isTrue(r.ok);
    const plan = App.store.read('plan');
    assert.equal(plan.items.length, 1);
    assert.equal(plan.items[0].title, '写本周选题');
    assert.equal(plan.items[0].date, App.clock.todayIso());
    const memo = App.memo.listAll()[0];
    assert.equal(memo.convertedTo.type, 'plan');
    assert.equal(memo.convertedTo.refId, plan.items[0].id);
  });

  it('转成自媒体选题', () => {
    const id = App.memo.add('拍一个背单词视频');
    App.domain.convertMemo(id, 'media');
    const cards = App.store.read('media').cards;
    assert.equal(cards.length, 1);
    assert.equal(cards[0].column, 'idea');
    assert.equal(cards[0].title, '拍一个背单词视频');
  });

  it('转成开发需求会自动建收件箱项目', () => {
    const id = App.memo.add('加一个导出按钮');
    App.domain.convertMemo(id, 'dev');
    const dev = App.store.read('dev');
    assert.equal(dev.projects.length, 1);
    assert.equal(dev.requests.length, 1);
    assert.equal(dev.requests[0].projectId, dev.projects[0].id);
  });

  it('转成咨询客户', () => {
    const id = App.memo.add('联系李老师');
    App.domain.convertMemo(id, 'consult');
    const clients = App.store.read('consult').clients;
    assert.equal(clients.length, 1);
    assert.equal(clients[0].name, '联系李老师');
  });

  it('转成愿望单', () => {
    const id = App.memo.add('试试哈迪斯2');
    App.domain.convertMemo(id, 'play');
    assert.equal(App.store.read('play').wishlist.length, 1);
  });

  it('同一条备忘不能转两次', () => {
    const id = App.memo.add('A');
    assert.isTrue(App.domain.convertMemo(id, 'plan').ok);
    const second = App.domain.convertMemo(id, 'plan');
    assert.isFalse(second.ok);
    assert.equal(App.store.read('plan').items.length, 1);
  });

  it('转不存在的备忘返回失败', () => {
    const r = App.domain.convertMemo('nope', 'plan');
    assert.isFalse(r.ok);
  });

  it('不支持的目标返回失败', () => {
    const id = App.memo.add('A');
    const r = App.domain.convertMemo(id, 'fitness');
    assert.isFalse(r.ok);
    assert.ok(r.error.indexOf('健身') >= 0);
  });

  it('删除备忘进回收站', () => {
    const id = App.memo.add('要删的');
    App.memo.remove(id);
    assert.equal(App.memo.listAll().length, 0);
    assert.equal(App.store.read('trash').items.length, 1);
  });
});

describe('home/六张摘要卡数据一致性', () => {
  beforeEach(() => env.reset());

  it('每张卡的数据都能从模块数据独立算出', () => {
    // 自媒体
    App.store.update('media', d => {
      d.cards.push({ id: 'c1', column: 'published', publishedAt: D + 'T09:00:00.000Z', title: 'A' });
      d.cards.push({ id: 'c2', column: 'ready', title: 'B' });
      d.records.push({ id: 'r1', date: D, views: 1200, fans: 30, likes: 60, comments: 10, saves: 5 });
    });
    // 开发
    App.store.update('dev', d => {
      d.projects.push({ id: 'p1', name: 'P', status: 'doing' });
      d.requests.push({ id: 'q1', projectId: 'p1', title: 'Q', status: 'done', updatedAt: D + 'T10:00:00.000Z' });
    });
    // 咨询
    App.store.update('consult', d => {
      d.logs.push({ id: 'l1', clientId: 'c1', at: D, points: '', nextStep: '' });
      d.cases.push({ id: 'k1', clientId: 'c1', name: 'K', stage: 'exec' });
    });
    // 健身
    App.store.update('fitness', d => {
      d.records.push({ id: 'f1', date: D, sport: 'badminton', minutes: 60 });
    });
    // 饮食
    App.store.update('food', d => {
      d.days[D] = { breakfast: ['a'], lunch: ['b'], dinner: [], snack: [] };
    });
    // 游戏
    App.store.update('play', d => {
      d.playing.push({ id: 'g1', name: 'G', status: 'playing', weekHours: { '2026-W48': 2 } });
    });

    const s = App.domain.getHomeSummary(D);
    assert.equal(s.media.publishedInWeek, 1);
    assert.equal(s.media.readyCount, 1);
    assert.equal(s.media.weekViews, 1200);
    assert.equal(s.dev.doingProjects, 1);
    assert.equal(s.dev.doneInWeek, 1);
    assert.equal(s.consult.logsInWeek, 1);
    assert.equal(s.consult.activeCases, 1);
    assert.equal(s.fitness.trainedInWeek, 1);
    assert.equal(s.food.mealsLogged, 2);
    assert.equal(s.play.playingCount, 1);
    assert.equal(s.play.weekHours, 2);
  });
});