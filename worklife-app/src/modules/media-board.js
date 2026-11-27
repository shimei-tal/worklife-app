/* 自媒体 2：内容管道看板（含备用「移到某列」下拉） */
App.mediaBoard = (function () {
  const ui = function () { return App.ui; };

  function cardNode(card, refresh) {
    const uiR = ui();
    const node = uiR.el('div.card', {
      draggable: true,
      style: {
        padding: '11px 12px',
        marginBottom: '9px',
        cursor: 'grab',
        borderLeft: card.todayFlag === App.clock.todayIso() ? '3px solid var(--accent)' : '1px solid var(--line)'
      }
    });
    node.dataset.cardId = card.id;

    node.appendChild(uiR.el('div', { text: card.title, style: { fontWeight: '600', wordBreak: 'break-word' } }));

    const meta = uiR.el('div.row-wrap', { style: { marginTop: '5px' } });
    if (card.platform) meta.appendChild(uiR.el('span.chip', { text: card.platform }));
    meta.appendChild(uiR.el('span.chip', { text: App.media.formLabel(card.form) }));
    if (card.plannedDate) meta.appendChild(uiR.el('span.tiny.muted', { text: '计划 ' + card.plannedDate.slice(5) }));
    if (card.todayFlag === App.clock.todayIso()) meta.appendChild(uiR.el('span.chip.chip-accent', { text: '今天做' }));
    node.appendChild(meta);

    if (card.column === 'published' && card.link) {
      node.appendChild(uiR.el('a', {
        href: card.link, target: '_blank', rel: 'noopener',
        text: '打开链接', style: { fontSize: '12px', color: 'var(--accent)' }
      }));
    }

    const actions = uiR.el('div.row', { style: { marginTop: '7px' } });

    // 备用换列下拉
    const moveSelect = uiR.select(
      App.media.COLUMNS.map(function (c) { return { value: c.key, label: c.label }; }),
      card.column,
      function (val) {
        if (val === card.column) return;
        App.media.moveCard(card.id, val, refresh);
      },
      { style: { width: 'auto', padding: '2px 6px', fontSize: '12px' } }
    );
    moveSelect.title = '移到某列';
    actions.appendChild(moveSelect);
    actions.appendChild(uiR.el('span.spacer'));

    const todayBtn = uiR.el('button.btn.btn-sm.btn-ghost', {
      type: 'button',
      text: card.todayFlag === App.clock.todayIso() ? '取消今天做' : '今天做',
      onclick: function () {
        const on = card.todayFlag === App.clock.todayIso();
        App.domain.setTodayFlag('media', card.id, on ? null : App.clock.todayIso());
        uiR.toast(on ? '已取消今天做' : '已加入今日计划');
        refresh();
      }
    });
    actions.appendChild(todayBtn);

    const del = uiR.el('button.icon-btn', {
      type: 'button', title: '删除',
      onclick: function () {
        uiR.confirm({ title: '删除这条内容？', text: '删掉的内容会进回收站。', danger: true }).then(function (ok) {
          if (!ok) return;
          App.media.deleteCard(card.id);
          uiR.toast('已删除');
          refresh();
        });
      }
    });
    del.appendChild(uiR.icon('trash'));
    del.firstChild.style.width = '13px';
    del.firstChild.style.height = '13px';
    actions.appendChild(del);

    node.appendChild(actions);

    node.addEventListener('dragstart', function (e) {
      e.dataTransfer.setData('text/plain', card.id);
      e.dataTransfer.effectAllowed = 'move';
      node.style.opacity = '.45';
    });
    node.addEventListener('dragend', function () { node.style.opacity = '1'; });

    return node;
  }

  function render(container, refresh) {
    const uiR = ui();
    const media = App.store.read('media');
    const cards = (media.cards || []).filter(function (c) { return !c.deletedAt; });

    const board = uiR.el('div', {
      style: {
        display: 'grid',
        gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
        gap: '12px',
        alignItems: 'start'
      }
    });

    App.media.COLUMNS.forEach(function (col) {
      const colCards = cards.filter(function (c) { return c.column === col.key; });
      const colNode = uiR.el('div', {
        style: {
          background: 'var(--surface-2)',
          border: '1px solid var(--line)',
          borderRadius: 'var(--radius)',
          padding: '10px'
        }
      });

      const head = uiR.el('div.row', { style: { marginBottom: '9px' } }, [
        uiR.el('div.section-title', { text: col.label }),
        uiR.el('span.chip', { text: String(colCards.length) })
      ]);
      colNode.appendChild(head);

      if (!colCards.length) {
        colNode.appendChild(uiR.el('div.tiny.muted', {
          text: col.key === 'idea' ? '新想法先放这里' : '暂无内容',
          style: { padding: '10px 2px', textAlign: 'center' }
        }));
      }
      colCards.forEach(function (card) {
        colNode.appendChild(cardNode(card, refresh));
      });

      colNode.addEventListener('dragover', function (e) {
        e.preventDefault();
        colNode.style.borderColor = 'var(--accent)';
      });
      colNode.addEventListener('dragleave', function () {
        colNode.style.borderColor = 'var(--line)';
      });
      colNode.addEventListener('drop', function (e) {
        e.preventDefault();
        colNode.style.borderColor = 'var(--line)';
        const id = e.dataTransfer.getData('text/plain');
        if (!id) return;
        App.media.moveCard(id, col.key, refresh);
      });

      board.appendChild(colNode);
    });

    container.appendChild(board);
  }

  return { render: render };
})();