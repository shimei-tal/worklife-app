/* 饮食计划界面：今天三餐 + 最近七天 */
window.App = window.App || {};
App.views = App.views || {};

App.views.food = (function () {
  const ui = function () { return App.ui; };

  function mealCard(date, mealKey, label, refresh) {
    const uiR = ui();
    const items = App.food.dayOf(date)[mealKey];
    const card = uiR.el('div.card', { style: { padding: '14px' } });

    const head = uiR.el('div.row', [
      uiR.el('div.section-title', { text: label }),
      uiR.el('span.spacer')
    ]);
    const addBtn = uiR.el('button.icon-btn', { type: 'button', title: '加一条' });
    addBtn.appendChild(uiR.icon('plus'));
    addBtn.firstChild.style.width = '14px';
    addBtn.firstChild.style.height = '14px';
    head.appendChild(addBtn);
    card.appendChild(head);

    const list = uiR.el('div', { style: { marginTop: '6px' } });
    card.appendChild(list);
    const inputRow = uiR.el('div', { style: { marginTop: '6px' } });

    function renderItems() {
      uiR.clear(list);
      const current = App.food.dayOf(date)[mealKey];
      if (!current.length) {
        list.appendChild(uiR.el('div.tiny.muted', { text: '还没记' }));
        return;
      }
      current.forEach(function (text, idx) {
        const row = uiR.el('div.list-item', { style: { padding: '6px 0' } });
        row.appendChild(uiR.el('span.small', { text: text, style: { flex: '1', wordBreak: 'break-word' } }));
        const del = uiR.el('button.icon-btn', { type: 'button', title: '删除这条' });
        del.appendChild(uiR.icon('close'));
        del.firstChild.style.width = '12px';
        del.firstChild.style.height = '12px';
        del.addEventListener('click', function () {
          App.food.removeItem(date, mealKey, idx);
          renderItems();
        });
        row.appendChild(del);
        list.appendChild(row);
      });
    }

    function showInput() {
      uiR.clear(inputRow);
      const input = uiR.el('input.input', {
        type: 'text',
        placeholder: '吃了什么，回车保存',
        style: { fontSize: '13px' }
      });
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          e.preventDefault();
          const r = App.food.addItem(date, mealKey, input.value);
          if (!r.ok) return;
          uiR.toast('已记下');
          input.value = '';
          renderItems();
          App.app.refreshChrome();
          if (refresh) refresh();
        } else if (e.key === 'Escape') {
          uiR.clear(inputRow);
        }
      });
      input.addEventListener('blur', function () {
        setTimeout(function () {
          if (input.value.trim()) {
            App.food.addItem(date, mealKey, input.value);
            renderItems();
            if (refresh) refresh();
          }
          uiR.clear(inputRow);
        }, 120);
      });
      inputRow.appendChild(input);
      setTimeout(function () { input.focus(); }, 10);
    }

    addBtn.addEventListener('click', showInput);
    renderItems();
    card.appendChild(inputRow);
    return card;
  }

  function render(container) {
    const uiR = ui();
    const refresh = function () { render(container); };
    uiR.clear(container);

    const today = App.clock.todayIso();
    const logged = App.food.mealsLogged(today);

    const head = uiR.el('div.section-head', [
      uiR.el('div.section-title', { text: '饮食计划' }),
      uiR.el('div.section-sub', { text: App.clock.formatCn(today, true) + ' · 已记 ' + logged + ' / 3 顿' })
    ]);
    container.appendChild(head);

    const grid = uiR.el('div.grid-3', { style: { marginBottom: '12px' } });
    ['breakfast', 'lunch', 'dinner'].forEach(function (key) {
      grid.appendChild(mealCard(today, key, App.food.mealLabel(key), refresh));
    });
    container.appendChild(grid);

    const snackWrap = uiR.el('div', { style: { marginBottom: '18px' } });
    snackWrap.appendChild(mealCard(today, 'snack', '加餐', refresh));
    container.appendChild(snackWrap);

    // 最近七天
    const card = uiR.el('div.card');
    card.appendChild(uiR.el('div.section-title', { text: '最近七天', style: { marginBottom: '8px' } }));
    const days = App.food.recentDays(today, 7);
    days.forEach(function (d) {
      const row = uiR.el('div.list-item', { style: { alignItems: 'flex-start' } });
      row.appendChild(uiR.el('span.small', {
        text: d.date === today ? '今天' : d.date.slice(5),
        style: { width: '46px', flex: 'none', color: d.date === today ? 'var(--accent)' : 'var(--ink-2)' }
      }));
      const main = uiR.el('div', { style: { flex: '1', minWidth: '0' } });
      if (!d.hasAny) {
        main.appendChild(uiR.el('span.tiny.muted', { text: '没有记录' }));
      } else {
        App.food.MEALS.forEach(function (m) {
          const items = d.day[m.key];
          if (!items.length) return;
          main.appendChild(uiR.el('div.tiny', {
            text: m.label + '：' + items.join('、'),
            style: { color: 'var(--ink-2)', wordBreak: 'break-word' }
          }));
        });
      }
      row.appendChild(main);
      card.appendChild(row);
    });
    container.appendChild(card);
  }

  return {
    title: '饮食计划',
    render: render,
    onNew: function () {
      const input = document.createElement('input');
      App.app.refresh();
      App.ui.toast('点早餐、午餐、晚餐卡片上的加号就能记');
    }
  };
})();