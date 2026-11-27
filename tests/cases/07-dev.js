/* 测试用例：开发工作（PRD 10.6） */
const { TR, App, env } = global.__WL_TEST__;
const { describe, it, beforeEach, assert } = TR;

describe('dev/项目', () => {
  beforeEach(() => env.reset());

  it('新建项目默认状态可指定', () => {
    const id = App.dev.newProject({ name: '个人站改版', goal: '让手机上也能看', status: 'doing' });
    const p = App.store.read('dev').projects[0];
    assert.equal(p.id, id);
    assert.equal(p.name, '个人站改版');
    assert.equal(p.status, 'doing');
    assert.equal(p.goal, '让手机上也能看');
  });

  it('不传状态默认想法', () => {
    App.dev.newProject({ name: 'X' });
    assert.equal(App.store.read('dev').projects[0].status, 'idea');
  });

  it('按状态筛选', () => {
    App.dev.newProject({ name: 'A', status: 'doing' });
    App.dev.newProject({ name: 'B', status: 'paused' });
    App.dev.newProject({ name: 'C', status: 'doing' });
    const doing = App.dev.projects().filter(p => p.status === 'doing');
    assert.equal(doing.length, 2);
  });

  it('修改项目状态', () => {
    const id = App.dev.newProject({ name: 'A', status: 'idea' });
    App.dev.updateProject(id, { status: 'doing' });
    assert.equal(App.store.read('dev').projects[0].status, 'doing');
  });

  it('项目状态中文标签', () => {
    assert.equal(App.dev.projectStatusLabel('idea'), '想法');
    assert.equal(App.dev.projectStatusLabel('doing'), '进行中');
    assert.equal(App.dev.projectStatusLabel('paused'), '暂停');
    assert.equal(App.dev.projectStatusLabel('done'), '已完成');
  });

  it('删除项目连带移除其需求并进回收站', () => {
    const pid = App.dev.newProject({ name: 'A' });
    App.dev.newRequest(pid, { title: 'R1' });
    App.dev.newRequest(pid, { title: 'R2' });
    App.dev.deleteProject(pid);
    const dev = App.store.read('dev');
    assert.equal(dev.projects.length, 0);
    assert.equal(dev.requests.length, 0);
    assert.equal(App.store.read('trash').items.length, 1);
  });
});

describe('dev/需求与卡点', () => {
  beforeEach(() => env.reset());

  it('新建需求挂在项目下', () => {
    const pid = App.dev.newProject({ name: 'A' });
    const rid = App.dev.newRequest(pid, { title: '修登录', priority: 'high', estimateHours: 2 });
    const req = App.store.read('dev').requests[0];
    assert.equal(req.id, rid);
    assert.equal(req.projectId, pid);
    assert.equal(req.status, 'todo');
    assert.equal(req.priority, 'high');
    assert.equal(req.estimateHours, 2);
  });

  it('改成卡住但没填卡点 → 拒绝保存', () => {
    const pid = App.dev.newProject({ name: 'A' });
    const rid = App.dev.newRequest(pid, { title: 'R' });
    const r = App.dev.updateRequest(rid, { status: 'blocked' });
    assert.isFalse(r.ok);
    assert.ok(r.error.indexOf('卡在哪里') >= 0);
    assert.equal(App.store.read('dev').requests[0].status, 'todo', '状态应保持原样');
  });

  it('改成卡住且填了卡点 → 保存成功', () => {
    const pid = App.dev.newProject({ name: 'A' });
    const rid = App.dev.newRequest(pid, { title: 'R' });
    const r = App.dev.updateRequest(rid, { status: 'blocked', blocker: '后端接口没给' });
    assert.isTrue(r.ok);
    const req = App.store.read('dev').requests[0];
    assert.equal(req.status, 'blocked');
    assert.equal(req.blocker, '后端接口没给');
  });

  it('卡住的需求在卡点区单独列出', () => {
    const pid = App.dev.newProject({ name: 'A' });
    App.dev.newRequest(pid, { title: '正常需求' });
    const rid = App.dev.newRequest(pid, { title: '卡住的需求' });
    App.dev.updateRequest(rid, { status: 'blocked', blocker: '缺素材' });
    const blocked = App.dev.blockedList(pid);
    const others = App.dev.otherList(pid);
    assert.equal(blocked.length, 1);
    assert.equal(blocked[0].title, '卡住的需求');
    assert.equal(others.length, 1);
    assert.equal(others[0].title, '正常需求');
  });

  it('已完成的需求计数正确', () => {
    const pid = App.dev.newProject({ name: 'A' });
    const r1 = App.dev.newRequest(pid, { title: 'R1' });
    App.dev.newRequest(pid, { title: 'R2' });
    App.dev.updateRequest(r1, { status: 'done' });
    assert.equal(App.dev.doneCount(pid), 1);
    assert.equal(App.dev.requestsOf(pid).length, 2);
  });

  it('需求状态中文标签', () => {
    assert.equal(App.dev.requestStatusLabel('todo'), '待做');
    assert.equal(App.dev.requestStatusLabel('doing'), '在做');
    assert.equal(App.dev.requestStatusLabel('blocked'), '卡住');
    assert.equal(App.dev.requestStatusLabel('done'), '完成');
  });

  it('删除需求进回收站', () => {
    const pid = App.dev.newProject({ name: 'A' });
    const rid = App.dev.newRequest(pid, { title: 'R' });
    App.dev.deleteRequest(rid);
    assert.equal(App.store.read('dev').requests.length, 0);
    const trash = App.store.read('trash').items;
    assert.equal(trash.length, 1);
    assert.equal(trash[0].module, 'dev');
  });

  it('需求开今天做后出现在今日计划', () => {
    const pid = App.dev.newProject({ name: 'A' });
    const rid = App.dev.newRequest(pid, { title: '今天要修的 bug' });
    App.domain.setTodayFlag('dev', rid, '2026-11-27');
    const list = App.domain.getTodayPlan('2026-11-27');
    assert.equal(list.length, 1);
    assert.equal(list[0].title, '今天要修的 bug');
    assert.equal(list[0].source, 'dev');
  });
});

describe('dev/项目笔记', () => {
  beforeEach(() => env.reset());

  it('写入后能读回', () => {
    const pid = App.dev.newProject({ name: 'A' });
    App.dev.saveNote(pid, '第一行\n第二行');
    assert.equal(App.dev.getNote(pid), '第一行\n第二行');
  });

  it('不同项目笔记互不干扰', () => {
    const a = App.dev.newProject({ name: 'A' });
    const b = App.dev.newProject({ name: 'B' });
    App.dev.saveNote(a, '注A');
    App.dev.saveNote(b, '注B');
    assert.equal(App.dev.getNote(a), '注A');
    assert.equal(App.dev.getNote(b), '注B');
  });

  it('没写过笔记返回空字符串', () => {
    const pid = App.dev.newProject({ name: 'A' });
    assert.equal(App.dev.getNote(pid), '');
  });

  it('删除项目同时删掉笔记', () => {
    const pid = App.dev.newProject({ name: 'A' });
    App.dev.saveNote(pid, 'x');
    App.dev.deleteProject(pid);
    assert.equal(App.dev.getNote(pid), '');
  });
});