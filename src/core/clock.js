/* 日期与周工具。所有日期对外统一使用本地时区下的 'YYYY-MM-DD' 字符串。 */
window.App = window.App || {};

App.clock = (function () {
  function pad(n) { return String(n).padStart(2, '0'); }

  function isoDate(date) {
    return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate());
  }

  function parseIso(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
    if (!m) return null;
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    d.setHours(0, 0, 0, 0);
    return d;
  }

  function isValidIso(iso) {
    const d = parseIso(iso);
    return !!d && isoDate(d) === iso;
  }

  function todayIso() { return isoDate(new Date()); }

  function nowIsoString() { return new Date().toISOString(); }

  function addDays(iso, n) {
    const d = parseIso(iso);
    if (!d) return null;
    d.setDate(d.getDate() + n);
    return isoDate(d);
  }

  /** weekStart=1 表示周一开头（默认），0 表示周日开头 */
  function weekStartIso(iso, weekStart) {
    const d = parseIso(iso);
    if (!d) return null;
    const ws = weekStart === 0 ? 0 : 1;
    const day = d.getDay();
    const diff = (day - ws + 7) % 7;
    d.setDate(d.getDate() - diff);
    return isoDate(d);
  }

  /** ISO 8601 周编号，如 2026-W48 */
  function weekKey(iso) {
    const d = parseIso(iso);
    if (!d) return null;
    const target = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    // ISO：周四决定所属年份
    const dayNr = (target.getDay() + 6) % 7;
    target.setDate(target.getDate() - dayNr + 3);
    const firstThursday = new Date(target.getFullYear(), 0, 4);
    const firstDayNr = (firstThursday.getDay() + 6) % 7;
    firstThursday.setDate(firstThursday.getDate() - firstDayNr + 3);
    const week = 1 + Math.round((target - firstThursday) / (7 * 24 * 3600 * 1000));
    return target.getFullYear() + '-W' + pad(week);
  }

  /** 给定 weekKey 返回该周起始日（周一） */
  function weekKeyToStartIso(key) {
    const m = /^(\d{4})-W(\d{2})$/.exec(String(key || ''));
    if (!m) return null;
    const year = Number(m[1]);
    const week = Number(m[2]);
    const jan4 = new Date(year, 0, 4);
    const jan4DayNr = (jan4.getDay() + 6) % 7;
    const week1Monday = new Date(year, 0, 4 - jan4DayNr);
    week1Monday.setDate(week1Monday.getDate() + (week - 1) * 7);
    return isoDate(week1Monday);
  }

  function startOfMonth(iso) {
    const d = parseIso(iso);
    if (!d) return null;
    return isoDate(new Date(d.getFullYear(), d.getMonth(), 1));
  }

  function startOfNextMonth(iso) {
    const d = parseIso(iso);
    if (!d) return null;
    return isoDate(new Date(d.getFullYear(), d.getMonth() + 1, 1));
  }

  function startOfYear(iso) {
    const d = parseIso(iso);
    if (!d) return null;
    return isoDate(new Date(d.getFullYear(), 0, 1));
  }

  function daysInMonth(year, monthIndex) {
    return new Date(year, monthIndex + 1, 0).getDate();
  }

  /** 月份格子：返回 { iso, day, inMonth } 数组，从周一开始补满整周 */
  function monthGrid(iso, weekStart) {
    const d = parseIso(iso);
    if (!d) return [];
    const first = new Date(d.getFullYear(), d.getMonth(), 1);
    const gridStart = parseIso(weekStartIso(isoDate(first), weekStart));
    const total = daysInMonth(d.getFullYear(), d.getMonth());
    const cells = [];
    for (let i = 0; i < 42; i++) {
      const cur = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
      cells.push({
        iso: isoDate(cur),
        day: cur.getDate(),
        inMonth: cur.getMonth() === d.getMonth()
      });
      if (i >= 34 && isoDate(cur) >= isoDate(new Date(d.getFullYear(), d.getMonth(), total))) break;
    }
    return cells;
  }

  const WEEKDAY_CN = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

  function formatCn(iso, withWeekday) {
    const d = parseIso(iso);
    if (!d) return '';
    const base = d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() + '日';
    return withWeekday ? base + ' ' + WEEKDAY_CN[d.getDay()] : base;
  }

  function isSameWeek(a, b, weekStart) {
    if (!a || !b) return false;
    return weekStartIso(a, weekStart) === weekStartIso(b, weekStart);
  }

  /** 本周内某天（周一~周日）的 iso */
  function dayOfWeekIso(baseIso, dayIndex, weekStart) {
    const start = weekStartIso(baseIso, weekStart);
    const ws = weekStart === 0 ? 0 : 1;
    const offset = ((dayIndex - ws) + 7) % 7;
    return addDays(start, offset);
  }

  return {
    pad,
    isoDate,
    parseIso,
    isValidIso,
    todayIso,
    nowIsoString,
    addDays,
    weekStartIso,
    weekKey,
    weekKeyToStartIso,
    startOfMonth,
    startOfNextMonth,
    startOfYear,
    daysInMonth,
    monthGrid,
    formatCn,
    isSameWeek,
    dayOfWeekIso,
    WEEKDAY_CN
  };
})();