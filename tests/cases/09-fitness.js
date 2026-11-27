/* 测试用例：健身计划（PRD 10.8） */
const { TR, App, env } = global.__WL_TEST__;
const { describe, it, beforeEach, assert } = TR;

const D = '2026-11-27'; // 周五，2026-W48

describe('fitness/本周训练位', () => {
  beforeEach(() => env.reset());

  it('默认两个未安排的训练位', () => {
    const slots = App.fitness.slotsOf(App.fitness.currentWeekKey(D));
    assert.equal(slots.length, 2);
    assert.isNull(slots[0].sport);
    assert.isNull(slots[0].date);
    assert.equal(slots[0].index, 1);
    assert.equal(slots[1].index, 2);
  });

  it('设置项目与日期后可读回', () => {
    const wk = App.fitness.currentWeekKey(D);
    App.fitness.setSlot(wk, 1, { sport: 'badminton', date: '2026-11-25' });
    const slots = App.fitness.slotsOf(wk);
    assert.equal(slots[0].sport, 'badminton');
    assert.equal(slots[0].date, '2026-11-25');
    assert.isNull(slots[1].sport, '第二个训练位不应被连带修改');
  });

  it('两个训练位互不影响', () => {
    const wk = App.fitness.currentWeekKey(D);
    App.fitness.setSlot(wk, 1, { sport: 'badminton', date: '2026-11-25' });
    App.fitness.setSlot(wk, 2, { sport: 'run', date: '2026-11-27' });
    const slots = App.fitness.slotsOf(wk);
    assert.equal(slots[0].sport, 'badminton');
    assert.equal(slots[1].sport, 'run');
  });

  it('清空训练位', () => {
    const wk = App.fitness.currentWeekKey(D);
    App.fitness.setSlot(wk, 1, { sport: 'run', date: D });
    App.fitness.setSlot(wk, 1, { sport: null, date: null, doneRecordId: null });
    assert.isNull(App.fitness.slotsOf(wk)[0].sport);
  });

  it('不同周的训练位互不覆盖', () => {
    App.fitness.setSlot('2026-W48', 1, { sport: 'badminton', date: '2026-11-25' });
    App.fitness.setSlot('2026-W49', 1, { sport: 'run', date: '2026-11-30' });
    assert.equal(App.fitness.slotsOf('2026-W48')[0].sport, 'badminton');
    assert.equal(App.fitness.slotsOf('2026-W49')[0].sport, 'run');
  });

  it('不存在的训练位返回失败', () => {
    const r = App.fitness.setSlot('2026-W48', 3, { sport: 'run' });
    assert.isFalse(r.ok);
  });
});

