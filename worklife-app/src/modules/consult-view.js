/* 咨询工作界面：左客户列表 + 右客户工作区 */
window.App = window.App || {};
App.views = App.views || {};

App.views.consult = (function () {
  const ui = function () { return App.ui; };

  let selectedClientId = null;
  let filterStatus = '';

  function ensureSelection() {
    const list = App.consult.clients();
    if (!list.length) { selectedClientId = null; return; }
    const exists = list.some(function (c) { return c.id === selectedClientId; });
    if (!exists) selectedClientId = list[0].id;
  }

  function openClientDialog(existing, refresh) {
    const uiR = ui();
    const nameInput = uiR.el('input.input', { type: 'text', value: existing ? existing.name : '', placeholder: '姓名或机构' });
    const contactInput = uiR.el('input.input', { type: 'text', value: existing ? existing.contact : '', placeholder: '微信号 / 手机 / 邮箱' });
    const sourceInput = uiR.el('input.input', { type: 'text', value: existing ? existing.source : '', placeholder: '从哪来的（朋友介绍、平台咨询…）' });
    const statusSelect = uiR.select(App.consult.CLIENT_STATUS, existing ? existing.status : 'potential');
    const followInput = uiR.el('input.input', { type: 'date', value: existing && existing.nextFollowUpAt ? existing.nextFollowUpAt : '' });
    const noteInput = uiR.el('textarea.textarea', { rows: 2, value: existing ? existing.note : '', placeholder: '备注（可选）' });

    const body = uiR.el('div', [
      uiR.field('客户', nameInput),
      uiR.el('div.grid-2', [uiR.field('联系方式', contactInput), uiR.field('来源', sourceInput)]),
      uiR.el('div.grid-2', [uiR.field('状态', statusSelect), uiR.field('下次跟进日', followInput)]),
      uiR.field('备注', noteInput)
    ]);

    uiR.modal({
      title: existing ? '编辑客户' : '新建客户',
      body: body,
      confirmText: '保存',
      onConfirm: function () {
        const name = nameInput.value.trim();
        if (!name) { uiR.toast('请填客户名'); nameInput.focus(); return false; }
        const payload = {
          name: name,
          contact: contactInput.value.trim(),
          source: sourceInput.value.trim(),
          status: statusSelect.value,
          nextFollowUpAt: followInput.value || null,
          note: noteInput.value.trim()
        };
        if (existing) {
          App.consult.updateClient(existing.id, payload);
        } else {
          selectedClientId = App.consult.newClient(payload);
        }
        uiR.toast('已保存');
        if (refresh) refresh();
      }
    });
  }

  function openLogDialog(clientId, existing, refresh) {
    const uiR = ui();
    const atInput = uiR.el('input.input', { type: 'date', value: existing ? existing.at : App.clock.todayIso() });
    const channelSelect = uiR.select(App.consult.CHANNELS, existing ? existing.channel : 'wechat');
    const pointsInput = uiR.el('textarea.textarea', { rows: 3, value: existing ? existing.points : '', placeholder: '聊了什么、定了什么' });
    const nextInput = uiR.el('input.input', { type: 'text', value: existing ? existing.nextStep : '', placeholder: '下一步要做什么（可选）' });

    const body = uiR.el('div', [
      uiR.el('div.grid-2', [uiR.field('日期', atInput), uiR.field('方式', channelSelect)]),
      uiR.field('沟通要点', pointsInput),
      uiR.field('下一步', nextInput)
    ]);

    uiR.modal({
      title: existing ? '编辑沟通记录' : '新增沟通记录',
      body: body,
      confirmText: '保存',
      onConfirm: function () {
        const points = pointsInput.value.trim();
        if (!points) { uiR.toast('请写一下沟通要点'); pointsInput.focus(); return false; }
        const payload = {
          at: atInput.value || App.clock.todayIso(),
          channel: channelSelect.value,
          points: points,
          nextStep: nextInput.value.trim()
        };
        if (existing) App.consult.updateLog(existing.id, payload);
        else App.consult.newLog(clientId, payload);
        uiR.toast('已保存');
        if (refresh) refresh();
      }
    });
  }

  function openCaseDialog(clientId, existing, refresh) {
    const uiR = ui();
    const nameInput = uiR.el('input.input', { type: 'text', value: existing ? existing.name : '', placeholder: '案子名' });
    const stageSelect = uiR.select(App.consult.STAGES, existing ? existing.stage : 'need');
    const noteInput = uiR.el('textarea.textarea', { rows: 2, value: existing ? existing.stageNote : '', placeholder: '当前阶段在做什么' });
    const nextInput = uiR.el('input.input', { type: 'text', value: existing ? existing.nextAction : '', placeholder: '下一步动作' });
    const dueInput = uiR.el('input.input', { type: 'date', value: existing && existing.dueDate ? existing.dueDate : '' });

    const body = uiR.el('div', [
      uiR.field('案子名', nameInput),
      uiR.field('阶段', stageSelect),
      uiR.field('当前阶段说明', noteInput),
      uiR.el('div.grid-2', [uiR.field('下一步动作', nextInput), uiR.field('截止日', dueInput)])
    ]);

    uiR.modal({
      title: existing ? '编辑案子' : '新建案子',
      body: body,
      confirmText: '保存',
      onConfirm: function () {
        const name = nameInput.value.trim();
        if (!name) { uiR.toast('请填案子名'); nameInput.focus(); return false; }
        const payload = {
          name: name,
          stage: stageSelect.value,
          stageNote: noteInput.value.trim(),
          nextAction: nextInput.value.trim(),
          dueDate: dueInput.value || null
        };
        if (existing) App.consult.updateCase(existing.id, payload);
        else App.consult.newCase(clientId, payload);
        uiR.toast('已保存');
        if (refresh) refresh();
      }
    });
  }

  function renderTimeline(container, client, refresh) {
    const uiR = ui();
    const logs = App.consult.logsOf(client.id);
    const card = uiR.el('div.card', { style: { marginBottom: '14px' } });
    const head = uiR.el('div.section-head', [
      uiR.el('div.section-title', { text: '沟通记录' }),
      uiR.el('div.section-sub', { text: logs.length + ' 次' }),
      uiR.el('div.section-actions')
    ]);
    head.querySelector('.section-actions').appendChild(uiR.el('button.btn.btn-sm', {
      type: 'button', text: '记一次沟通',
      onclick: function () { openLogDialog(client.id, null, refresh); }
    }));
    card.appendChild(head);

    if (!logs.length) {
      card.appendChild(uiR.el('div.small.muted', { text: '还没有记录。见过面、聊过天就记一条，下次接得上。' }));
      container.appendChild(card);
      return;
    }

    logs.forEach(function (log) {
      const row = uiR.el('div', {
        style: {
          padding: '9px 0',
          borderBottom: '1px solid var(--line-2)',
          paddingLeft: '12px',
          borderLeft: '2px solid var(--line)',
          marginLeft: '2px'
        }
      });
      const top = uiR.el('div.row', [
        uiR.el('span.small', { text: App.clock.formatCn(log.at) }),
        uiR.el('span.chip', { text: App.consult.channelLabel(log.channel) })
      ]);
      top.appendChild(uiR.el('span.spacer'));
      const edit = uiR.el('button.icon-btn', {
        type: 'button', title: '编辑',
        onclick: function () { openLogDialog(client.id, log, refresh); }
      });
      edit.appendChild(uiR.icon('edit'));
      edit.firstChild.style.width = '13px';
      edit.firstChild.style.height = '13px';
      top.appendChild(edit);
      const del = uiR.el('button.icon-btn', {
        type: 'button', title: '删除',
        onclick: function () {
          uiR.confirm({ title: '删除这条沟通记录？', text: '会进回收站。', danger: true }).then(function (ok) {
            if (!ok) return;
            App.consult.deleteLog(log.id);
            uiR.toast('已删除');
            refresh();
          });
        }
      });
      del.appendChild(uiR.icon('trash'));
      del.firstChild.style.width = '13px';
      del.firstChild.style.height = '13px';
      top.appendChild(del);
      row.appendChild(top);

      row.appendChild(uiR.el('div.small', { text: log.points, style: { marginTop: '4px', whiteSpace: 'pre-wrap' } }));

      if (log.nextStep) {
        const nextRow = uiR.el('div.row-wrap', { style: { marginTop: '5px' } });
        nextRow.appendChild(uiR.el('span.tiny.muted', { text: '下一步：' }));
        nextRow.appendChild(uiR.el('span.small', {
          text: log.nextStep,
          style: { textDecoration: log.nextStepDone ? 'line-through' : 'none', color: log.nextStepDone ? 'var(--ink-3)' : 'var(--ink)' }
        }));
        const onToday = log.nextStepTodayFlag === App.clock.todayIso();
        nextRow.appendChild(uiR.el('button.btn.btn-sm.btn-ghost', {
          type: 'button',
          text: log.nextStepDone ? '已完成' : (onToday ? '取消今天做' : '今天做'),
          onclick: function () {
            if (log.nextStepDone) {
              App.consult.updateLog(log.id, { nextStepDone: false });
            } else if (onToday) {
              App.domain.clearTodayFlag('consult', log.id);
            } else {
              App.domain.setTodayFlag('consult', log.id, App.clock.todayIso());
            }
            refresh();
          }
        }));
        row.appendChild(nextRow);
      }
      card.appendChild(row);
    });

    container.appendChild(card);
  }

  function renderCases(container, client, refresh) {
    const uiR = ui();
    const cases = App.consult.casesOf(client.id);
    const card = uiR.el('div.card', { style: { marginBottom: '14px' } });
    const head = uiR.el('div.section-head', [
      uiR.el('div.section-title', { text: '案子' }),
      uiR.el('div.section-sub', { text: cases.length + ' 个' }),
      uiR.el('div.section-actions')
    ]);
    head.querySelector('.section-actions').appendChild(uiR.el('button.btn.btn-sm', {
      type: 'button', text: '新增案子',
      onclick: function () { openCaseDialog(client.id, null, refresh); }
    }));
    card.appendChild(head);

    if (!cases.length) {
      card.appendChild(uiR.el('div.small.muted', { text: '还没有案子。合作开始后建一个，按阶段推进。' }));
      container.appendChild(card);
      return;
    }

    cases.forEach(function (cs) {
      const row = uiR.el('div', { style: { padding: '10px 0', borderBottom: '1px solid var(--line-2)' } });
      const top = uiR.el('div.row', [
        uiR.el('span', { text: cs.name, style: { fontWeight: '600' } }),
        uiR.el('span.chip.chip-accent', { text: App.consult.stageLabel(cs.stage) })
      ]);
      top.appendChild(uiR.el('span.spacer'));
      top.appendChild(uiR.el('button.btn.btn-sm', {
        type: 'button', text: '退一阶段',
        onclick: function () { App.consult.shiftStage(cs.id, -1); refresh(); }
      }));
      top.appendChild(uiR.el('button.btn.btn-sm', {
        type: 'button', text: '推一阶段',
        onclick: function () { App.consult.shiftStage(cs.id, 1); refresh(); }
      }));
      const edit = uiR.el('button.icon-btn', {
        type: 'button', title: '编辑',
        onclick: function () { openCaseDialog(client.id, cs, refresh); }
      });
      edit.appendChild(uiR.icon('edit'));
      edit.firstChild.style.width = '13px';
      edit.firstChild.style.height = '13px';
      top.appendChild(edit);
      row.appendChild(top);

      if (cs.stageNote) row.appendChild(uiR.el('div.small.muted', { text: cs.stageNote, style: { marginTop: '3px' } }));
      if (cs.nextAction || cs.dueDate) {
        row.appendChild(uiR.el('div.tiny.muted', {
          text: [cs.nextAction ? '下一步：' + cs.nextAction : '', cs.dueDate ? '截止 ' + cs.dueDate : ''].filter(Boolean).join(' · '),
          style: { marginTop: '3px' }
        }));
      }
      card.appendChild(row);
    });

    container.appendChild(card);
  }

  function render(container) {
    const uiR = ui();
    const refresh = function () { render(container); };
    uiR.clear(container);
    ensureSelection();

    const head = uiR.el('div.section-head', [
      uiR.el('div.section-title', { text: '咨询工作' }),
      uiR.el('div.section-sub', { text: App.consult.clients().length + ' 位客户' }),
      uiR.el('div.section-actions')
    ]);
    head.querySelector('.section-actions').appendChild(uiR.el('button.btn.btn-sm.btn-primary', {
      type: 'button', text: '新建客户',
      onclick: function () { openClientDialog(null, refresh); }
    }));
    container.appendChild(head);

    // 本周待跟进
    const followUps = App.consult.followUpThisWeek();
    const banner = uiR.el('div.banner.banner-accent', [
      uiR.el('span', { text: followUps.length ? '本周待跟进：' + followUps.map(function (c) { return c.name; }).join('、') : '本周没有需要跟进的客户' })
    ]);
    container.appendChild(banner);

    if (!App.consult.clients().length) {
      container.appendChild(uiR.empty({
        icon: 'consult',
        title: '还没有客户',
        hint: '记下客户和每次聊的内容，下次见面就不用重新回想。',
        actionText: '新建第一位客户',
        onAction: function () { openClientDialog(null, refresh); }
      }));
      return;
    }

    const layout = uiR.el('div', {
      style: { display: 'grid', gridTemplateColumns: '220px minmax(0, 1fr)', gap: '16px', alignItems: 'start' }
    });

    // 左侧
    const side = uiR.el('div.card', { style: { padding: '12px' } });
    const filterOpts = [{ value: '', label: '全部状态' }].concat(App.consult.CLIENT_STATUS);
    side.appendChild(uiR.select(filterOpts, filterStatus, function (v) { filterStatus = v; refresh(); }, { style: { marginBottom: '8px' } }));

    const list = App.consult.clients().filter(function (c) { return !filterStatus || c.status === filterStatus; });
    if (!list.length) side.appendChild(uiR.el('div.tiny.muted', { text: '这个状态下没有客户', style: { padding: '8px 2px' } }));
    list.forEach(function (c) {
      const active = c.id === selectedClientId;
      const item = uiR.el('div', {
        style: {
          padding: '8px 9px', borderRadius: '7px', cursor: 'pointer', marginBottom: '4px',
          background: active ? 'var(--accent-soft)' : 'transparent',
          color: active ? 'var(--accent)' : 'var(--ink-2)'
        },
        onclick: function () { selectedClientId = c.id; refresh(); }
      });
      item.appendChild(uiR.el('div', {
        text: c.name,
        style: { fontWeight: active ? '600' : '400', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }
      }));
      const logs = App.consult.logsOf(c.id).length;
      item.appendChild(uiR.el('div.tiny.muted', { text: App.consult.clientStatusLabel(c.status) + ' · ' + logs + ' 次沟通' }));
      side.appendChild(item);
    });
    layout.appendChild(side);

    // 右侧
    const right = uiR.el('div');
    const client = App.consult.clients().filter(function (c) { return c.id === selectedClientId; })[0];
    if (client) {
      const infoCard = uiR.el('div.card', { style: { marginBottom: '14px' } });
      const row = uiR.el('div.row', [
        uiR.el('div.section-title', { text: client.name, style: { fontSize: '16px' } }),
        uiR.el('span.chip', { text: App.consult.clientStatusLabel(client.status) })
      ]);
      row.appendChild(uiR.el('span.spacer'));
      const edit = uiR.el('button.icon-btn', {
        type: 'button', title: '编辑客户',
        onclick: function () { openClientDialog(client, refresh); }
      });
      edit.appendChild(uiR.icon('edit'));
      edit.firstChild.style.width = '14px';
      edit.firstChild.style.height = '14px';
      row.appendChild(edit);
      const delBtn = uiR.el('button.icon-btn', {
        type: 'button', title: '删除客户',
        onclick: function () {
          uiR.confirm({ title: '删除客户「' + client.name + '」？', text: '该客户的沟通记录和案子也会一并移除。', danger: true }).then(function (ok) {
            if (!ok) return;
            App.consult.deleteClient(client.id);
            selectedClientId = null;
            uiR.toast('已删除');
            refresh();
          });
        }
      });
      delBtn.appendChild(uiR.icon('trash'));
      delBtn.firstChild.style.width = '14px';
      delBtn.firstChild.style.height = '14px';
      row.appendChild(delBtn);
      infoCard.appendChild(row);

      const meta = uiR.el('div.row-wrap', { style: { marginTop: '6px' } });
      if (client.contact) meta.appendChild(uiR.el('span.chip', { text: client.contact }));
      if (client.source) meta.appendChild(uiR.el('span.chip', { text: '来源：' + client.source }));
      if (client.nextFollowUpAt) meta.appendChild(uiR.el('span.chip.chip-warn', { text: '下次 ' + client.nextFollowUpAt }));
      infoCard.appendChild(meta);
      if (client.note) infoCard.appendChild(uiR.el('div.small.muted', { text: client.note, style: { marginTop: '6px' } }));
      right.appendChild(infoCard);

      renderCases(right, client, refresh);
      renderTimeline(right, client, refresh);
    } else {
      right.appendChild(uiR.el('div.card', { text: '选左边一位客户开始。' }));
    }
    layout.appendChild(right);

    container.appendChild(layout);
  }

  return {
    title: '咨询工作',
    render: render,
    onNew: function () { openClientDialog(null, function () { App.app.refresh(); }); },
    _select: function (id) { selectedClientId = id; }
  };
})();