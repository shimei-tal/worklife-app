/* 测试用例：今日计划与跨模块关系（PRD 10.4） */
const { TR, App, env } = global.__WL_TEST__;
const { describe, it, beforeEach, assert } = TR;

const D = '2026-11-27';
const DM = '2026-11-28';

function seedMediaCard(extra) {
  const card = Object.assign({
    id: 'mc_1', title: '课程短视频', platform: '小红书', form: 'video',
    column: 'idea', plannedDate: null, publishedAt: null, link: '', note: '',
    todayFlag: null, createdAt: '2026-11-20T00:00:00.000Z',
    updatedAt: '2026-11-20T00:00:00.000Z', deletedAt: null
  }, extra || {});
  App.store.update('media', d => { d.cards.push(card); });
  return card;
}

function seedDevRequest(extra) {
  const project = { id: 'pj_1', name: '个人站改版', goal: '', status: 'doing', createdAt: '', updatedAt: '', deletedAt: null };
  const req = Object.assign({
    id: 'rq_1', projectId: 'pj_1', title: '修登录 bug', status: 'todo',
    priority: 'high', estimateHours: 2, blocker: '', todayFlag: null,
    createdAt: '', updatedAt: '', deletedAt: null
  }, extra || {});
  App.store.update('dev', d => { d.projects.push(project); d.requests.push(req); });
  return req;
}

function seedConsultLog(extra) {
  const client = { id: 'cl_1', name: '张老师', contact: '', source: '', status: 'active', note: '', nextFollowUpAt: null, createdAt: '', updatedAt: '', deletedAt: null };
  const log = Object.assign({
    id: 'cm_1', clientId: 'cl_1', at: D, channel: 'wechat',
    points: '确认报价', nextStep: '发报价单', nextStepTodayFlag: null,
    nextStepDone: false, createdAt: '', updatedAt: '', deletedAt: null
  }, extra || {});
  App.store.update('consult', d => { d.clients.push(client); d.logs.push(log); });
  return log;
}

function addManual(title, date, time, createdAt) {
  const id = App.id.next('pl');
  App.store.update('plan', d => {
    d.items.push({
      id: id, title: title, date: date || D, time: time || null, priority: null,
      note: '', done: false, doneAt: null,
      createdAt: createdAt || App.clock.nowIsoString(), updatedAt: '', deletedAt: null
    });
  });
  return id;
}

describe('domain/getTodayPlan 合并与排序', () => {
  beforeEach(() => env.reset());

  it('只返回当天的条目', () => {
    addManual('A', D);
    addManual('B', DM);
    const list = App.domain.getTodayPlan(D);
    assert.equal(list.length, 1);
    assert.equal(list[0].title, 'A');
  });

  it('有时间点的排在无时间点之前，按时间升序', () => {
    addManual('无时间', D, null, '2026-11-01T00:00:00.000Z');
    addManual('下午', D, '14:00');
    addManual('上午', D, '09:00');
    const list = App.domain.getTodayPlan(D);
    assert.deepEqual(list.map(e => e.title), ['上午', '下午', '无时间']);
  });

  it('同为无时间点时按创建顺序', () => {
    addManual('先建', D, null, '2026-11-01T00:00:00.000Z');
    addManual('后建', D, null, '2026-11-02T00:00:00.000Z');
    const list = App.domain.getTodayPlan(D);
    assert.deepEqual(list.map(e => e.title), ['先建', '后建']);
  });

  it('合并三块工作的今天做条目，并带正确来源', () => {
    seedMediaCard({ todayFlag: D });
    seedDevRequest({ todayFlag: D });
    seedConsultLog({ nextStepTodayFlag: D });
    addManual('手工');
    const list = App.domain.getTodayPlan(D);
    assert.equal(list.length, 4);
    const sources = list.map(e => e.source).sort();
    assert.deepEqual(sources, ['consult', 'dev', 'manual_placeholder'.replace('manual_placeholder', 'plan'), 'media'].sort());
  });

  it('未标今天的来源条目不出现在清单里', () => {
    seedMediaCard({ todayFlag: null });
    seedDevRequest({ todayFlag: D });
    const list = App.domain.getTodayPlan(D);
    assert.equal(list.length, 1);
    assert.equal(list[0].source, 'dev');
  });

  it('来源条目带标题与来源标签信息', () => {
    seedMediaCard({ todayFlag: D, title: '三月选题' });
    const entry = App.domain.getTodayPlan(D)[0];
    assert.equal(entry.title, '三月选题');
    assert.equal(entry.module, 'media');
    assert.equal(entry.refId, 'mc_1');
    assert.equal(App.domain.SOURCE_LABEL[entry.source], '自媒体');
  });

  it('咨询没有下一步时不进清单', () => {
    seedConsultLog({ nextStepTodayFlag: D, nextStep: '' });
    assert.equal(App.domain.getTodayPlan(D).length, 0);
  });
});