describe('fitness/打卡记录', () => {
  beforeEach(() => env.reset());

  it('新建打卡带默认强度', () => {
    const id = App.fitness.newRecord({ date: D, sport: 'badminton', minutes: 60 });
    const rec = App.store.read('fitness').records[0];
    assert.equal(rec.id, id);
    assert.equal(rec.intensity, 'normal');
    assert.equal(rec.minutes, 60);
  });

  it('打卡后训练位记录完成，出勤格子变实心', () => {
    const wk = App.fitness.currentWeekKey(D);
    App.fitness.setSlot(wk, 1, { sport: 'badminton', date: '2026-11-25' });
    const id = App.fitness.newRecord({ date: '2026-11-25', sport: 'badminton', minutes: 60 });
    App.fitness.setSlot(wk, 1, { doneRecordId: id });

    const weeks = App.fitness.lastWeeks(D, 8);
    const thisWeek = weeks.filter(w => w.weekKey === wk)[0];
    assert.isTrue(thisWeek.cells[0].filled, '本周第一格应变实心');
    assert.equal(thisWeek.cells[0].record.id, id);
    assert.isFalse(thisWeek.cells[1].filled, '第二格还没练');
  });

  it('修改打卡时长', () => {
    const id = App.fitness.newRecord({ date: D, sport: 'run', minutes: 30 });
    App.fitness.updateRecord(id, { minutes: 45 });
    assert.equal(App.store.read('fitness').records[0].minutes, 45);
  });

  it('修改打卡强度', () => {
    const id = App.fitness.newRecord({ date: D, sport: 'run', minutes: 30 });
    App.fitness.updateRecord(id, { intensity: 'hard' });
    assert.equal(App.store.read('fitness').records[0].intensity, 'hard');
  });

  it('删除打卡后训练位回到未完成', () => {
    const wk = App.fitness.currentWeekKey(D);
    const id = App.fitness.newRecord({ date: D, sport: 'run', minutes: 30 });
    App.fitness.setSlot(wk, 1, { sport: 'run', date: D, doneRecordId: id });
    const before = App.fitness.slotsOf(wk)[0];
    assert.equal(before.doneRecordId, id);

    App.fitness.deleteRecord(id);
    assert.equal(App.store.read('fitness').records.length, 0);
    assert.isNull(App.fitness.slotsOf(wk)[0].doneRecordId);
    assert.equal(App.store.read('trash').items.length, 1);
  });

  it('本周已练次数统计', () => {
    App.fitness.newRecord({ date: '2026-11-25', sport: 'badminton', minutes: 60 });
    App.fitness.newRecord({ date: '2026-11-27', sport: 'run', minutes: 30 });
    App.fitness.newRecord({ date: '2026-11-18', sport: 'run', minutes: 30 });
    assert.equal(App.fitness.trainedInWeek(D), 2);
  });

  it('项目与强度中文标签', () => {
    assert.equal(App.fitness.sportLabel('badminton'), '羽毛球');
    assert.equal(App.fitness.sportLabel('run'), '跑步');
    assert.equal(App.fitness.intensityLabel('easy'), '轻松');
    assert.equal(App.fitness.intensityLabel('hard'), '很累');
  });
});

describe('fitness/最近 8 周出勤格子', () => {
  beforeEach(() => env.reset());

  it('返回 8 周，每周两格', () => {
    const weeks = App.fitness.lastWeeks(D, 8);
    assert.equal(weeks.length, 8);
    weeks.forEach(w => assert.equal(w.cells.length, 2));
  });

  it('最后一周是本周，第一周是 7 周前', () => {
    const weeks = App.fitness.lastWeeks(D, 8);
    assert.equal(weeks[7].weekKey, '2026-W48');
    assert.equal(weeks[0].weekKey, '2026-W41');
  });

  it('历史打卡正确落到对应周对应格', () => {
    // 2026-W41 起始日 2026-10-05
    App.fitness.newRecord({ date: '2026-10-06', sport: 'run', minutes: 25 });
    App.fitness.newRecord({ date: '2026-10-10', sport: 'badminton', minutes: 70 });
    const weeks = App.fitness.lastWeeks(D, 8);
    const w41 = weeks[0];
    assert.isTrue(w41.cells[0].filled);
    assert.isTrue(w41.cells[1].filled);
  });

  it('一周只练一次时只有一格实心', () => {
    App.fitness.newRecord({ date: '2026-11-25', sport: 'badminton', minutes: 60 });
    const weeks = App.fitness.lastWeeks(D, 8);
    const thisWeek = weeks[7];
    assert.isTrue(thisWeek.cells[0].filled);
    assert.isFalse(thisWeek.cells[1].filled);
  });

  it('没有记录的周两格都是空的', () => {
    const weeks = App.fitness.lastWeeks(D, 8);
    weeks.forEach(w => {
      assert.isFalse(w.cells[0].filled, w.weekKey + ' 第一格应为空');
      assert.isFalse(w.cells[1].filled, w.weekKey + ' 第二格应为空');
    });
  });

  it('周记录数与实际打卡数一致', () => {
    App.fitness.newRecord({ date: '2026-11-25', sport: 'badminton', minutes: 60 });
    App.fitness.newRecord({ date: '2026-11-26', sport: 'run', minutes: 30 });
    App.fitness.newRecord({ date: '2026-11-27', sport: 'run', minutes: 20 });
    assert.equal(App.fitness.recordsOfWeek('2026-W48').length, 3);
  });
});