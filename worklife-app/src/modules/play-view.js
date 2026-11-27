/* 游戏娱乐界面：在玩清单 + 愿望单 + 本周累计时长 */
window.App = window.App || {};
App.views = App.views || {};

App.views.play = (function () {
  const ui = function () { return App.ui; };

  function openGameDialog(existing, onDone) {
    const uiR = ui();
    const nameInput = uiR.el('input.input', { type: 'text', value: existing ? existing.name : '', placeholder: '游戏名' });
    const platformInput = uiR.el('input.input', { type: 'text', value: existing ? existing.platform : '', placeholder: '平台（PC / Switch / 手机…）' });
    const statusSelect = uiR.select(App.play.STATUS, existing ? existing.status : 'playing');
    const progressInput = uiR.el('input.input', { type: 'text', value: existing ? existing.progress : '', placeholder: '进度一句话' });

    const body = uiR.el('div', [
      uiR.field('游戏名', nameInput),
      uiR.el('div.grid-2', [uiR.field('平台', platformInput), uiR.field('状态', statusSelect)]),
      uiR.field('进度', progressInput)
    ]);

    uiR.modal({
      title: existing ? '编辑游戏' : '新增在玩',
      body: body,
      confirmText: '保存',
      onConfirm: function () {
        const name = nameInput.value.trim();
        if (!name) { uiR.toast('填个游戏名'); nameInput.focus(); return false; }
        const payload = {
          name: name,
          platform: platformInput.value.trim(),
          status: statusSelect.value,
          progress: progressInput.value.trim()
        };
        if (existing) App.play.updateGame(existing.id, payload);
        else App.play.newGame(payload);
        uiR.toast('已保存');
        if (onDone) onDone();
      }
    });
  }

  function gameRow(game, refresh) {
    const uiR = ui();
    const hours = App.play.weekHoursOf(game);
    const row = uiR.el('div.list-item', { style: { alignItems: 'flex-start' } });

    const main = uiR.el('div', { style: { flex: '1', minWidth: '0' } });
    const titleRow = uiR.el('div.row-wrap', [
      uiR.el('span', { text: game.name, style: { fontWeight: '600' } }),
      uiR.el('span.chip', { text: App.play.statusLabel(game.status) })
    ]);
    if (game.platform) titleRow.appendChild(uiR.el('span.chip', { text: game.platform }));
    main.appendChild(titleRow);
    if (game.progress) main.appendChild(uiR.el('div.tiny.muted', { text: game.progress }));

    const hoursRow = uiR.el('div.row', { style: { marginTop: '5px' } });
    hoursRow.appendChild(uiR.el('span.tiny.muted', { text: '本周 ' }));
    const hoursInput = uiR.el('input.input', {
      type: 'number', min: '0', step: '0.5', value: hours ? String(hours) : '',
      placeholder: '0',
      style: { width: '66px', padding: '2px 6px', fontSize: '12px' }
    });
    hoursInput.addEventListener('change', function () {
      const r = App.play.setWeekHours(game.id, hoursInput.value || 0);
      if (!r.ok) { uiR.toast(r.error); return; }
      uiR.toast('已保存');
      refresh();
    });
    hoursRow.appendChild(hoursInput);
    hoursRow.appendChild(uiR.el('span.tiny.muted', { text: ' 小时' }));
    main.appendChild(hoursRow);

    row.appendChild(main);

    const edit = uiR.el('button.icon-btn', { type: 'button', title: '编辑' });
    edit.appendChild(uiR.icon('edit'));
    edit.firstChild.style.width = '13px';
    edit.firstChild.style.height = '13px';
    edit.addEventListener('click', function () { openGameDialog(game, refresh); });
    row.appendChild(edit);

    const del = uiR.el('button.icon-btn', { type: 'button', title: '删除' });
    del.appendChild(uiR.icon('trash'));
    del.firstChild.style.width = '13px';
    del.firstChild.style.height = '13px';
    del.addEventListener('click', function () {
      uiR.confirm({ title: '删除「' + game.name + '」？', text: '会进回收站。', danger: true }).then(function (ok) {
        if (!ok) return;
        App.play.deleteGame(game.id);
        uiR.toast('已删除');
        refresh();
      });
    });
    row.appendChild(del);

    return row;
  }

  function render(container) {
    const uiR = ui();
    const refresh = function () { render(container); };
    uiR.clear(container);

    const total = App.play.totalWeekHours();
    const playingList = App.play.playing();
    const wishList = App.play.wishlist();

    const head = uiR.el('div.section-head', [
      uiR.el('div.section-title', { text: '游戏娱乐' }),
      uiR.el('div.section-sub', { text: '本周累计 ' + total + ' 小时 · 在玩 ' + playingList.length + ' 个' }),
      uiR.el('div.section-actions')
    ]);
    head.querySelector('.section-actions').appendChild(uiR.el('button.btn.btn-sm.btn-primary', {
      type: 'button', text: '新增在玩',
      onclick: function () { openGameDialog(null, refresh); }
    }));
    container.appendChild(head);

    // 在玩清单
    const playCard = uiR.el('div.card', { style: { marginBottom: '16px' } });
    playCard.appendChild(uiR.el('div.section-title', { text: '在玩清单', style: { marginBottom: '6px' } }));
    if (!playingList.length) {
      playCard.appendChild(uiR.empty({
        icon: 'play',
        title: '还没有在玩的游戏',
        hint: '把最近在玩的记下来，顺便看看本周花了多少时间。',
        actionText: '新增一个',
        onAction: function () { openGameDialog(null, refresh); }
      }));
    } else {
      playingList.forEach(function (g) { playCard.appendChild(gameRow(g, refresh)); });
    }
    container.appendChild(playCard);

    // 愿望单
    const wishCard = uiR.el('div.card');
    const wishHead = uiR.el('div.section-head', [
      uiR.el('div.section-title', { text: '愿望单' }),
      uiR.el('div.section-sub', { text: wishList.length + ' 个' }),
      uiR.el('div.section-actions')
    ]);
    const wishInput = uiR.el('input.input', {
      type: 'text', placeholder: '想玩的游戏，回车加入',
      style: { width: '200px', padding: '3px 8px', fontSize: '12.5px' }
    });
    wishInput.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      const r = App.play.addWish(wishInput.value);
      if (!r.ok) { uiR.toast(r.error); return; }
      wishInput.value = '';
      uiR.toast('已加入愿望单');
      refresh();
    });
    wishHead.querySelector('.section-actions').appendChild(wishInput);
    wishCard.appendChild(wishHead);

    if (!wishList.length) {
      wishCard.appendChild(uiR.el('div.tiny.muted', { text: '想玩的先排在这儿，决定了再移到在玩。' }));
    } else {
      wishList.forEach(function (g) {
        const row = uiR.el('div.list-item', [
          uiR.el('span.small', { text: g.name, style: { flex: '1' } }),
          uiR.el('button.btn.btn-sm', {
            type: 'button', text: '移到在玩',
            onclick: function () {
              const r = App.play.wishToPlaying(g.id);
              if (!r.ok) { uiR.toast(r.error); return; }
              uiR.toast('已移到在玩');
              refresh();
            }
          })
        ]);
        const del = uiR.el('button.icon-btn', { type: 'button', title: '删除' });
        del.appendChild(uiR.icon('trash'));
        del.firstChild.style.width = '13px';
        del.firstChild.style.height = '13px';
        del.addEventListener('click', function () {
          App.play.deleteWish(g.id);
          refresh();
        });
        row.appendChild(del);
        wishCard.appendChild(row);
      });
    }
    container.appendChild(wishCard);
  }

  return {
    title: '游戏娱乐',
    render: render,
    onNew: function () { openGameDialog(null, function () { App.app.refresh(); }); }
  };
})();