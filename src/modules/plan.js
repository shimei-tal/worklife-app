/* 今日计划模块界面 */
window.App = window.App || {};
App.views = App.views || {};

App.views.plan = (function () {
  const ui = function () { return App.ui; };

  const PRIORITY_LABEL = { high: '高', mid: '中', low: '低' };
  const PRIORITY_CHIP = { high: 'chip-danger', mid: 'chip-warn', low: 'chip' };

  let focusDate = null; // null 表示今天

  function today() { return App.clock.todayIso(); }

  function currentDate() { return focusDate || today(); }

  function openAddDialog(onDone) {
    const date = currentDate();
    const titleInput = ui().el('input.input', { type: 'text', placeholder: '今天要做的事' });
    const timeInput = ui().el('input.input', { type: 'time' });
    const prioritySelect = ui().select([
      { value: '', label: '不设优先级' },
      { value: 'high', label: '高' },
      { value: 'mid', label: '中' },
      { value: 'low', label: '低' }
    ], '');
    const noteInput = ui().el('textarea.textarea', { rows: 2, placeholder: '备注（可选）' });

    const body = ui().el('div', [
      ui().field('做什么', titleInput),
      ui().el('div.grid-2', [ui().field('时间点（可选）', timeInput), ui().field('优先级', prioritySelect)]),
      ui().field('备注', noteInput)
    ]);

    ui().modal({
      title: '新建事项',
      body: body,
      confirmText: '添加',
      onConfirm: function () {
        const title = titleInput.value.trim();
        if (!title) { App.ui.toast('请先写要做的事'); titleInput.focus(); return false; }
        addManualItem({
          title: title,
          date: date,
          time: timeInput.value || null,
          priority: prioritySelect.value || null,
          note: noteInput.value.trim()
        });
        ui().toast('已添加');
        if (onDone) onDone();
      }
    });
  }

  function addManualItem(data) {
    const id = App.id.next('pl');
    App.store.update('plan', function (store) {
      store.items.push({
        id: id,
        title: data.title,
        date: data.date || today(),
        time: data.time || null,
        priority: data.priority || null,
        note: data.note || '',
        done: false,
        doneAt: null,
        createdAt: App.clock.nowIsoString(),
        updatedAt: App.clock.nowIsoString(),
        deletedAt: null
      });
    });
    return id;
  }

  function editItem(item, onDone) {
    const titleInput = ui().el('input.input', { type: 'text', value: item.title || '' });
    const timeInput = ui().el('input.input', { type: 'time', value: item.time || '' });
    const prioritySelect = ui().select([
      { value: '', label: '不设优先级' },
      { value: 'high', label: '高' },
      { value: 'mid', label: '中' },
      { value: 'low', label: '低' }
    ], item.priority || '');
    const noteInput = ui().el('textarea.textarea', { rows: 2, value: item.note || '' });

    const body = ui().el('div', [
      ui().field('做什么', titleInput),
      ui().el('div.grid-2', [ui().field('时间点', timeInput), ui().field('优先级', prioritySelect)]),
      ui().field('备注', noteInput)
    ]);

    ui().modal({
      title: '编辑事项',
      body: body,
      confirmText: '保存',
      onConfirm: function () {
        const title = titleInput.value.trim();
        if (!title) { ui().toast('标题不能为空'); return false; }
        App.store.update('plan', function (store) {
          store.items.forEach(function (it) {
            if (it.id !== item.id) return;
            it.title = title;
            it.time = timeInput.value || null;
            it.priority = prioritySelect.value || null;
            it.note = noteInput.value.trim();
            it.updatedAt = App.clock.nowIsoString();
          });
        });
        ui().toast('已保存');
        if (onDone) onDone();
      }
    });
  }

  function openMoveDialog(entry, onDone) {
    const date = currentDate();
    const weekStart = App.clock.weekStartIso(date, App.domain.prefsWeekStart());
    const days = [];
    for (let i = 0; i < 7; i++) days.push(App.clock.addDays(weekStart, i));

    const list = ui().el('div.list');
    days.forEach(function (d) {
      const isCurrent = d === date;
      const row = ui().el('div.list-item', { style: { cursor: 'pointer' } }, [
        ui().el('span', { text: App.clock.formatCn(d, true) }),
        ui().el('span.spacer'),
        isCurrent ? ui().el('span.chip', { text: '当前' }) : ui().el('span.tiny.muted', { text: d })
      ]);
      row.addEventListener('click', function () {
        App.domain.movePlanEntry(entry, d);
        ui().toast('已移到 ' + App.clock.formatCn(d));
        handle.close();
        if (onDone) onDone();
      });
      list.appendChild(row);
    });

    const custom = ui().el('input.input', { type: 'date', value: date });
    const body = ui().el('div', [
      ui().el('div.small.muted', { text: '把这件未完成的事挪到本周某一天，或选一个别的日期。' }),
      ui().el('div', { style: { height: '10px' } }),
      list,
      ui().el('div', { style: { height: '12px' } }),
      ui().field('其他日期', custom)
    ]);

    const handle = ui().modal({
      title: '移到哪一天',
      body: body,
      confirmText: '移到这个日期',
      onConfirm: function () {
        if (!custom.value) { ui().toast('请选一个日期'); return false; }
        App.domain.movePlanEntry(entry, custom.value);
        ui().toast('已移到 ' + App.clock.formatCn(custom.value));
        if (onDone) onDone();
      }
    });
  }

  function sourceChip(entry) {
    if (entry.source === 'plan') return null;
    const label = App.domain.SOURCE_LABEL[entry.source] || entry.source;
    return ui().el('span.chip.chip-dot', { text: label });
  }

  function renderEntry(entry, refresh) {
    const isSource = entry.source !== 'plan';

    const checkbox = ui().checkbox(entry.done, function () {
      const r = App.domain.togglePlanDone(entry, currentDate());
      if (!r.ok) ui().toast(r.error || '操作失败');
      refresh();
    });

    const titleNode = ui().el('div', {
      text: entry.title,
      style: {
        textDecoration: entry.done ? 'line-through' : 'none',
        color: entry.done ? 'var(--ink-3)' : 'var(--ink)',
        wordBreak: 'break-word'
      }
    });

    const meta = ui().el('div.row-wrap', { style: { marginTop: '2px' } });
    if (entry.time) {
      const ic = ui().icon('clock');
      ic.style.width = '12px'; ic.style.height = '12px';
      meta.appendChild(ui().el('span.tiny.muted.row', [ic, ui().el('span', { text: entry.time })]));
    }
    if (entry.priority) {
      meta.appendChild(ui().el('span.chip.' + (PRIORITY_CHIP[entry.priority] || 'chip').replace('chip.', ''), { text: PRIORITY_LABEL[entry.priority] }));
    }
    const sc = sourceChip(entry);
    if (sc) meta.appendChild(sc);
    if (entry.note) meta.appendChild(ui().el('span.tiny.muted', { text: entry.note }));

    const main = ui().el('div', { style: { flex: '1', minWidth: '0' } }, [titleNode]);
    if (meta.childNodes.length) main.appendChild(meta);

    const row = ui().el('div.list-item', [checkbox, main]);

    if (isSource) {
      const cancelBtn = ui().el('button.btn.btn-sm.btn-ghost', {
        type: 'button',
        text: '取消今天做',
        title: '只把「今天做」关掉，不会删除原来的条目',
        onclick: function () {
          App.domain.clearTodayFlag(entry.module, entry.refId);
          ui().toast('已取消今天做');
          refresh();
        }
      });
      row.appendChild(cancelBtn);
    } else {
      const moveBtn = ui().el('button.icon-btn', {
        type: 'button',
        title: '移到别的日期',
        onclick: function () { openMoveDialog(entry, refresh); }
      });
      moveBtn.appendChild(ui().icon('calendar'));
      moveBtn.firstChild.style.width = '14px';
      moveBtn.firstChild.style.height = '14px';

      const editBtn = ui().el('button.icon-btn', {
        type: 'button',
        title: '编辑',
        onclick: function () { editItem(entry.item, refresh); }
      });
      editBtn.appendChild(ui().icon('edit'));
      editBtn.firstChild.style.width = '14px';
      editBtn.firstChild.style.height = '14px';

      const delBtn = ui().el('button.icon-btn', {
        type: 'button',
        title: '删除（进回收站）',
        onclick: function () {
          App.ui.confirm({ title: '删除这条事项？', text: '删掉的项目会进回收站，可以在「数据与设置」里找回。', danger: true })
            .then(function (ok) {
              if (!ok) return;
              App.domain.deletePlanItem(entry.refId);
              ui().toast('已删除');
              refresh();
            });
        }
      });
      delBtn.appendChild(ui().icon('trash'));
      delBtn.firstChild.style.width = '14px';
      delBtn.firstChild.style.height = '14px';

      row.appendChild(moveBtn);
      row.appendChild(editBtn);
      row.appendChild(delBtn);
    }

    return row;
  }

  function renderYesterdayBanner(container, refresh) {
    const date = currentDate();
    if (date !== today()) return;
    const meta = App.store.read('meta');
    if (meta.rolloverPromptedFor === date) return;
    const count = App.domain.getYesterdayPendingCount(date);
    if (count <= 0) return;

    const banner = ui().el('div.banner.banner-warn', [
      ui().el('span', { text: '昨天有 ' + count + ' 条没做完，要顺延到今天吗？' }),
      ui().el('span.spacer'),
      ui().el('button.btn.btn-sm', {
        type: 'button',
        text: '顺延过来',
        onclick: function () {
          const n = App.domain.rolloverPlan(App.clock.addDays(date, -1), date);
          markPrompted(date);
          ui().toast('已顺延 ' + n + ' 条');
          refresh();
        }
      }),
      ui().el('button.btn.btn-sm.btn-ghost', {
        type: 'button',
        text: '忽略',
        onclick: function () {
          markPrompted(date);
          banner.remove();
        }
      })
    ]);
    container.appendChild(banner);
  }

  function markPrompted(date) {
    App.store.update('meta', function (m) { m.rolloverPromptedFor = date; return m; });
  }

  function render(container) {
    const uiRef = ui();
    const date = currentDate();
    const refresh = function () { render(container); };

    uiRef.clear(container);

    // 日期切换头
    const dateBar = uiRef.el('div.section-head', [
      uiRef.el('div.section-title', { text: date === today() ? '今天' : App.clock.formatCn(date, true) }),
      uiRef.el('div.section-sub', { text: App.clock.formatCn(date, true) }),
      uiRef.el('div.section-actions')
    ]);
    if (date !== today()) {
      dateBar.querySelector('.section-actions').appendChild(uiRef.el('button.btn.btn-sm', {
        type: 'button', text: '回到今天', onclick: function () { focusDate = null; refresh(); }
      }));
    }
    const dateInput = uiRef.el('input.input', {
      type: 'date',
      value: date,
      style: { width: '150px', padding: '4px 8px', fontSize: '12.5px' },
      onchange: function () { focusDate = dateInput.value || today(); refresh(); }
    });
    dateBar.querySelector('.section-actions').appendChild(dateInput);
    dateBar.querySelector('.section-actions').appendChild(uiRef.el('button.btn.btn-sm.btn-primary', {
      type: 'button', text: '新建事项', onclick: function () { openAddDialog(refresh); }
    }));
    container.appendChild(dateBar);

    renderYesterdayBanner(container, refresh);

    const entries = App.domain.getTodayPlan(date);
    const done = entries.filter(function (e) { return e.done; }).length;
    const total = entries.length;

    // 进度条
    const pct = total ? Math.round((done / total) * 100) : 0;
    const progressWrap = uiRef.el('div.card', { style: { marginBottom: '16px', padding: '14px 18px' } });
    progressWrap.appendChild(uiRef.el('div.row', [
      uiRef.el('span.small', { text: '今日进度' }),
      uiRef.el('span.spacer'),
      uiRef.el('span.small.mono', { text: done + ' / ' + total })
    ]));
    const bar = uiRef.el('div', {
      style: {
        height: '6px', background: 'var(--line-2)', borderRadius: '3px',
        marginTop: '8px', overflow: 'hidden'
      }
    });
    bar.appendChild(uiRef.el('div', {
      style: {
        width: pct + '%', height: '100%', background: 'var(--accent)',
        borderRadius: '3px', transition: 'width .25s ease'
      }
    }));
    progressWrap.appendChild(bar);
    container.appendChild(progressWrap);

    // 清单
    const listCard = uiRef.el('div.card');
    if (!entries.length) {
      listCard.appendChild(uiRef.empty({
        icon: 'plan',
        title: '今天还没有安排',
        hint: '在工作模块里给条目打开「今天做」，它们会自动出现在这里。',
        actionText: '新建一条事项',
        onAction: function () { openAddDialog(refresh); }
      }));
    } else {
      const pending = entries.filter(function (e) { return !e.done; });
      const finished = entries.filter(function (e) { return e.done; });

      if (pending.length) {
        pending.forEach(function (e) { listCard.appendChild(renderEntry(e, refresh)); });
      } else {
        listCard.appendChild(uiRef.el('div.small.muted', { text: '今天的都做完了，干得漂亮。', style: { padding: '8px 2px' } }));
      }

      if (finished.length) {
        listCard.appendChild(uiRef.el('div.section-sub', {
          text: '已完成 ' + finished.length + ' 条',
          style: { margin: '14px 0 4px', paddingTop: '10px', borderTop: '1px solid var(--line-2)' }
        }));
        finished.forEach(function (e) { listCard.appendChild(renderEntry(e, refresh)); });
      }
    }
    container.appendChild(listCard);

    // 底部：今天没做完的
    const pendingManual = entries.filter(function (e) { return !e.done; });
    if (pendingManual.length) {
      const bar2 = uiRef.el('div.card', {
        style: { marginTop: '14px', display: 'flex', alignItems: 'center', gap: '10px', padding: '12px 18px' }
      });
      bar2.appendChild(uiRef.el('span.small.muted', { text: '今天还有 ' + pendingManual.length + ' 条没做完' }));
      bar2.appendChild(uiRef.el('span.spacer'));
      bar2.appendChild(uiRef.el('button.btn.btn-sm', {
        type: 'button',
        text: '全部顺延到明天',
        onclick: function () {
          const to = App.clock.addDays(date, 1);
          const n = App.domain.rolloverPlan(date, to);
          uiRef.toast('已顺延 ' + n + ' 条到 ' + App.clock.formatCn(to));
          refresh();
        }
      }));
      container.appendChild(bar2);
    }
  }

  return {
    title: '今日计划',
    render: render,
    onNew: function () { openAddDialog(function () { App.app.refresh(); }); },
    addManualItem: addManualItem
  };
})();