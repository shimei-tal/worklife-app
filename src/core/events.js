/* 极简发布订阅 */
window.App = window.App || {};

App.events = (function () {
  const map = new Map();

  function on(name, fn) {
    if (!map.has(name)) map.set(name, new Set());
    map.get(name).add(fn);
    return function off() { map.get(name) && map.get(name).delete(fn); };
  }

  function off(name, fn) {
    if (map.has(name) && fn) map.get(name).delete(fn);
  }

  function emit(name, payload) {
    const set = map.get(name);
    if (!set) return;
    Array.from(set).forEach(function (fn) {
      try { fn(payload); } catch (err) { console.error('[events]', name, err); }
    });
  }

  function clear() { map.clear(); }

  return { on: on, off: off, emit: emit, clear: clear };
})();