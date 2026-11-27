/* 测试用例：日期与周工具 */
const { TR, App } = global.__WL_TEST__;
const { describe, it, assert } = TR;

describe('core/clock 日期与周工具', () => {

  it('isoDate 输出本地日期字符串', () => {
    const d = new Date(2026, 10, 27);
    assert.equal(App.clock.isoDate(d), '2026-11-27');
  });

  it('isValidIso 拒绝非法日期', () => {
    assert.isTrue(App.clock.isValidIso('2026-11-27'));
    assert.isFalse(App.clock.isValidIso('2026-02-30'));
    assert.isFalse(App.clock.isValidIso('2026-13-01'));
    assert.isFalse(App.clock.isValidIso('abc'));
    assert.isFalse(App.clock.isValidIso(''));
  });

  it('addDays 跨月正确', () => {
    assert.equal(App.clock.addDays('2026-01-31', 1), '2026-02-01');
    assert.equal(App.clock.addDays('2026-11-27', 4), '2026-12-01');
    assert.equal(App.clock.addDays('2026-03-01', -1), '2026-02-28');
  });

  it('addDays 跨年正确', () => {
    assert.equal(App.clock.addDays('2026-12-31', 1), '2027-01-01');
    assert.equal(App.clock.addDays('2026-01-01', -1), '2025-12-31');
  });

  it('weekStartIso 周一起算：周五回到本周一', () => {
    // 2026-11-27 是周五
    assert.equal(App.clock.weekStartIso('2026-11-27', 1), '2026-11-23');
  });

  it('weekStartIso 周日自己就是一周开始（周日模式）', () => {
    // 2026-11-29 是周日
    assert.equal(App.clock.weekStartIso('2026-11-29', 0), '2026-11-29');
  });

  it('weekStartIso 周一在周日起算模式下属于上一周', () => {
    // 2026-11-23 是周一；周日模式下一周从 11-22 开始
    assert.equal(App.clock.weekStartIso('2026-11-23', 0), '2026-11-22');
    // 周日模式：周日当周开始
    assert.equal(App.clock.weekStartIso('2026-11-22', 0), '2026-11-22');
  });

  it('weekKey 计算 ISO 周号', () => {
    assert.equal(App.clock.weekKey('2026-11-23'), '2026-W48');
    assert.equal(App.clock.weekKey('2026-11-29'), '2026-W48');
    assert.equal(App.clock.weekKey('2026-11-30'), '2026-W49');
  });

  it('weekKey 处理跨年边界', () => {
    // 2026-12-31 是周四，属于 2026-W53
    assert.equal(App.clock.weekKey('2026-12-31'), '2026-W53');
    // 2027-01-01 是周五，仍属 2026 最后一周
    assert.equal(App.clock.weekKey('2027-01-01'), '2026-W53');
    // 2021-01-01 是周五，属于 2020-W53
    assert.equal(App.clock.weekKey('2021-01-01'), '2020-W53');
  });

  it('weekKeyToStartIso 反解周一日期', () => {
    assert.equal(App.clock.weekKeyToStartIso('2026-W48'), '2026-11-23');
    assert.equal(App.clock.weekKeyToStartIso('2026-W01'), '2025-12-29');
    assert.isNull(App.clock.weekKeyToStartIso('bad'));
  });

  it('startOfMonth / startOfNextMonth', () => {
    assert.equal(App.clock.startOfMonth('2026-11-27'), '2026-11-01');
    assert.equal(App.clock.startOfNextMonth('2026-11-27'), '2026-12-01');
    assert.equal(App.clock.startOfNextMonth('2026-12-15'), '2027-01-01');
  });

  it('startOfYear', () => {
    assert.equal(App.clock.startOfYear('2026-11-27'), '2026-01-01');
  });

  it('monthGrid 覆盖整月且首格为周一', () => {
    const cells = App.clock.monthGrid('2026-11-15', 1);
    assert.equal(cells[0].iso, '2026-10-26');
    const inMonth = cells.filter(c => c.inMonth);
    assert.equal(inMonth.length, 30);
    assert.equal(inMonth[0].iso, '2026-11-01');
    assert.equal(inMonth[inMonth.length - 1].iso, '2026-11-30');
  });

  it('monthGrid 二月闰年天数正确', () => {
    const cells = App.clock.monthGrid('2028-02-10', 1).filter(c => c.inMonth);
    assert.equal(cells.length, 29);
  });

  it('monthGrid 非闰年二月 28 天', () => {
    const cells = App.clock.monthGrid('2026-02-10', 1).filter(c => c.inMonth);
    assert.equal(cells.length, 28);
  });

  it('formatCn 输出中文日期与星期', () => {
    assert.equal(App.clock.formatCn('2026-11-27'), '2026年11月27日');
    assert.equal(App.clock.formatCn('2026-11-27', true), '2026年11月27日 周五');
  });

  it('isSameWeek 判断同周', () => {
    assert.isTrue(App.clock.isSameWeek('2026-11-23', '2026-11-29', 1));
    assert.isFalse(App.clock.isSameWeek('2026-11-23', '2026-11-30', 1));
  });

  it('dayOfWeekIso 取本周某天', () => {
    assert.equal(App.clock.dayOfWeekIso('2026-11-27', 3, 1), '2026-11-25');
    assert.equal(App.clock.dayOfWeekIso('2026-11-27', 0, 1), '2026-11-29');
  });
});