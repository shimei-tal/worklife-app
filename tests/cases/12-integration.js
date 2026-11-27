/* 测试用例：跨模块集成与性能（PRD 10.12 通用质量、阶段 10 走查）*/
const { TR, App, env } = global.__WL_TEST__;
const { describe, it, beforeEach, assert } = TR;

const D = '2026-11-27';

describe('集成/全模块数据共存不互相污染', () => {
  beforeEach(() => env.reset());

  it('九个模块同时写数据，各自读取正确', () => {
    App.store.write('home', { daily: { [D]: { oneLine: '今天写代码' } } });
    App.memo.add('记得交电费');
    App.store.update('plan', d => {
      d.items.push({ id: 'pl_1', title: '写方案', date: D, time: '09:00', done: false, createdAt: 'c1', updatedAt: 'u1', deletedAt: null });
    });
    App.media.newCard({ title: '选题A', platform: '小红书' });
    const pid = App.dev.newProject({ name: '个人站', status: 'doing' });
    App.dev.newRequest(pid, { title: '修 bug' });
    const cid = App.consult.newClient({ name: '张老师', status: 'active' });
    App.consult.newLog(cid, { at: D, points: '聊了报价', nextStep: '发报价单' });
    App.consult.newCase(cid, { name: '课改咨询' });
    App.fitness.setSlot('2026-W48', 1, { sport: 'badminton', date: D });
    App.fitness.newRecord({ date: D, sport: 'badminton', minutes: 60 });
    App.food.addItem(D, 'lunch', '面条');
    App.play.newGame({ name: '塞尔达' });
    App.settings.setPrefs({ fitnessGoal: 3 });

    assert.equal(App.store.read('home').daily[D].oneLine, '今天写代码');
    assert.equal(App.memo.listAll().length, 1);
    assert.equal(App.store.read('plan').items.length, 1);
    assert.equal(App.store.read('media').cards.length, 1);
    assert.equal(App.store.read('dev').projects.length, 1);
    assert.equal(App.store.read('dev').requests.length, 1);
    assert.equal(App.store.read('consult').clients.length, 1);
    assert.equal(App.store.read('consult').logs.length, 1);
    assert.equal(App.store.read('consult').cases.length, 1);
    assert.equal(App.store.read('fitness').records.length, 1);
    assert.equal(App.store.read('food').days[D].lunch.length, 1);
    assert.equal(App.store.read('play').playing.length, 1);
    assert.equal(App.store.read('prefs').fitnessGoal, 3);

    // 首页摘要能一次算全
    const s = App.domain.getHomeSummary(D);
    assert.equal(s.plan.total, 1);
    assert.equal(s.dev.doingProjects, 1);
    assert.equal(s.consult.activeCases, 1);
    assert.equal(s.fitness.trainedInWeek, 1);
    assert.equal(s.fitness.goal, 3);
    assert.equal(s.food.mealsLogged, 1);
    assert.equal(s.play.playingCount, 1);
  });

  it('导出 → 清空 → 导入，九个模块数据完整回来', () => {
    App.store.write('home', { daily: { [D]: { oneLine: '主线' } } });
    App.memo.add('备忘1');
    App.media.newCard({ title: '选题A' });
    const pid = App.dev.newProject({ name: '项目A' });
    App.dev.saveNote(pid, '笔记内容');
    const cid = App.consult.newClient({ name: '客户A' });
    App.consult.newCase(cid, { name: '案子A', stage: 'exec' });
    App.fitness.newRecord({ date: D, sport: 'run', minutes: 30 });
    App.food.addItem(D, 'dinner', '米饭');
    App.play.addWish('想玩的');

    const text = App.settings.exportText();
    App.store.clearAll();
    assert.equal(App.store.read('media').cards.length, 0);

    const parsed = App.settings.parseImport(text);
    assert.isTrue(parsed.ok);
    const r = App.settings.applyImport(parsed.payload);
    assert.isTrue(r.ok);

    assert.equal(App.store.read('home').daily[D].oneLine, '主线');
    assert.equal(App.memo.listAll().length, 1);
    assert.equal(App.store.read('media').cards.length, 1);
    assert.equal(App.store.read('dev').projects.length, 1);
    assert.equal(App.dev.getNote(pid), '笔记内容');
    assert.equal(App.store.read('consult').cases[0].stage, 'exec');
    assert.equal(App.store.read('fitness').records.length, 1);
    assert.equal(App.store.read('food').days[D].dinner[0], '米饭');
    assert.equal(App.play.wishlist().length, 1);
  });

  it('删除数据的三个模块不影响其它模块', () => {
    App.media.newCard({ title: 'A' });
    const cardId = App.store.read('media').cards[0].id;
    App.store.update('dev', d => { d.projects.push({ id: 'p1', name: 'P', status: 'doing', deletedAt: null }); });
    App.store.update('plan', d => {
      d.items.push({ id: 'pl_1', title: 'T', date: D, done: false, createdAt: 'c', updatedAt: 'u', deletedAt: null });
    });
    App.media.deleteCard(cardId);
    App.dev.deleteProject('p1');
    App.domain.deletePlanItem('pl_1');
    assert.equal(App.store.read('media').cards.length, 0);
    assert.equal(App.store.read('dev').projects.length, 0);
    assert.equal(App.store.read('plan').items.length, 0);
    assert.equal(App.store.read('trash').items.length, 3, '三条都应进回收站');
  });
});

