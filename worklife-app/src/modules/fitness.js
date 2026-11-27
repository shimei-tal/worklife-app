/* 健身计划：羽毛球与跑步，每周两次 */
window.App = window.App || {};
App.views = App.views || {};

App.fitness = (function () {
  const SPORTS = [
    { value: 'badminton', label: '羽毛球' },
    { value: 'run', label: '跑步' }
  ];

  const INTENSITY = [
    { value: 'easy', label: '轻松' },
    { value: 'normal', label: '正常' },
    { value: 'hard', label: '很累' }
  ];

  function sportLabel(v) {
    const f = SPORTS.filter(function (x) { return x.value === v; })[0];
    return f ? f.label : v;
  }

  function intensityLabel(v) {
    const f = INTENSITY.filter(function (x) { return x.value === v; })[0];
    return f ? f.label : v;
  }

  function currentWeekKey(date) {
    return App.clock.weekKey(date || App.clock.todayIso());
  }

  /** 取某周的训练位（默认两个），不存在则给空结构 */
  function slotsOf(weekKey) {
    const fitness = App.store.read('fitness');
    const slots = (fitness.slots || {})[weekKey];
    if (slots && slots.length) return slots;
    return [
      { index: 1, sport: null, date: null, doneRecordId: null },
      { index: 2, sport: null, date: null, doneRecordId: null }
    ];
  }

  function saveSlots(weekKey, slots) {
    App.store.update('fitness', function (d) {
      if (!d.slots) d.slots = {};
      d.slots[weekKey] = slots;
    });
  }

  /** 设置某个训练位的项目与日期 */
  function setSlot(weekKey, index, patch) {
    const slots = slotsOf(weekKey).map(function (s) {
      return Object.assign({}, s);
    });
    const target = slots.filter(function (s) { return s.index === index; })[0];
    if (!target) return { ok: false, error: '训练位不存在' };
    if ('sport' in patch) target.sport = patch.sport;
    if ('date' in patch) target.date = patch.date;
    if ('doneRecordId' in patch) target.doneRecordId = patch.doneRecordId;
    saveSlots(weekKey, slots);
    return { ok: true };
  }

  function records() {
    return (App.store.read('fitness').records || []).filter(function (r) { return !r.deletedAt; });
  }

  function newRecord(data) {
    const id = App.id.next('ft');
    App.store.update('fitness', function (d) {
      d.records.push({
        id: id,
        date: data.date,
        sport: data.sport || 'badminton',
        minutes: data.minutes === '' || data.minutes === undefined ? null : Number(data.minutes),
        intensity: data.intensity || 'normal',
        feel: data.feel || '',
        detail: data.detail || '',
        createdAt: App.clock.nowIsoString(),
        updatedAt: App.clock.nowIsoString(),
        deletedAt: null
      });
    });
    return id;
  }

  function updateRecord(id, patch) {
    App.store.update('fitness', function (d) {
      (d.records || []).forEach(function (r) {
        if (r.id !== id) return;
        Object.keys(patch).forEach(function (k) { r[k] = patch[k]; });
        r.updatedAt = App.clock.nowIsoString();
      });
    });
  }

  /** 删除打卡：同时把训练位恢复成未完成 */
  function deleteRecord(id) {
    let removed = null;
    App.store.update('fitness', function (d) {
      const idx = (d.records || []).findIndex(function (r) { return r.id === id; });
      if (idx >= 0) { removed = d.records[idx]; d.records.splice(idx, 1); }
      Object.keys(d.slots || {}).forEach(function (wk) {
        (d.slots[wk] || []).forEach(function (s) {
          if (s.doneRecordId === id) s.doneRecordId = null;
        });
      });
    });
    if (removed) App.ui.softDelete('fitness', id, removed, removed.date + ' ' + sportLabel(removed.sport));
    return !!removed;
  }

  function recordsOfWeek(weekKey) {
    const start = App.clock.weekKeyToStartIso(weekKey);
    if (!start) return [];
    const end = App.clock.addDays(start, 7);
    return records().filter(function (r) { return r.date >= start && r.date < end; });
  }

  /** 最近 8 周的格子：每周 2 格，返回 [{ weekKey, start, cells: [{index, filled, record}] }] */
  function lastWeeks(date, count) {
    const n = count || 8;
    const out = [];
    const baseStart = App.clock.weekStartIso(date || App.clock.todayIso(), App.domain.prefsWeekStart());
    for (let i = n - 1; i >= 0; i--) {
      const start = App.clock.addDays(baseStart, -7 * i);
      const weekKey = App.clock.weekKey(start);
      const wsRecs = recordsOfWeek(weekKey);
      const cells = [1, 2].map(function (idx) {
        const rec = wsRecs[idx - 1];
        return { index: idx, filled: !!rec, record: rec || null };
      });
      out.push({ weekKey: weekKey, start: start, cells: cells });
    }
    return out;
  }

  function trainedInWeek(date) {
    return recordsOfWeek(currentWeekKey(date)).length;
  }

  return {
    SPORTS: SPORTS,
    INTENSITY: INTENSITY,
    sportLabel: sportLabel,
    intensityLabel: intensityLabel,
    currentWeekKey: currentWeekKey,
    slotsOf: slotsOf,
    setSlot: setSlot,
    records: records,
    newRecord: newRecord,
    updateRecord: updateRecord,
    deleteRecord: deleteRecord,
    recordsOfWeek: recordsOfWeek,
    lastWeeks: lastWeeks,
    trainedInWeek: trainedInWeek
  };
})();