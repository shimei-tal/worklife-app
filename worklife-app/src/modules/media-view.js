/* 自媒体 5：模块外壳，三视图切换 */
window.App = window.App || {};
App.views = App.views || {};

App.views.media = (function () {
  const ui = function () { return App.ui; };

  const VIEWS = [
    { key: 'board', label: '内容管道' },
    { key: 'data', label: '数据面板' },
    { key: 'calendar', label: '发布日历' }
  ];

  let currentView = 'board';

  function openNewDialog(refresh) {
    const uiR = ui();
    const titleInput = uiR.el('input.input', { type: 'text', placeholder: '这条内容叫什么' });
    const platformInput = uiR.el('input.input', { type: 'text', placeholder: '小红书 / 抖音 / 公众号…' });
    const formSelect = uiR.select(App.media.FORMS, 'article');
    const columnSelect = uiR.select(App.media.COLUMNS.map(function (c) {
      return { value: c.key, label: c.label };
    }), 'idea');
    const dateInput = uiR.el('input.input', { type: 'date' });
    const noteInput = uiR.el('textarea.textarea', { rows: 2, placeholder: '备注或脚本要点（可选）' });

    const body = uiR.el('div', [
      uiR.field('标题', titleInput),
      uiR.el('div.grid-2', [uiR.field('平台', platformInput), uiR.field('形式', formSelect)]),
      uiR.el('div.grid-2', [uiR.field('放在哪一列', columnSelect), uiR.field('计划发布日', dateInput)]),
      uiR.field('备注', noteInput)
    ]);

    uiR.modal({
      title: '新建内容',
      body: body,
      confirmText: '添加',
      onConfirm: function () {
        const title = titleInput.value.trim();
        if (!title) { uiR.toast('请填标题'); titleInput.focus(); return false; }
        if (columnSelect.value === 'published') {
          uiR.toast('已发布的内容请从看板拖过去补链接，或先放待发布');
          return false;
        }
        App.media.newCard({
          title: title,
          platform: platformInput.value.trim(),
          form: formSelect.value,
          column: columnSelect.value,
          plannedDate: dateInput.value || null,
          note: noteInput.value.trim()
        });
        uiR.toast('已添加');
        if (refresh) refresh();
      }
    });
  }

  function render(container) {
    const uiR = ui();
    const refresh = function () { render(container); };
    uiR.clear(container);

    const week = App.domain.weekRange(App.clock.todayIso());
    const media = App.store.read('media');
    const cards = (media.cards || []).filter(function (c) { return !c.deletedAt; });
    const publishedThisWeek = cards.filter(function (c) {
      return c.column === 'published' && c.publishedAt &&
        String(c.publishedAt).slice(0, 10) >= week.start && String(c.publishedAt).slice(0, 10) < week.end;
    }).length;
    const readyCount = cards.filter(function (c) { return c.column === 'ready'; }).length;

    // 顶部
    const head = uiR.el('div.section-head', [
      uiR.el('div.section-title', { text: '自媒体' }),
      uiR.el('div.section-sub', { text: '本周发布 ' + publishedThisWeek + ' 条 · 待发 ' + readyCount + ' 条' }),
      uiR.el('div.section-actions')
    ]);
    const actions = head.querySelector('.section-actions');

    VIEWS.forEach(function (v) {
      actions.appendChild(uiR.el('button.btn.btn-sm' + (v.key === currentView ? '.btn-primary' : ''), {
        type: 'button',
        text: v.label,
        onclick: function () { currentView = v.key; refresh(); }
      }));
    });
    if (currentView === 'board') {
      actions.appendChild(uiR.el('button.btn.btn-sm', {
        type: 'button', text: '新建内容', onclick: function () { openNewDialog(refresh); }
      }));
    }
    container.appendChild(head);

    if (currentView === 'board') {
      if (!cards.length) {
        container.appendChild(uiR.empty({
          icon: 'media',
          title: '选题池还是空的',
          hint: '先记下一个想法，它会进「选题池」，之后一路拖到「已发布」。',
          actionText: '新建第一条内容',
          onAction: function () { openNewDialog(refresh); }
        }));
        return;
      }
      App.mediaBoard.render(container, refresh);
    } else if (currentView === 'data') {
      App.mediaData.render(container, refresh);
    } else {
      App.mediaCalendar.render(container, refresh);
    }
  }

  return {
    title: '自媒体',
    render: render,
    onNew: function () { openNewDialog(function () { App.app.refresh(); }); },
    setView: function (v) { currentView = v; }
  };
})();