/* 占位视图：各阶段实现时逐步替换 */
window.App = window.App || {};
App.views = App.views || {};

['home', 'plan', 'media', 'dev', 'consult', 'fitness', 'food', 'play', 'settings'].forEach(function (key) {
  if (!App.views[key]) {
    App.views[key] = {
      title: App.schema.MODULE_LABEL[key] || key,
      render: function (container) {
        App.ui.clear(container);
        container.appendChild(App.ui.el('div.card', [
          App.ui.el('div.section-title', { text: App.schema.MODULE_LABEL[key] || key }),
          App.ui.el('div.small.muted', { text: '这块正在开发中。' })
        ]));
      }
    };
  }
});