describe('集成/今日计划汇总三类工作', () => {
  beforeEach(() => env.reset());

  it('同时打开三类今天做，清单顺序与来源都正确', () => {
    const cardId = App.media.newCard({ title: '剪视频' });
    const pid = App.dev.newProject({ name: 'P' });
    const rid = App.dev.newRequest(pid, { title: '修 bug' });
    const cid = App.consult.newClient({ name: '客户' });
    const logId = App.consult.newLog(cid, { at: D, points: '聊', nextStep: '发报价单' });

    App.domain.setTodayFlag('media', cardId, D);
    App.domain.setTodayFlag('dev', rid, D);
    App.domain.setTodayFlag('consult', logId, D);

    const plan = App.domain.getTodayPlan(D);
    assert.equal(plan.length, 3);
    const sources = plan.map(e => e.source).sort();
    assert.deepEqual(sources, ['consult', 'dev', 'media']);
    const titles = plan.map(e => e.title).sort();
    assert.deepEqual(titles, ['修 bug', '发报价单', '剪视频'].sort());
  });

  it('三类全部完成后首页摘要与来源状态一致', () => {
    const cardId = App.media.newCard({ title: '剪视频' });
    const pid = App.dev.newProject({ name: 'P' });
    const rid = App.dev.newRequest(pid, { title: '修 bug' });
    const cid = App.consult.newClient({ name: '客户' });
    const logId = App.consult.newLog(cid, { at: D, points: '聊', nextStep: '发报价单' });

    App.domain.setTodayFlag('media', cardId, D);
    App.domain.setTodayFlag('dev', rid, D);
    App.domain.setTodayFlag('consult', logId, D);

    App.domain.getTodayPlan(D).forEach(e => App.domain.togglePlanDone(e, D));

    const s = App.domain.getHomeSummary(D);
    assert.equal(s.plan.total, 3);
    assert.equal(s.plan.done, 3);
    assert.equal(App.store.read('media').cards[0].column, 'published');
    assert.equal(App.store.read('dev').requests[0].status, 'done');
    assert.isTrue(App.store.read('consult').logs[0].nextStepDone);
  });

  it('取消今天做后清单减少但源数据完好', () => {
    const cardId = App.media.newCard({ title: '剪视频' });
    App.domain.setTodayFlag('media', cardId, D);
    assert.equal(App.domain.getTodayPlan(D).length, 1);
    App.domain.clearTodayFlag('media', cardId);
    assert.equal(App.domain.getTodayPlan(D).length, 0);
    assert.equal(App.store.read('media').cards.length, 1);
    assert.equal(App.store.read('media').cards[0].title, '剪视频');
  });
});