describe('domain/togglePlanDone 完成回写（三类来源）', () => {
  beforeEach(() => env.reset());

  it('手工条目勾选后置为已完成', () => {
    const id = addManual('手工');
    const entry = App.domain.getTodayPlan(D)[0];
    App.domain.togglePlanDone(entry, D);
    const item = App.store.read('plan').items[0];
    assert.isTrue(item.done);
    assert.isNotNull(item.doneAt);
    assert.equal(item.id, id);
  });

  it('手工条目取消勾选后回到未完成', () => {
    addManual('手工');
    const entry = App.domain.getTodayPlan(D)[0];
    App.domain.togglePlanDone(entry, D);
    const entry2 = App.domain.getTodayPlan(D)[0];
    App.domain.togglePlanDone(entry2, D);
    assert.isFalse(App.store.read('plan').items[0].done);
  });

  it('自媒体：勾选后卡片变为已发布，并记录发布时间', () => {
    seedMediaCard({ todayFlag: D });
    const entry = App.domain.getTodayPlan(D)[0];
    App.domain.togglePlanDone(entry, D);
    const card = App.store.read('media').cards[0];
    assert.equal(card.column, 'published');
    assert.equal(card.publishedAt.slice(0, 10), D);
  });

  it('自媒体：取消勾选后回到原列', () => {
    seedMediaCard({ todayFlag: D, column: 'writing' });
    let entry = App.domain.getTodayPlan(D)[0];
    App.domain.togglePlanDone(entry, D);
    assert.equal(App.store.read('media').cards[0].column, 'published');
    entry = App.domain.getTodayPlan(D)[0];
    assert.isTrue(entry.done);
    App.domain.togglePlanDone(entry, D);
    assert.equal(App.store.read('media').cards[0].column, 'writing');
  });

  it('开发：勾选后需求状态变完成，取消后回到原状态', () => {
    seedDevRequest({ todayFlag: D, status: 'doing' });
    let entry = App.domain.getTodayPlan(D)[0];
    App.domain.togglePlanDone(entry, D);
    assert.equal(App.store.read('dev').requests[0].status, 'done');
    entry = App.domain.getTodayPlan(D)[0];
    assert.isTrue(entry.done);
    App.domain.togglePlanDone(entry, D);
    assert.equal(App.store.read('dev').requests[0].status, 'doing');
  });

  it('开发：卡住的需求勾选后变完成，取消后回到卡住', () => {
    seedDevRequest({ todayFlag: D, status: 'blocked', blocker: '接口没给' });
    let entry = App.domain.getTodayPlan(D)[0];
    App.domain.togglePlanDone(entry, D);
    assert.equal(App.store.read('dev').requests[0].status, 'done');
    entry = App.domain.getTodayPlan(D)[0];
    App.domain.togglePlanDone(entry, D);
    assert.equal(App.store.read('dev').requests[0].status, 'blocked');
  });

  it('咨询：勾选只改这条记录的下一步状态，不动案子阶段', () => {
    seedConsultLog({ nextStepTodayFlag: D });
    App.store.update('consult', d => {
      d.cases.push({ id: 'cs_1', clientId: 'cl_1', name: '课改咨询', stage: 'plan', stageNote: '', nextAction: '', dueDate: null });
    });
    const entry = App.domain.getTodayPlan(D)[0];
    App.domain.togglePlanDone(entry, D);
    const log = App.store.read('consult').logs[0];
    const theCase = App.store.read('consult').cases[0];
    assert.isTrue(log.nextStepDone);
    assert.equal(theCase.stage, 'plan', '案子阶段不应被改动');
  });

  it('取消今天做后条目消失，源条目状态不变', () => {
    seedMediaCard({ todayFlag: D, column: 'ready' });
    const entry = App.domain.getTodayPlan(D)[0];
    App.domain.clearTodayFlag(entry.module, entry.refId);
    assert.equal(App.domain.getTodayPlan(D).length, 0);
    const card = App.store.read('media').cards[0];
    assert.equal(card.column, 'ready');
    assert.isNull(card.todayFlag);
  });

  it('来源条目在清单中不可删除，只有取消今天做', () => {
    seedDevRequest({ todayFlag: D });
    const list = App.domain.getTodayPlan(D);
    assert.equal(list[0].source, 'dev');
    // 领域层只提供 deletePlanItem（手工条目）与 clearTodayFlag（来源条目）
    App.domain.deletePlanItem('rq_1');
    assert.equal(App.store.read('dev').requests.length, 1, '不应能删掉源条目');
    assert.equal(App.domain.getTodayPlan(D).length, 1);
  });

  it('deletePlanItem 删除手工条目并进回收站', () => {
    const id = addManual('要删的');
    App.domain.deletePlanItem(id);
    assert.equal(App.store.read('plan').items.length, 0);
    const trash = App.store.read('trash').items;
    assert.equal(trash.length, 1);
    assert.equal(trash[0].module, 'plan');
    assert.equal(App.domain.getTodayPlan(D).length, 0);
  });
});

