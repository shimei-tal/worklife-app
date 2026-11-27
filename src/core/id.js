/* id 生成：模块前缀 + 时间戳 + 随机后缀，避免撞库 */
window.App = window.App || {};

App.id = (function () {
  let counter = 0;

  function next(prefix) {
    counter = (counter + 1) % 100000;
    const t = Date.now().toString(36);
    const c = counter.toString(36);
    const r = Math.random().toString(36).slice(2, 6);
    return (prefix || 'id') + '_' + t + c + r;
  }

  return { next: next };
})();