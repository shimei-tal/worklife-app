/* 游戏娱乐：在玩清单 + 愿望单 + 本周时长 */
window.App = window.App || {};
App.views = App.views || {};

App.play = (function () {
  const STATUS = [
    { value: 'playing', label: '在玩' },
    { value: 'paused', label: '搁置' },
    { value: 'finished', label: '通关' }
  ];

  function statusLabel(v) {
    const f = STATUS.filter(function (x) { return x.value === v; })[0];
    return f ? f.label : v;
  }

  function playing() {
    return (App.store.read('play').playing || []).filter(function (g) { return !g.deletedAt; });
  }

  function wishlist() {
    return (App.store.read('play').wishlist || []).filter(function (g) { return !g.deletedAt; });
  }

  function newGame(data) {
    const id = App.id.next('gm');
    App.store.update('play', function (d) {
      d.playing.push({
        id: id,
        name: data.name,
        platform: data.platform || '',
        status: data.status || 'playing',
        progress: data.progress || '',
        weekHours: {},
        createdAt: App.clock.nowIsoString(),
        updatedAt: App.clock.nowIsoString(),
        deletedAt: null
      });
    });
    return id;
  }

  function updateGame(id, patch) {
    App.store.update('play', function (d) {
      (d.playing || []).forEach(function (g) {
        if (g.id !== id) return;
        Object.keys(patch).forEach(function (k) { g[k] = patch[k]; });
        g.updatedAt = App.clock.nowIsoString();
      });
    });
  }

  function deleteGame(id) {
    let removed = null;
    App.store.update('play', function (d) {
      const idx = (d.playing || []).findIndex(function (g) { return g.id === id; });
      if (idx >= 0) { removed = d.playing[idx]; d.playing.splice(idx, 1); }
    });
    if (removed) App.ui.softDelete('play', id, removed, removed.name);
    return !!removed;
  }

  /** 记录本周时长（小时，覆盖） */
  function setWeekHours(id, hours, date) {
    const wk = App.clock.weekKey(date || App.clock.todayIso());
    const num = Number(hours);
    if (!Number.isFinite(num) || num < 0) return { ok: false, error: '时长要填一个不小于 0 的数字' };
    App.store.update('play', function (d) {
      (d.playing || []).forEach(function (g) {
        if (g.id !== id) return;
        if (!g.weekHours) g.weekHours = {};
        g.weekHours[wk] = Math.round(num * 100) / 100;
        g.updatedAt = App.clock.nowIsoString();
      });
    });
    return { ok: true };
  }

  function weekHoursOf(game, date) {
    const wk = App.clock.weekKey(date || App.clock.todayIso());
    const v = (game.weekHours || {})[wk];
    return Number(v) || 0;
  }

  function totalWeekHours(date) {
    const wk = App.clock.weekKey(date || App.clock.todayIso());
    return playing().reduce(function (acc, g) {
      return acc + (Number((g.weekHours || {})[wk]) || 0);
    }, 0);
  }

  function addWish(name) {
    const value = String(name || '').trim();
    if (!value) return { ok: false, error: '填个游戏名' };
    App.store.update('play', function (d) {
      d.wishlist.push({
        id: App.id.next('gw'),
        name: value,
        createdAt: App.clock.nowIsoString(),
        deletedAt: null
      });
    });
    return { ok: true };
  }

  function deleteWish(id) {
    let removed = null;
    App.store.update('play', function (d) {
      const idx = (d.wishlist || []).findIndex(function (g) { return g.id === id; });
      if (idx >= 0) { removed = d.wishlist[idx]; d.wishlist.splice(idx, 1); }
    });
    if (removed) App.ui.softDelete('play', id, removed, removed.name);
    return !!removed;
  }

  /** 愿望单移到在玩 */
  function wishToPlaying(id) {
    const game = wishlist().filter(function (g) { return g.id === id; })[0];
    if (!game) return { ok: false, error: '愿望单里没有这一条' };
    const newId = newGame({ name: game.name, status: 'playing' });
    deleteWish(id);
    return { ok: true, id: newId };
  }

  return {
    STATUS: STATUS,
    statusLabel: statusLabel,
    playing: playing,
    wishlist: wishlist,
    newGame: newGame,
    updateGame: updateGame,
    deleteGame: deleteGame,
    setWeekHours: setWeekHours,
    weekHoursOf: weekHoursOf,
    totalWeekHours: totalWeekHours,
    addWish: addWish,
    deleteWish: deleteWish,
    wishToPlaying: wishToPlaying
  };
})();