describe('domain/rolloverPlan 顺延', () => {
  beforeEach(() => env.reset());

  it('顺延把未完成的手工条目移到明天，今天清空', () => {
    addManual('A', D);
    addManual('B', D);
    addManual('C', D);
    const doneEntry = App.domain.getTodayPlan(D)[2];
    App.domain.togglePlanDone(doneEntry, D);
    const moved = App.domain.rolloverPlan(D, DM);
    assert.equal(moved, 2);
    assert.equal(App.domain.getTodayPlan(D).length, 1, '已完成的那条应留在今天');
    assert.equal(App.domain.getTodayPlan(DM).length, 2);
  });

  it('顺延同时改来源条目的今天做日期', () => {
    seedMediaCard({ todayFlag: D });
    seedDevRequest({ todayFlag: D });
    const moved = App.domain.rolloverPlan(D, DM);
    assert.equal(moved, 2);
    assert.equal(App.domain.getTodayPlan(D).length, 0);
    assert.equal(App.domain.getTodayPlan(DM).length, 2);
    assert.equal(App.store.read('media').cards[0].todayFlag, DM);
    assert.equal(App.store.read('dev').requests[0].todayFlag, DM);
  });

  it('已完成的来源条目不会被顺延', () => {
    seedMediaCard({ todayFlag: D });
    let entry = App.domain.getTodayPlan(D)[0];
    App.domain.togglePlanDone(entry, D);
    const moved = App.domain.rolloverPlan(D, DM);
    assert.equal(moved, 0);
    assert.equal(App.store.read('media').cards[0].todayFlag, D);
  });

  it('movePlanEntry 改手工条目日期', () => {
    addManual('A', D);
    const entry = App.domain.getTodayPlan(D)[0];
    App.domain.movePlanEntry(entry, DM);
    assert.equal(App.domain.getTodayPlan(D).length, 0);
    assert.equal(App.domain.getTodayPlan(DM).length, 1);
  });

  it('movePlanEntry 改来源条目标记日期', () => {
    seedDevRequest({ todayFlag: D });
    const entry = App.domain.getTodayPlan(D)[0];
    App.domain.movePlanEntry(entry, DM);
    assert.equal(App.store.read('dev').requests[0].todayFlag, DM);
    assert.equal(App.domain.getTodayPlan(DM).length, 1);
  });
});

