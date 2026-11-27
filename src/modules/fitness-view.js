/* 健身计划界面：本周训练位 + 打卡记录 + 8 周出勤格子 */
window.App = window.App || {};
App.views = App.views || {};

App.views.fitness = (function () {
  const ui = function () { return App.ui; };

  function openRecordDialog(prefill, existing, refresh) {
    const uiR = ui();
    const sportSelect = uiR.select(App.fitness.SPORTS, existing ? existing.sport : (prefill && prefill.sport) || 'badminton');
    const dateInput = uiR.el('input.input', {
      type: 'date',
      value: existing ? existing.date : (prefill && prefill.date) || App.clock.todayIso()
    });
    const minutesInput = uiR.el('input.input', {
      type: 'number', min: '1', step: '5',
      value: existing && existing.minutes ? existing.minutes : '',
      placeholder: '分钟'
    });
    const intensitySelect = uiR.select(App.fitness.INTENSITY, existing ? existing.intensity : 'normal');
    const detailInput = uiR.el('input.input', {
      type: 'text',
      value: existing ? existing.detail : '',
      placeholder: '羽毛球：打了什么 / 跑步：跑了多远'
    });
    const feelInput = uiR.el('textarea.textarea', { rows: 2, value: existing ? existing.feel : '', placeholder: '感受（可选）' });

    const body = uiR.el('div', [
      uiR.el('div.grid-2', [uiR.field('项目', sportSelect), uiR.field('日期', dateInput)]),
      uiR.el('div.grid-2', [uiR.field('时长（分钟）', minutesInput), uiR.field('强度', intensitySelect)]),
      uiR.field('这次的具体情况', detailInput),
      uiR.field('感受', feelInput)
    ]);

    uiR.modal({
      title: existing ? '编辑打卡' : '记一次训练',
      body: body,
      confirmText: '保存',
      onConfirm: function () {
        if (!dateInput.value) { uiR.toast('请选日期'); return false; }
        const payload = {
          date: dateInput.value,
          sport: sportSelect.value,
          minutes: minutesInput.value === '' ? null : Number(minutesInput.value),
          intensity: intensitySelect.value,
          detail: detailInput.value.trim(),
          feel: feelInput.value.trim()
        };
        if (existing) {
          App.fitness.updateRecord(existing.id, payload);
        } else {
          const id = App.fitness.newRecord(payload);
          const wk = App.clock.weekKey(payload.date);
          const slotIndex = (prefill && prefill.slotIndex) || 0;
          if (slotIndex) {
            App.fitness.setSlot(wk, slotIndex, { sport: payload.sport, date: payload.date, doneRecordId: id });
          }
        }
        uiR.toast('已保存');
        if (refresh) refresh();
      }
    });
  }

  function renderSlotCard(slot, weekKey, refresh) {
    const uiR = ui();
    const card = uiR.el('div.card', { style: { padding: '14px' } });

    card.appendChild(uiR.el('div.tiny.muted', { text: '训练位 ' + slot.index }));

    if (!slot.sport) {
      card.appendChild(uiR.el('div', {
        text: '待安排',
        style: { fontSize: '17px', fontWeight: '620', margin: '4px 0' }
      }));
      card.appendChild(uiR.el('div.row-wrap', [
        uiR.el('button.btn.btn-sm', {
          type: 'button', text: '打羽毛球',
          onclick: function () {
            App.fitness.setSlot(weekKey, slot.index, { sport: 'badminton', date: App.clock.todayIso() });
            refresh();
          }
        }),
        uiR.el('button.btn.btn-sm', {
          type: 'button', text: '去跑步',
          onclick: function () {
            App.fitness.setSlot(weekKey, slot.index, { sport: 'run', date: App.clock.todayIso() });
            refresh();
          }
        })
      ]));
      return card;
    }

    card.appendChild(uiR.el('div', {
      text: App.fitness.sportLabel(slot.sport),
      style: { fontSize: '17px', fontWeight: '620', margin: '4px 0' }
    }));

    const dateInput = uiR.el('input.input', {
      type: 'date', value: slot.date || '',
      style: { padding: '3px 8px', fontSize: '12.5px' },
      onchange: function () {
        App.fitness.setSlot(weekKey, slot.index, { date: dateInput.value || null });
        uiR.toast('已保存');
        refresh();
      }
    });
    card.appendChild(uiR.el('div.row', [uiR.el('span.tiny.muted', { text: '定在' }), dateInput]));

    if (slot.doneRecordId) {
      const rec = App.fitness.records().filter(function (r) { return r.id === slot.doneRecordId; })[0];
      card.appendChild(uiR.el('div.chip.chip-accent', {
        text: '已打卡' + (rec ? ' · ' + (rec.minutes || '—') + ' 分钟' : ''),
        style: { marginTop: '8px' }
      }));
    } else {
      card.appendChild(uiR.el('button.btn.btn-sm.btn-primary', {
        type: 'button', text: '打卡',
        style: { marginTop: '8px' },
        onclick: function () {
          openRecordDialog({ sport: slot.sport, date: slot.date || App.clock.todayIso(), slotIndex: slot.index }, null, refresh);
        }
      }));
    }

    const actions = uiR.el('div.row', { style: { marginTop: '8px' } });
    actions.appendChild(uiR.el('button.btn.btn-sm.btn-ghost', {
      type: 'button', text: '换项目',
      onclick: function () {
        App.fitness.setSlot(weekKey, slot.index, { sport: slot.sport === 'badminton' ? 'run' : 'badminton' });
        refresh();
      }
    }));
    actions.appendChild(uiR.el('button.btn.btn-sm.btn-ghost', {
      type: 'button', text: '清空',
      onclick: function () {
        App.fitness.setSlot(weekKey, slot.index, { sport: null, date: null, doneRecordId: null });
        refresh();
      }
    }));
    card.appendChild(actions);
    return card;
  }

  function render(container) {
    const uiR = ui();
    const refresh = function () { render(container); };
    uiR.clear(container);

    const today = App.clock.todayIso();
    const weekKey = App.fitness.currentWeekKey(today);
    const slots = App.fitness.slotsOf(weekKey);
    const goal = App.domain.prefsFitnessGoal();
    const trained = App.fitness.trainedInWeek(today);

    const head = uiR.el('div.section-head', [
      uiR.el('div.section-title', { text: '健身计划' }),
      uiR.el('div.section-sub', { text: '本周 ' + trained + ' / ' + goal + ' 次' }),
      uiR.el('div.section-actions')
    ]);
    head.querySelector('.section-actions').appendChild(uiR.el('button.btn.btn-sm.btn-primary', {
      type: 'button', text: '临时记一次',
      onclick: function () { openRecordDialog({}, null, refresh); }
    }));
    container.appendChild(head);

    // 本周训练位
    const slotGrid = uiR.el('div.grid-2', { style: { marginBottom: '16px' } });
    slots.forEach(function (slot) {
      slotGrid.appendChild(renderSlotCard(slot, weekKey, refresh));
    });
    container.appendChild(slotGrid);

    // 8 周出勤格子
    const gridCard = uiR.el('div.card', { style: { marginBottom: '16px' } });
    gridCard.appendChild(uiR.el('div.section-title', { text: '最近 8 周出勤', style: { marginBottom: '10px' } }));
    const weeks = App.fitness.lastWeeks(today, 8);
    const rows = uiR.el('div', { style: { display: 'flex', gap: '10px', flexWrap: 'wrap' } });
    weeks.forEach(function (w) {
      const col = uiR.el('div', { style: { textAlign: 'center', minWidth: '46px' } });
      col.appendChild(uiR.el('div.tiny.muted', { text: w.start.slice(5) }));
      const cells = uiR.el('div', { style: { display: 'flex', gap: '3px', justifyContent: 'center', marginTop: '4px' } });
      w.cells.forEach(function (cell) {
        cells.appendChild(uiR.el('div', {
          title: cell.record ? (App.fitness.sportLabel(cell.record.sport) + ' ' + (cell.record.minutes || '—') + ' 分钟') : '这一格还没练',
          style: {
            width: '15px', height: '15px', borderRadius: '4px',
            background: cell.filled ? 'var(--accent)' : 'var(--line-2)',
            border: '1px solid ' + (cell.filled ? 'var(--accent)' : 'var(--line)')
          }
        }));
      });
      col.appendChild(cells);
      rows.appendChild(col);
    });
    gridCard.appendChild(rows);
    gridCard.appendChild(uiR.el('div.tiny.muted', {
      text: '每周两格，练过的是实心绿。',
      style: { marginTop: '8px' }
    }));
    container.appendChild(gridCard);

    // 打卡记录
    const recs = App.fitness.records().slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; });
    const listCard = uiR.el('div.card');
    listCard.appendChild(uiR.el('div.section-title', { text: '打卡记录', style: { marginBottom: '8px' } }));
    if (!recs.length) {
      listCard.appendChild(uiR.el('div.small.muted', { text: '还没打过卡。打完球或跑完步，点上面的「打卡」记一次。' }));
    } else {
      recs.slice(0, 20).forEach(function (r) {
        const row = uiR.el('div.list-item');
        row.appendChild(uiR.el('span.small', { text: r.date.slice(5), style: { width: '48px' } }));
        row.appendChild(uiR.el('span.chip', { text: App.fitness.sportLabel(r.sport) }));
        row.appendChild(uiR.el('span.small', { text: (r.minutes || '—') + ' 分钟' }));
        row.appendChild(uiR.el('span.chip', { text: App.fitness.intensityLabel(r.intensity) }));
        const main = uiR.el('span.small.muted', {
          text: [r.detail, r.feel].filter(Boolean).join(' · '),
          style: { flex: '1', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }
        });
        row.appendChild(main);

        const edit = uiR.el('button.icon-btn', {
          type: 'button', title: '编辑',
          onclick: function () { openRecordDialog({}, r, refresh); }
        });
        edit.appendChild(uiR.icon('edit'));
        edit.firstChild.style.width = '13px';
        edit.firstChild.style.height = '13px';
        row.appendChild(edit);

        const del = uiR.el('button.icon-btn', {
          type: 'button', title: '删除',
          onclick: function () {
            uiR.confirm({ title: '删除这次打卡？', text: '会进回收站，对应训练位回到未完成。', danger: true }).then(function (ok) {
              if (!ok) return;
              App.fitness.deleteRecord(r.id);
              uiR.toast('已删除');
              refresh();
            });
          }
        });
        del.appendChild(uiR.icon('trash'));
        del.firstChild.style.width = '13px';
        del.firstChild.style.height = '13px';
        row.appendChild(del);

        listCard.appendChild(row);
      });
    }
    container.appendChild(listCard);
  }

  return {
    title: '健身计划',
    render: render,
    onNew: function () { openRecordDialog({}, null, function () { App.app.refresh(); }); }
  };
})();