/* 测试用例：咨询工作（PRD 10.7） */
const { TR, App, env } = global.__WL_TEST__;
const { describe, it, beforeEach, assert } = TR;

const D = '2026-11-27';

describe('consult/客户', () => {
  beforeEach(() => env.reset());

  it('新建客户默认潜在', () => {
    const id = App.consult.newClient({ name: '张老师' });
    const c = App.store.read('consult').clients[0];
    assert.equal(c.id, id);
    assert.equal(c.name, '张老师');
    assert.equal(c.status, 'potential');
  });

  it('按状态筛选', () => {
    App.consult.newClient({ name: 'A', status: 'potential' });
    App.consult.newClient({ name: 'B', status: 'active' });
    App.consult.newClient({ name: 'C', status: 'active' });
    const active = App.consult.clients().filter(c => c.status === 'active');
    assert.equal(active.length, 2);
  });

  it('修改客户状态', () => {
    const id = App.consult.newClient({ name: 'A' });
    App.consult.updateClient(id, { status: 'active' });
    assert.equal(App.store.read('consult').clients[0].status, 'active');
  });

  it('客户状态中文标签', () => {
    assert.equal(App.consult.clientStatusLabel('potential'), '潜在');
    assert.equal(App.consult.clientStatusLabel('active'), '合作中');
    assert.equal(App.consult.clientStatusLabel('closed'), '已结束');
  });

  it('删除客户连带移除沟通记录与案子', () => {
    const id = App.consult.newClient({ name: 'A' });
    App.consult.newLog(id, { at: D, points: '聊了' });
    App.consult.newCase(id, { name: '案子' });
    App.consult.deleteClient(id);
    const consult = App.store.read('consult');
    assert.equal(consult.clients.length, 0);
    assert.equal(consult.logs.length, 0);
    assert.equal(consult.cases.length, 0);
    assert.equal(App.store.read('trash').items.length, 1);
  });
});

describe('consult/沟通时间轴', () => {
  beforeEach(() => env.reset());

  it('按时间倒序排列', () => {
    const id = App.consult.newClient({ name: 'A' });
    App.consult.newLog(id, { at: '2026-11-20', points: '第一次' });
    App.consult.newLog(id, { at: '2026-11-27', points: '第三次' });
    App.consult.newLog(id, { at: '2026-11-24', points: '第二次' });
    const logs = App.consult.logsOf(id);
    assert.deepEqual(logs.map(l => l.points), ['第三次', '第二次', '第一次']);
  });

  it('只取该客户的记录', () => {
    const a = App.consult.newClient({ name: 'A' });
    const b = App.consult.newClient({ name: 'B' });
    App.consult.newLog(a, { at: D, points: 'A的' });
    App.consult.newLog(b, { at: D, points: 'B的' });
    assert.equal(App.consult.logsOf(a).length, 1);
    assert.equal(App.consult.logsOf(a)[0].points, 'A的');
  });

  it('沟通方式中文标签', () => {
    assert.equal(App.consult.channelLabel('wechat'), '微信');
    assert.equal(App.consult.channelLabel('phone'), '电话');
    assert.equal(App.consult.channelLabel('meeting'), '会议');
  });

  it('下一步标成今天做后进今日计划', () => {
    const id = App.consult.newClient({ name: '张老师' });
    const logId = App.consult.newLog(id, { at: D, points: '确认报价', nextStep: '发报价单' });
    App.domain.setTodayFlag('consult', logId, D);
    const plan = App.domain.getTodayPlan(D);
    assert.equal(plan.length, 1);
    assert.equal(plan[0].title, '发报价单');
    assert.equal(plan[0].source, 'consult');
  });

  it('没有下一步的记录不进今日计划', () => {
    const id = App.consult.newClient({ name: 'A' });
    const logId = App.consult.newLog(id, { at: D, points: '只是聊聊' });
    App.domain.setTodayFlag('consult', logId, D);
    assert.equal(App.domain.getTodayPlan(D).length, 0);
  });

  it('删除沟通记录进回收站', () => {
    const id = App.consult.newClient({ name: 'A' });
    const logId = App.consult.newLog(id, { at: D, points: 'X' });
    App.consult.deleteLog(logId);
    assert.equal(App.store.read('consult').logs.length, 0);
    assert.equal(App.store.read('trash').items.length, 1);
  });
});

