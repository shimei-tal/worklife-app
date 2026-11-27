/* 首页总览：今日一句话、今日计划摘要、快速备忘、六张模块摘要卡 */
window.App = window.App || {};
App.views = App.views || {};

App.memo = (function () {
  const ui = function () { return App.ui; };

  function listAll() {
    return (App.store.read('memo').items || []).filter(function (m) { return !m.deletedAt; });
  }

  function add(content) {
    const text = String(content || '').trim();
    if (!text) return null;
    const id = App.id.next('memo');
    App.store.update('memo', function (d) {
      d.items.push({
        id: id,
        content: text,
        createdAt: App.clock.nowIsoString(),
        updatedAt: App.clock.nowIsoString(),
        deletedAt: null,
        convertedTo: null,
        archivedAt: null
      });
    });
    return id;
  }

  function remove(id) {
    let removed = null;
    App.store.update('memo', function (d) {
      const idx = (d.items || []).findIndex(function (m) { return m.id === id; });
      if (idx >= 0) { removed = d.items[idx]; d.items.splice(idx, 1); }
    });
    if (removed) App.ui.softDelete('memo', id, removed, removed.content);
    return !!removed;
  }

  const TARGET_OPTIONS = [
    { value: 'plan', label: '今日计划' },
    { value: 'media', label: '自媒体 · 选题池' },
    { value: 'dev', label: '开发工作 · 需求' },
    { value: 'consult', label: '咨询工作 · 客户' },
    { value: 'play', label: '游戏娱乐 · 愿望单' },
    { value: 'food', label: '饮食计划 · 今天的加餐' }
  ];

  function openConvertDialog(memoId, onDone) {
    const target = ui().select(TARGET_OPTIONS, 'plan');
    const body = ui().el('div', [
      ui().el('div.small.muted', { text: '把这条备忘变成其它模块里的一条记录。' }),
      ui().el('div', { style: { height: '10px' } }),
      ui().field('转到', target)
    ]);
    ui().modal({
      title: '转成任务',
      body: body,
      confirmText: '转换',
      onConfirm: function () {
        const r = App.domain.convertMemo(memoId, target.value);
        if (!r.ok) { ui().toast(r.error || '转换失败'); return false; }
        ui().toast('已转换');
        if (onDone) onDone();
      }
    });
  }

  /** 顶栏「快速备忘」入口用的小弹层 */
  function openQuick() {
    const input = ui().el('input.input', { type: 'text', placeholder: '随手记一句，回车保存' });
    const list = ui().el('div.list', { style: { marginTop: '12px', maxHeight: '260px', overflowY: 'auto' } });

    function renderList() {
      ui().clear(list);
      const items = listAll().slice().reverse().slice(0, 12);
      if (!items.length) {
        list.appendChild(ui().el('div.tiny.muted', { text: '还没有备忘。' }));
        return;
      }
      items.forEach(function (m) {
        const row = ui().el('div.list-item', [
          ui().el('span', { text: m.content, style: { flex: '1', wordBreak: 'break-word' } })
        ]);
        if (m.convertedTo) {
          row.appendChild(ui().el('span.chip', { text: '已转' }));
        } else {
          row.appendChild(ui().el('button.btn.btn-sm', {
            type: 'button',
            text: '转任务',
            onclick: function () { openConvertDialog(m.id, renderList); }
          }));
          const del = ui().el('button.icon-btn', {
            type: 'button', title: '删除',
            onclick: function () { remove(m.id); renderList(); }
          });
          del.appendChild(ui().icon('trash'));
          del.firstChild.style.width = '13px';
          del.firstChild.style.height = '13px';
          row.appendChild(del);
        }
        list.appendChild(row);
      });
    }

    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (add(input.value)) {
          input.value = '';
          ui().toast('已记下');
          renderList();
          App.app.refreshChrome();
        }
      }
    });

    renderList();
    ui().modal({
      title: '快速备忘',
      body: ui().el('div', [input, list]),
      hideFoot: true
    });
    setTimeout(function () { input.focus(); }, 30);
  }

  return {
    listAll: listAll,
    add: add,
    remove: remove,
    openConvertDialog: openConvertDialog,
    openQuick: openQuick
  };
})();