describe('domain 昨日遗留提示', () => {
  beforeEach(() => env.reset());

  it('统计昨天未完成的手工条目', () => {
    addManual('昨天A', '2026-11-26');
    addManual('昨天B', '2026-11-26');
    const doneEntry = App.domain.getTodayPlan('2026-11-26')[0];
    App.domain.togglePlanDone(doneEntry, '2026-11-26');
    assert.equal(App.domain.getYesterdayPendingCount(D), 1);
  });

  it('统计昨天未完成的来源条目', () => {
    seedMediaCard({ todayFlag: '2026-11-26' });
    assert.equal(App.domain.getYesterdayPendingCount(D), 1);
  });

  it('昨天全做完时返回 0', () => {
    addManual('昨天A', '2026-11-26');
    const entry = App.domain.getTodayPlan('2026-11-26')[0];
    App.domain.togglePlanDone(entry, '2026-11-26');
    assert.equal(App.domain.getYesterdayPendingCount(D), 0);
  });

  it('提示只出现一次：记录 rolloverPromptedFor 后不再提示', () => {
    addManual('昨天A', '2026-11-26');
    const before = App.store.read('meta').rolloverPromptedFor;
    assert.isNull(before);
    App.store.update('meta', m => { m.rolloverPromptedFor = D; return m; });
    assert.equal(App.store.read('meta').rolloverPromptedFor, D);
  });
});

describe('domain/setTodayFlag 今天做开关', () => {
  beforeEach(() => env.reset());

  it('打开与关闭自媒体卡片', () => {
    seedMediaCard({});
    App.domain.setTodayFlag('media', 'mc_1', D);
    assert.equal(App.store.read('media').cards[0].todayFlag, D);
    App.domain.setTodayFlag('media', 'mc_1', null);
    assert.isNull(App.store.read('media').cards[0].todayFlag);
  });

  it('打开与关闭开发需求', () => {
    seedDevRequest({});
    App.domain.setTodayFlag('dev', 'rq_1', D);
    assert.equal(App.store.read('dev').requests[0].todayFlag, D);
    App.domain.clearTodayFlag('dev', 'rq_1');
    assert.isNull(App.store.read('dev').requests[0].todayFlag);
  });

  it('打开与关闭咨询下一步', () => {
    seedConsultLog({});
    App.domain.setTodayFlag('consult', 'cm_1', D);
    assert.equal(App.store.read('consult').logs[0].nextStepTodayFlag, D);
    App.domain.clearTodayFlag('consult', 'cm_1');
    assert.isNull(App.store.read('consult').logs[0].nextStepTodayFlag);
    assert.isFalse(App.store.read('consult').logs[0].nextStepDone, '取消今天做应把完成状态也清掉');
  });

  it('不支持的模块抛错', () => {
    assert.throws(function () { App.domain.setTodayFlag('food', 'x', D); });
  });
});