describe('consult/案子阶段', () => {
  beforeEach(() => env.reset());

  it('新案子默认了解需求阶段', () => {
    const id = App.consult.newClient({ name: 'A' });
    App.consult.newCase(id, { name: '课改' });
    assert.equal(App.store.read('consult').cases[0].stage, 'need');
  });

  it('推一阶段按顺序前进', () => {
    const id = App.consult.newClient({ name: 'A' });
    const caseId = App.consult.newCase(id, { name: '课改' });
    App.consult.shiftStage(caseId, 1);
    assert.equal(App.store.read('consult').cases[0].stage, 'plan');
    App.consult.shiftStage(caseId, 1);
    assert.equal(App.store.read('consult').cases[0].stage, 'exec');
  });

  it('推一阶段到结案后不再越界', () => {
    const id = App.consult.newClient({ name: 'A' });
    const caseId = App.consult.newCase(id, { name: '课改', stage: 'closed' });
    App.consult.shiftStage(caseId, 1);
    assert.equal(App.store.read('consult').cases[0].stage, 'closed');
  });

  it('退一阶段按顺序后退，不越界', () => {
    const id = App.consult.newClient({ name: 'A' });
    const caseId = App.consult.newCase(id, { name: '课改', stage: 'exec' });
    App.consult.shiftStage(caseId, -1);
    assert.equal(App.store.read('consult').cases[0].stage, 'plan');
    App.consult.shiftStage(caseId, -1);
    App.consult.shiftStage(caseId, -1);
    assert.equal(App.store.read('consult').cases[0].stage, 'need');
  });

  it('阶段说明可编辑', () => {
    const id = App.consult.newClient({ name: 'A' });
    const caseId = App.consult.newCase(id, { name: '课改' });
    App.consult.updateCase(caseId, { stageNote: '已给两个方案' });
    assert.equal(App.store.read('consult').cases[0].stageNote, '已给两个方案');
  });

  it('阶段中文标签完整', () => {
    assert.deepEqual(
      App.consult.STAGES.map(s => s.value),
      ['need', 'plan', 'exec', 'review', 'closed']
    );
    assert.equal(App.consult.stageLabel('review'), '复盘');
  });

  it('完成某条沟通的下一步不影响案子阶段', () => {
    const clientId = App.consult.newClient({ name: 'A' });
    const caseId = App.consult.newCase(clientId, { name: '课改', stage: 'plan' });
    const logId = App.consult.newLog(clientId, { at: D, points: 'X', nextStep: '给方案' });
    App.domain.setTodayFlag('consult', logId, D);
    const entry = App.domain.getTodayPlan(D)[0];
    App.domain.togglePlanDone(entry, D);
    const cases = App.store.read('consult').cases;
    assert.equal(cases[0].stage, 'plan');
    assert.equal(cases[0].id, caseId);
  });
});

describe('consult/本周待跟进', () => {
  beforeEach(() => env.reset());

  it('只列出本周内需要跟进的客户', () => {
    App.consult.newClient({ name: '本周的', nextFollowUpAt: '2026-11-25' });
    App.consult.newClient({ name: '下周的', nextFollowUpAt: '2026-12-02' });
    App.consult.newClient({ name: '没约的', nextFollowUpAt: null });
    const list = App.consult.followUpThisWeek(D);
    assert.equal(list.length, 1);
    assert.equal(list[0].name, '本周的');
  });

  it('周一边界：本周一是 11-23', () => {
    App.consult.newClient({ name: '周一', nextFollowUpAt: '2026-11-23' });
    App.consult.newClient({ name: '上周日', nextFollowUpAt: '2026-11-22' });
    const list = App.consult.followUpThisWeek(D);
    assert.equal(list.length, 1);
    assert.equal(list[0].name, '周一');
  });
});