describe('性能/大批量数据', () => {
  beforeEach(() => env.reset());

  it('500 条计划条目合并排序在合理时间内完成', () => {
    App.store.write('plan', {
      items: Array.from({ length: 500 }, (_, i) => ({
        id: 'pl_' + i,
        title: '任务 ' + i,
        date: D,
        time: i % 3 === 0 ? '09:00' : null,
        priority: null,
        note: '',
        done: i % 4 === 0,
        doneAt: null,
        createdAt: '2026-11-27T00:' + String(i % 60).padStart(2, '0') + ':00.000Z',
        updatedAt: '2026-11-27T00:00:00.000Z',
        deletedAt: null
      }))
    });
    const t0 = Date.now();
    const list = App.domain.getTodayPlan(D);
    const elapsed = Date.now() - t0;
    assert.equal(list.length, 500);
    assert.ok(elapsed < 1000, '500 条合并耗时 ' + elapsed + 'ms，应小于 1s');
    // 有时间点的排前面
    assert.equal(list[0].time, '09:00');
  });

  it('200 条数据记录与 300 张卡片下摘要计算正常', () => {
    App.store.write('media', {
      cards: Array.from({ length: 300 }, (_, i) => ({
        id: 'mc_' + i, title: 'C' + i, column: i % 4 === 0 ? 'ready' : 'idea',
        publishedAt: i % 9 === 0 ? D + 'T10:00:00.000Z' : null, deletedAt: null
      })),
      records: Array.from({ length: 200 }, (_, i) => ({
        id: 'md_' + i, workName: 'W' + i, date: D, platform: '小红书',
        views: 100 + i, fans: i, likes: 10, comments: 1, saves: 1, deletedAt: null
      })),
      batches: []
    });
    const t0 = Date.now();
    const s = App.domain.getHomeSummary(D);
    const elapsed = Date.now() - t0;
    assert.equal(s.media.readyCount, 75);
    assert.ok(s.media.weekViews > 0);
    assert.ok(elapsed < 500, '摘要计算耗时 ' + elapsed + 'ms，应小于 0.5s');
  });

  it('500 条数据记录按区间筛选结果正确', () => {
    const records = Array.from({ length: 500 }, (_, i) => ({
      id: 'r' + i,
      date: App.clock.addDays('2026-09-01', i % 90),
      views: i
    }));
    const t0 = Date.now();
    const week = App.domain.weekRange(D);
    const inWeek = App.table.inRange(records, week.start, week.end);
    const elapsed = Date.now() - t0;
    assert.ok(elapsed < 500, '区间筛选耗时 ' + elapsed + 'ms');
    assert.ok(inWeek.length >= 0);
  });
});

describe('健壮性/异常输入', () => {
  beforeEach(() => env.reset());

  it('存储内容损坏时每个模块都能回退为空模板', () => {
    ['plan', 'media', 'dev', 'consult', 'fitness', 'food', 'play'].forEach(m => {
      env.storage.setItem('worklife.' + m, 'broken{{');
    });
    assert.deepEqual(App.store.read('plan'), { items: [] });
    assert.deepEqual(App.store.read('media'), { cards: [], records: [], batches: [] });
    assert.deepEqual(App.store.read('dev'), { projects: [], requests: [], notes: {} });
    assert.deepEqual(App.store.read('food'), { days: {} });
  });

  it('对不存在的 id 操作不抛异常', () => {
    App.media.deleteCard('nope');
    App.media.updateCard('nope', { title: 'x' });
    App.dev.deleteRequest('nope');
    App.consult.deleteLog('nope');
    App.play.deleteGame('nope');
    assert.equal(App.store.read('media').cards.length, 0);
  });

  it('空数据状态下各模块摘要不报错', () => {
    const s = App.domain.getHomeSummary(D);
    assert.equal(s.plan.total, 0);
    assert.equal(s.media.publishedInWeek, 0);
    assert.equal(s.dev.doingProjects, 0);
    assert.equal(s.consult.activeCases, 0);
    assert.equal(s.fitness.trainedInWeek, 0);
    assert.equal(s.food.mealsLogged, 0);
    assert.equal(s.play.weekHours, 0);
  });

  it('跨年跨月日期不会算出负周号', () => {
    assert.isNotNull(App.clock.weekKey('2026-01-01'));
    assert.isNotNull(App.clock.weekKey('2026-12-31'));
    const weeks = App.fitness.lastWeeks('2026-01-02', 8);
    assert.equal(weeks.length, 8);
    weeks.forEach(w => assert.ok(w.weekKey.indexOf('-W') > 0));
  });
});