App.views.home = (function () {
  const ui = function () { return App.ui; };

  function renderOneLine(container, date, refresh) {
    const home = App.store.read('home');
    const current = ((home.daily || {})[date] || {}).oneLine || '';

    const card = ui().el('div.card', { style: { marginBottom: '16px' } });
    card.appendChild(ui().el('div.tiny.muted', { text: '今日一句话', style: { marginBottom: '6px' } }));
    const holder = ui().el('div', {
      style: { fontSize: '17px', fontWeight: '600', lineHeight: '1.5' }
    });
    ui().inlineField(holder, {
      value: current,
      placeholder: '今天的主线是什么？点这里写一句',
      onSave: function (val) {
        App.store.update('home', function (d) {
          if (!d.daily) d.daily = {};
          if (!d.daily[date]) d.daily[date] = {};
          d.daily[date].oneLine = val;
        });
      }
    });
    card.appendChild(holder);
    container.appendChild(card);
  }

  function renderPlanSummary(container, date, refresh) {
    const entries = App.domain.getTodayPlan(date);
    const pending = entries.filter(function (e) { return !e.done; });
    const done = entries.length - pending.length;

    const card = ui().el('div.card');
    const head = ui().el('div.section-head', [
      ui().el('div.section-title', { text: '今日计划' }),
      ui().el('div.section-sub', { text: pending.length ? '还有 ' + pending.length + ' 条' : '全部做完了' }),
      ui().el('div.section-actions')
    ]);
    head.querySelector('.section-actions').appendChild(ui().el('button.btn.btn-sm.btn-ghost', {
      type: 'button', text: '查看全部', onclick: function () { App.app.navigate('plan'); }
    }));
    card.appendChild(head);

    if (!entries.length) {
      card.appendChild(ui().el('div.small.muted', { text: '今天还没有安排。在下面随手记一句，或去「今日计划」新建。' }));
    } else {
      const show = pending.slice(0, 5);
      if (!show.length) {
        card.appendChild(ui().el('div.small.muted', { text: '今天的 ' + done + ' 条都完成了。' }));
      }
      show.forEach(function (entry) {
        const cb = ui().checkbox(entry.done, function () {
          App.domain.togglePlanDone(entry, date);
          refresh();
        });
        const row = ui().el('div.list-item', [cb]);
        const main = ui().el('div', { style: { flex: '1', minWidth: '0' } });
        main.appendChild(ui().el('div', { text: entry.title, style: { textDecoration: entry.done ? 'line-through' : 'none' } }));
        const meta = ui().el('div.row-wrap');
        if (entry.time) meta.appendChild(ui().el('span.tiny.muted', { text: entry.time }));
        if (entry.source !== 'plan') {
          meta.appendChild(ui().el('span.chip.chip-dot', { text: App.domain.SOURCE_LABEL[entry.source] || entry.source }));
        }
        if (meta.childNodes.length) main.appendChild(meta);
        row.appendChild(main);
        card.appendChild(row);
      });
      if (pending.length > 5) {
        card.appendChild(ui().el('div.tiny.muted', {
          text: '还有 ' + (pending.length - 5) + ' 条未显示',
          style: { marginTop: '8px', cursor: 'pointer' },
          onclick: function () { App.app.navigate('plan'); }
        }));
      }
    }
    container.appendChild(card);
  }

  function renderMemo(container, refresh) {
    const card = ui().el('div.card');
    const head = ui().el('div.section-head', [
      ui().el('div.section-title', { text: '快速备忘' })
    ]);
    card.appendChild(head);

    const input = ui().el('input.input', { type: 'text', placeholder: '随手记一句，回车保存' });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (App.memo.add(input.value)) {
          input.value = '';
          ui().toast('已记下');
          refresh();
        }
      }
    });
    card.appendChild(input);

    const items = App.memo.listAll().slice().reverse().slice(0, 8);
    if (items.length) {
      const list = ui().el('div.list', { style: { marginTop: '10px' } });
      items.forEach(function (m) {
        const row = ui().el('div.list-item', [
          ui().el('span', {
            text: m.content,
            style: { flex: '1', wordBreak: 'break-word', color: m.convertedTo ? 'var(--ink-3)' : 'var(--ink)' }
          })
        ]);
        if (m.convertedTo) {
          row.appendChild(ui().el('span.chip', { text: '已转到' + (App.schema.MODULE_LABEL[m.convertedTo.type] || m.convertedTo.type) }));
        } else {
          row.appendChild(ui().el('button.btn.btn-sm', {
            type: 'button', text: '转任务',
            onclick: function () { App.memo.openConvertDialog(m.id, refresh); }
          }));
          const del = ui().el('button.icon-btn', {
            type: 'button', title: '删除',
            onclick: function () { App.memo.remove(m.id); refresh(); }
          });
          del.appendChild(ui().icon('trash'));
          del.firstChild.style.width = '13px';
          del.firstChild.style.height = '13px';
          row.appendChild(del);
        }
        list.appendChild(row);
      });
      card.appendChild(list);
    } else {
      card.appendChild(ui().el('div.tiny.muted', { text: '还没有备忘。想到什么先扔进来。', style: { marginTop: '8px' } }));
    }
    container.appendChild(card);
  }

  function summaryCard(options) {
    const uiR = ui();
    const card = uiR.el('div.card', {
      style: { cursor: 'pointer' },
      onclick: options.onClick
    });
    const top = uiR.el('div.row', [
      uiR.el('div.section-title', { text: options.title }),
      uiR.el('span.spacer')
    ]);
    const ic = uiR.icon(options.icon || 'dot');
    ic.style.width = '15px';
    ic.style.height = '15px';
    ic.style.color = 'var(--ink-3)';
    top.appendChild(ic);
    card.appendChild(top);

    const mainValue = uiR.el('div', {
      text: options.value,
      style: { fontSize: '21px', fontWeight: '660', margin: '6px 0 2px', letterSpacing: '-.01em' }
    });
    card.appendChild(mainValue);
    card.appendChild(uiR.el('div.tiny.muted', { text: options.sub || '' }));
    return card;
  }

  function renderSummaryGrid(container, date) {
    const s = App.domain.getHomeSummary(date);
    const grid = ui().el('div.grid-3', { style: { marginBottom: '16px' } });

    grid.appendChild(summaryCard({
      title: '自媒体',
      icon: 'media',
      value: s.media.publishedInWeek + ' 条已发',
      sub: '待发 ' + s.media.readyCount + ' 条 · 本周播放 ' + App.ui.fmtNum(s.media.weekViews) + '（' + s.media.viewsCompare.text + '）',
      onClick: function () { App.app.navigate('media'); }
    }));

    grid.appendChild(summaryCard({
      title: '开发工作',
      icon: 'dev',
      value: s.dev.doingProjects + ' 个项目在做',
      sub: '本周完成 ' + s.dev.doneInWeek + ' 条需求',
      onClick: function () { App.app.navigate('dev'); }
    }));

    grid.appendChild(summaryCard({
      title: '咨询工作',
      icon: 'consult',
      value: '本周沟通 ' + s.consult.logsInWeek + ' 次',
      sub: '进行中案子 ' + s.consult.activeCases + ' 个',
      onClick: function () { App.app.navigate('consult'); }
    }));

    grid.appendChild(summaryCard({
      title: '健身计划',
      icon: 'fitness',
      value: s.fitness.trainedInWeek + ' / ' + s.fitness.goal + ' 次',
      sub: s.fitness.trainedInWeek >= s.fitness.goal ? '本周目标已达成' : '还差 ' + (s.fitness.goal - s.fitness.trainedInWeek) + ' 次',
      onClick: function () { App.app.navigate('fitness'); }
    }));

    grid.appendChild(summaryCard({
      title: '饮食计划',
      icon: 'food',
      value: '今天记了 ' + s.food.mealsLogged + ' 顿',
      sub: s.food.mealsLogged === 3 ? '三餐都记好了' : '还差 ' + (3 - s.food.mealsLogged) + ' 顿',
      onClick: function () { App.app.navigate('food'); }
    }));

    grid.appendChild(summaryCard({
      title: '游戏娱乐',
      icon: 'play',
      value: s.play.weekHours + ' 小时',
      sub: s.play.latest ? '在玩：' + s.play.latest.name : '本周还没开始玩',
      onClick: function () { App.app.navigate('play'); }
    }));

    container.appendChild(grid);
  }

  function render(container) {
    const date = App.clock.todayIso();
    const refresh = function () { render(container); };
    ui().clear(container);

    renderOneLine(container, date, refresh);

    const twoCol = ui().el('div.grid-2', { style: { marginBottom: '16px' } });
    renderPlanSummary(twoCol, date, refresh);
    renderMemo(twoCol, refresh);
    container.appendChild(twoCol);

    container.appendChild(ui().el('div.section-head', [
      ui().el('div.section-title', { text: '各模块概况' })
    ]));
    renderSummaryGrid(container, date);
  }

  return {
    title: '首页总览',
    render: render,
    onNew: function () { App.app.navigate('plan'); }
  };
})();