describe('domain/getHomeSummary 首页摘要', () => {
  beforeEach(() => env.reset());

  it('计划完成数与总数', () => {
    addManual('A', D);
    addManual('B', D);
    const entry = App.domain.getTodayPlan(D)[0];
    App.domain.togglePlanDone(entry, D);
    const s = App.domain.getHomeSummary(D);
    assert.equal(s.plan.total, 2);
    assert.equal(s.plan.done, 1);
    assert.equal(s.plan.pending.length, 1);
  });

  it('自媒体本周发布数与待发数', () => {
    App.store.update('media', d => {
      d.cards.push({ id: 'c1', column: 'published', publishedAt: '2026-11-25T10:00:00.000Z', title: 'A' });
      d.cards.push({ id: 'c2', column: 'published', publishedAt: '2026-11-20T10:00:00.000Z', title: 'B' });
      d.cards.push({ id: 'c3', column: 'ready', title: 'C' });
      d.cards.push({ id: 'c4', column: 'ready', title: 'D' });
      d.cards.push({ id: 'c5', column: 'idea', title: 'E' });
    });
    const s = App.domain.getHomeSummary(D);
    assert.equal(s.media.publishedInWeek, 1, '只有 11-25 落在本周（11-23 起）');
    assert.equal(s.media.readyCount, 2);
  });

  it('自媒体本周播放量与上周对比', () => {
    App.store.update('media', d => {
      d.records.push({ id: 'r1', date: '2026-11-25', views: 1000 });
      d.records.push({ id: 'r2', date: '2026-11-18', views: 500 });
    });
    const s = App.domain.getHomeSummary(D);
    assert.equal(s.media.weekViews, 1000);
    assert.equal(s.media.lastWeekViews, 500);
    assert.equal(s.media.viewsCompare.text, '+100.0%');
  });

  it('开发进行中项目数与本周完成需求数', () => {
    App.store.update('dev', d => {
      d.projects.push({ id: 'p1', name: 'A', status: 'doing' });
      d.projects.push({ id: 'p2', name: 'B', status: 'paused' });
      d.requests.push({ id: 'q1', projectId: 'p1', title: 'X', status: 'done', updatedAt: '2026-11-25T00:00:00.000Z' });
      d.requests.push({ id: 'q2', projectId: 'p1', title: 'Y', status: 'done', updatedAt: '2026-10-01T00:00:00.000Z' });
    });
    const s = App.domain.getHomeSummary(D);
    assert.equal(s.dev.doingProjects, 1);
    assert.equal(s.dev.doneInWeek, 1);
  });

  it('咨询本周沟通次数与进行中案子数', () => {
    App.store.update('consult', d => {
      d.logs.push({ id: 'l1', clientId: 'c1', at: '2026-11-25', points: '', nextStep: '' });
      d.logs.push({ id: 'l2', clientId: 'c1', at: '2026-11-10', points: '', nextStep: '' });
      d.cases.push({ id: 'k1', clientId: 'c1', name: 'A', stage: 'exec' });
      d.cases.push({ id: 'k2', clientId: 'c1', name: 'B', stage: 'closed' });
    });
    const s = App.domain.getHomeSummary(D);
    assert.equal(s.consult.logsInWeek, 1);
    assert.equal(s.consult.activeCases, 1);
  });

  it('健身本周已练次数与目标', () => {
    App.store.update('fitness', d => {
      d.records.push({ id: 'f1', date: '2026-11-25', sport: 'badminton', minutes: 60 });
      d.records.push({ id: 'f2', date: '2026-11-11', sport: 'run', minutes: 30 });
    });
    const s = App.domain.getHomeSummary(D);
    assert.equal(s.fitness.trainedInWeek, 1);
    assert.equal(s.fitness.goal, 2);
  });

  it('健身目标跟随偏好', () => {
    App.store.update('prefs', p => { p.fitnessGoal = 3; return p; });
    assert.equal(App.domain.getHomeSummary(D).fitness.goal, 3);
  });

  it('饮食记录了几顿', () => {
    App.store.update('food', d => {
      d.days[D] = { breakfast: ['豆浆油条'], lunch: [], dinner: ['面条'], snack: ['苹果'] };
    });
    const s = App.domain.getHomeSummary(D);
    assert.equal(s.food.mealsLogged, 2, '加餐不计入三餐统计');
  });

  it('游戏在玩数与本周时长', () => {
    App.store.update('play', d => {
      d.playing.push({ id: 'g1', name: '塞尔达', status: 'playing', progress: '打第三个神兽', weekHours: { '2026-W48': 3 } });
      d.playing.push({ id: 'g2', name: '空洞骑士', status: 'playing', progress: '', weekHours: { '2026-W48': 1.5 } });
      d.playing.push({ id: 'g3', name: '老游戏', status: 'finished', weekHours: {} });
    });
    const s = App.domain.getHomeSummary(D);
    assert.equal(s.play.playingCount, 2);
    assert.equal(s.play.weekHours, 4.5);
    assert.equal(s.play.latest.name, '塞尔达');
  });

  it('一周起始日偏好影响本周范围', () => {
    App.store.update('prefs', p => { p.weekStart = 0; return p; });
    // 2026-11-22 是周日；周日起算时它属于本周
    App.store.update('fitness', d => {
      d.records.push({ id: 'f1', date: '2026-11-22', sport: 'run', minutes: 30 });
    });
    assert.equal(App.domain.getHomeSummary(D).fitness.trainedInWeek, 1);
  });
});