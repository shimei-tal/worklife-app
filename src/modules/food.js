/* 饮食计划：只记录每天三餐吃了什么 */
window.App = window.App || {};
App.views = App.views || {};

App.food = (function () {
  const MEALS = [
    { key: 'breakfast', label: '早餐' },
    { key: 'lunch', label: '午餐' },
    { key: 'dinner', label: '晚餐' },
    { key: 'snack', label: '加餐' }
  ];

  const MAIN_MEALS = ['breakfast', 'lunch', 'dinner'];

  function emptyDay() {
    return { breakfast: [], lunch: [], dinner: [], snack: [] };
  }

  function dayOf(date) {
    const food = App.store.read('food');
    const day = (food.days || {})[date];
    if (!day) return emptyDay();
    const out = emptyDay();
    MEALS.forEach(function (m) {
      out[m.key] = Array.isArray(day[m.key]) ? day[m.key].slice() : [];
    });
    return out;
  }

  function mealLabel(key) {
    const f = MEALS.filter(function (m) { return m.key === key; })[0];
    return f ? f.label : key;
  }

  /** 往某一餐追加一条内容 */
  function addItem(date, meal, text) {
    const value = String(text || '').trim();
    if (!value) return { ok: false, error: '内容不能为空' };
    App.store.update('food', function (d) {
      if (!d.days) d.days = {};
      if (!d.days[date]) d.days[date] = emptyDay();
      if (!Array.isArray(d.days[date][meal])) d.days[date][meal] = [];
      d.days[date][meal].push(value);
    });
    return { ok: true };
  }

  function removeItem(date, meal, index) {
    let removed = null;
    App.store.update('food', function (d) {
      const day = (d.days || {})[date];
      if (!day || !Array.isArray(day[meal])) return;
      if (index < 0 || index >= day[meal].length) return;
      removed = day[meal][index];
      day[meal].splice(index, 1);
    });
    if (removed !== null) {
      App.ui.softDelete('food', date + ':' + meal + ':' + index, { date: date, meal: meal, text: removed }, removed);
    }
    return removed !== null;
  }

  function updateItem(date, meal, index, text) {
    const value = String(text || '').trim();
    if (!value) return false;
    App.store.update('food', function (d) {
      const day = (d.days || {})[date];
      if (!day || !Array.isArray(day[meal])) return;
      if (index < 0 || index >= day[meal].length) return;
      day[meal][index] = value;
    });
    return true;
  }

  /** 当天记录了几顿（只算三餐） */
  function mealsLogged(date) {
    const day = dayOf(date);
    return MAIN_MEALS.filter(function (k) { return day[k].length > 0; }).length;
  }

  /** 最近 N 天的记录，按日期倒序 */
  function recentDays(fromDate, count) {
    const n = count || 7;
    const out = [];
    for (let i = 0; i < n; i++) {
      const date = App.clock.addDays(fromDate, -i);
      const day = dayOf(date);
      const hasAny = MEALS.some(function (m) { return day[m.key].length > 0; });
      out.push({ date: date, day: day, hasAny: hasAny });
    }
    return out;
  }

  return {
    MEALS: MEALS,
    MAIN_MEALS: MAIN_MEALS,
    mealLabel: mealLabel,
    dayOf: dayOf,
    addItem: addItem,
    removeItem: removeItem,
    updateItem: updateItem,
    mealsLogged: mealsLogged,
    recentDays: recentDays
  };
})();