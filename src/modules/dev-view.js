/* 开发工作界面：左项目列表 + 右项目工作区 */
window.App = window.App || {};
App.views = App.views || {};

App.views.dev = (function () {
  const ui = function () { return App.ui; };

  let selectedProjectId = null;
  let filterStatus = '';

  function ensureSelection() {
    const list = App.dev.projects();
    if (!list.length) { selectedProjectId = null; return; }
    const exists = list.some(function (p) { return p.id === selectedProjectId; });
    if (!exists) selectedProjectId = list[0].id;
  }

  function openProjectDialog(existing, refresh) {
    const uiR = ui();
    const nameInput = uiR.el('input.input', { type: 'text', value: existing ? existing.name : '', placeholder: '项目名' });
    const goalInput = uiR.el('input.input', { type: 'text', value: existing ? existing.goal : '', placeholder: '一句话目标（可选）' });
    const statusSelect = uiR.select(App.dev.PROJECT_STATUS, existing ? existing.status : 'doing');

    const body = uiR.el('div', [
      uiR.field('项目名', nameInput),
      uiR.field('一句话目标', goalInput),
      uiR.field('状态', statusSelect)
    ]);

    uiR.modal({
      title: existing ? '编辑项目' : '新建项目',
      body: body,
      confirmText: '保存',
      onConfirm: function () {
        const name = nameInput.value.trim();
        if (!name) { uiR.toast('请填项目名'); nameInput.focus(); return false; }
        if (existing) {
          App.dev.updateProject(existing.id, { name: name, goal: goalInput.value.trim(), status: statusSelect.value });
        } else {
          const id = App.dev.newProject({ name: name, goal: goalInput.value.trim(), status: statusSelect.value });
          selectedProjectId = id;
        }
        uiR.toast('已保存');
        if (refresh) refresh();
      }
    });
  }

  function openRequestDialog(projectId, existing, refresh) {
    const uiR = ui();
    const titleInput = uiR.el('input.input', { type: 'text', value: existing ? existing.title : '', placeholder: '这条需求做什么' });
    const statusSelect = uiR.select(App.dev.REQUEST_STATUS, existing ? existing.status : 'todo');
    const prioritySelect = uiR.select(App.dev.PRIORITY, existing ? (existing.priority || '') : '');
    const estimateInput = uiR.el('input.input', {
      type: 'number', min: '0', step: '0.5',
      value: existing && existing.estimateHours !== null && existing.estimateHours !== undefined ? existing.estimateHours : '',
      placeholder: '小时'
    });
    const blockerInput = uiR.el('input.input', { type: 'text', value: existing ? existing.blocker : '', placeholder: '卡在哪里' });

    const body = uiR.el('div', [
      uiR.field('需求', titleInput),
      uiR.el('div.grid-2', [uiR.field('状态', statusSelect), uiR.field('优先级', prioritySelect)]),
      uiR.field('预估工时（小时）', estimateInput),
      uiR.field('卡点说明（状态为「卡住」时必填）', blockerInput)
    ]);

    uiR.modal({
      title: existing ? '编辑需求' : '新建需求',
      body: body,
      confirmText: '保存',
      onConfirm: function () {
        const title = titleInput.value.trim();
        if (!title) { uiR.toast('请填需求标题'); titleInput.focus(); return false; }
        const payload = {
          title: title,
          status: statusSelect.value,
          priority: prioritySelect.value || null,
          estimateHours: estimateInput.value === '' ? null : Number(estimateInput.value),
          blocker: blockerInput.value.trim()
        };
        if (payload.status === 'blocked' && !payload.blocker) {
          uiR.toast('状态是「卡住」，请写一句卡在哪里');
          blockerInput.focus();
          return false;
        }
        if (existing) {
          const r = App.dev.updateRequest(existing.id, payload);
          if (!r.ok) { uiR.toast(r.error); return false; }
        } else {
          App.dev.newRequest(projectId, payload);
        }
        uiR.toast('已保存');
        if (refresh) refresh();
      }
    });
  }

  function requestRow(req, refresh) {
    const uiR = ui();
    const isDone = req.status === 'done';
    const row = uiR.el('div.list-item');

    const cb = uiR.checkbox(isDone, function () {
      App.dev.updateRequest(req.id, {
        status: isDone ? 'todo' : 'done'
      });
      refresh();
    });
    row.appendChild(cb);

    const main = uiR.el('div', { style: { flex: '1', minWidth: '0' } });
    main.appendChild(uiR.el('div', {
      text: req.title,
      style: { textDecoration: isDone ? 'line-through' : 'none', color: isDone ? 'var(--ink-3)' : 'var(--ink)', wordBreak: 'break-word' }
    }));

    const meta = uiR.el('div.row-wrap', { style: { marginTop: '3px' } });
    meta.appendChild(uiR.el('span.chip', { text: App.dev.requestStatusLabel(req.status) }));
    if (req.priority) meta.appendChild(uiR.el('span.chip.chip-warn', { text: '优先级 ' + req.priority }));
    if (req.estimateHours) meta.appendChild(uiR.el('span.tiny.muted', { text: req.estimateHours + 'h' }));
    if (req.status === 'blocked' && req.blocker) {
      meta.appendChild(uiR.el('span.chip.chip-danger', { text: '卡点：' + req.blocker }));
    }
    if (req.todayFlag === App.clock.todayIso()) meta.appendChild(uiR.el('span.chip.chip-accent', { text: '今天做' }));
    main.appendChild(meta);
    row.appendChild(main);

    const todayBtn = uiR.el('button.btn.btn-sm.btn-ghost', {
      type: 'button',
      text: req.todayFlag === App.clock.todayIso() ? '取消今天做' : '今天做',
      onclick: function () {
        const on = req.todayFlag === App.clock.todayIso();
        App.domain.setTodayFlag('dev', req.id, on ? null : App.clock.todayIso());
        uiR.toast(on ? '已取消今天做' : '已加入今日计划');
        refresh();
      }
    });
    row.appendChild(todayBtn);

    const editBtn = uiR.el('button.icon-btn', {
      type: 'button', title: '编辑',
      onclick: function () { openRequestDialog(req.projectId, req, refresh); }
    });
    editBtn.appendChild(uiR.icon('edit'));
    editBtn.firstChild.style.width = '14px';
    editBtn.firstChild.style.height = '14px';
    row.appendChild(editBtn);

    const delBtn = uiR.el('button.icon-btn', {
      type: 'button', title: '删除',
      onclick: function () {
        uiR.confirm({ title: '删除这条需求？', text: '会进回收站。', danger: true }).then(function (ok) {
          if (!ok) return;
          App.dev.deleteRequest(req.id);
          uiR.toast('已删除');
          refresh();
        });
      }
    });
    delBtn.appendChild(uiR.icon('trash'));
    delBtn.firstChild.style.width = '14px';
    delBtn.firstChild.style.height = '14px';
    row.appendChild(delBtn);

    return row;
  }

  function renderProjectWorkspace(container, project, refresh) {
    const uiR = ui();
    const all = App.dev.requestsOf(project.id);
    const blocked = all.filter(function (r) { return r.status === 'blocked'; });
    const others = all.filter(function (r) { return r.status !== 'blocked'; });
    const done = all.filter(function (r) { return r.status === 'done'; }).length;

    // 项目头
    const head = uiR.el('div.card', { style: { marginBottom: '14px' } });
    const titleRow = uiR.el('div.row', [
      uiR.el('div.section-title', { text: project.name, style: { fontSize: '16px' } }),
      uiR.el('span.chip', { text: App.dev.projectStatusLabel(project.status) })
    ]);
    titleRow.appendChild(uiR.el('span.spacer'));
    const edit = uiR.el('button.icon-btn', {
      type: 'button', title: '编辑项目',
      onclick: function () { openProjectDialog(project, refresh); }
    });
    edit.appendChild(uiR.icon('edit'));
    edit.firstChild.style.width = '14px';
    edit.firstChild.style.height = '14px';
    titleRow.appendChild(edit);
    head.appendChild(titleRow);

    if (project.goal) head.appendChild(uiR.el('div.small.muted', { text: project.goal }));
    head.appendChild(uiR.el('div.tiny.muted', {
      text: '已完成 ' + done + ' / ' + all.length + ' 条需求',
      style: { marginTop: '6px' }
    }));
    container.appendChild(head);

    // 卡点区
    if (blocked.length) {
      const card = uiR.el('div.card', {
        style: { marginBottom: '14px', borderLeft: '3px solid var(--danger)' }
      });
      card.appendChild(uiR.el('div.section-title', {
        text: '卡住了（' + blocked.length + '）',
        style: { color: 'var(--danger)', marginBottom: '6px' }
      }));
      blocked.forEach(function (r) { card.appendChild(requestRow(r, refresh)); });
      container.appendChild(card);
    }

    // 其它需求
    const reqCard = uiR.el('div.card');
    const reqHead = uiR.el('div.section-head', [
      uiR.el('div.section-title', { text: '需求' }),
      uiR.el('div.section-sub', { text: others.length + ' 条' }),
      uiR.el('div.section-actions')
    ]);
    reqHead.querySelector('.section-actions').appendChild(uiR.el('button.btn.btn-sm', {
      type: 'button', text: '新增需求',
      onclick: function () { openRequestDialog(project.id, null, refresh); }
    }));
    reqCard.appendChild(reqHead);

    if (!others.length && !blocked.length) {
      reqCard.appendChild(uiR.empty({
        icon: 'list',
        title: '还没有需求',
        hint: '把要做的事拆成一条条需求，卡住的会自动浮到上面。',
        actionText: '新增第一条需求',
        onAction: function () { openRequestDialog(project.id, null, refresh); }
      }));
    } else if (!others.length) {
      reqCard.appendChild(uiR.el('div.small.muted', { text: '除了卡住的那几条，暂时没有别的需求。' }));
    } else {
      others.forEach(function (r) { reqCard.appendChild(requestRow(r, refresh)); });
    }
    container.appendChild(reqCard);

    // 笔记
    const noteCard = uiR.el('div.card', { style: { marginTop: '14px' } });
    noteCard.appendChild(uiR.el('div.section-title', { text: '项目笔记', style: { marginBottom: '8px' } }));
    const ta = uiR.el('textarea.textarea', {
      rows: 5,
      placeholder: '随手记：思路、命令、待查的资料…',
      value: App.dev.getNote(project.id)
    });
    ta.addEventListener('blur', function () {
      App.dev.saveNote(project.id, ta.value);
      uiR.toast('已保存');
    });
    noteCard.appendChild(ta);
    container.appendChild(noteCard);
  }

  function render(container) {
    const uiR = ui();
    const refresh = function () { render(container); };
    uiR.clear(container);
    ensureSelection();

    const head = uiR.el('div.section-head', [
      uiR.el('div.section-title', { text: '开发工作' }),
      uiR.el('div.section-sub', { text: App.dev.projects().length + ' 个项目' }),
      uiR.el('div.section-actions')
    ]);
    head.querySelector('.section-actions').appendChild(uiR.el('button.btn.btn-sm.btn-primary', {
      type: 'button', text: '新建项目',
      onclick: function () { openProjectDialog(null, refresh); }
    }));
    container.appendChild(head);

    if (!App.dev.projects().length) {
      container.appendChild(uiR.empty({
        icon: 'dev',
        title: '还没有项目',
        hint: '先建一个项目，再往里放需求。卡住的需求会自动浮到最上面。',
        actionText: '新建第一个项目',
        onAction: function () { openProjectDialog(null, refresh); }
      }));
      return;
    }

    const layout = uiR.el('div', {
      style: { display: 'grid', gridTemplateColumns: '220px minmax(0, 1fr)', gap: '16px', alignItems: 'start' }
    });

    // 左：项目列表 + 筛选
    const side = uiR.el('div.card', { style: { padding: '12px' } });
    const filterOpts = [{ value: '', label: '全部状态' }].concat(App.dev.PROJECT_STATUS);
    side.appendChild(uiR.select(filterOpts, filterStatus, function (v) {
      filterStatus = v;
      refresh();
    }, { style: { marginBottom: '8px' } }));

    const list = App.dev.projects().filter(function (p) {
      return !filterStatus || p.status === filterStatus;
    });
    if (!list.length) {
      side.appendChild(uiR.el('div.tiny.muted', { text: '这个状态下没有项目', style: { padding: '8px 2px' } }));
    }
    list.forEach(function (p) {
      const active = p.id === selectedProjectId;
      const item = uiR.el('div', {
        style: {
          padding: '8px 9px',
          borderRadius: '7px',
          cursor: 'pointer',
          marginBottom: '4px',
          background: active ? 'var(--accent-soft)' : 'transparent',
          color: active ? 'var(--accent)' : 'var(--ink-2)'
        },
        onclick: function () { selectedProjectId = p.id; refresh(); }
      });
      item.appendChild(uiR.el('div', {
        text: p.name,
        style: { fontWeight: active ? '600' : '400', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }
      }));
      const cnt = App.dev.requestsOf(p.id).length;
      item.appendChild(uiR.el('div.tiny.muted', {
        text: App.dev.projectStatusLabel(p.status) + ' · ' + cnt + ' 条需求'
      }));
      side.appendChild(item);
    });
    layout.appendChild(side);

    // 右：工作区
    const right = uiR.el('div');
    const project = App.dev.projects().filter(function (p) { return p.id === selectedProjectId; })[0];
    if (project) {
      renderProjectWorkspace(right, project, refresh);
      // 删除项目入口放在项目头右侧
      const headCard = right.querySelector('.card');
      if (headCard) {
        const delP = uiR.el('button.btn.btn-sm.btn-ghost', {
          type: 'button', text: '删除项目',
          onclick: function () {
            uiR.confirm({
              title: '删除项目「' + project.name + '」？',
              text: '项目本身进回收站，它下面的需求也会一并移除。',
              danger: true
            }).then(function (ok) {
              if (!ok) return;
              App.dev.deleteProject(project.id);
              selectedProjectId = null;
              uiR.toast('已删除');
              refresh();
            });
          }
        });
        const row = headCard.querySelector('.row');
        if (row) row.appendChild(delP);
      }
    } else {
      right.appendChild(uiR.el('div.card', { text: '选左边一个项目开始。' }));
    }
    layout.appendChild(right);

    container.appendChild(layout);
  }

  return {
    title: '开发工作',
    render: render,
    onNew: function () { openProjectDialog(null, function () { App.app.refresh(); }); },
    _select: function (id) { selectedProjectId = id; }
  };
})();