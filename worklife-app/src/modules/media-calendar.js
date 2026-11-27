/* 自媒体 4：发布日历（月视图） */
App.mediaCalendar = (function () {
  const ui = function () { return App.ui; };

  let viewMonth = null; // 'YYYY-MM-01'

  function monthOf(iso) { return iso.slice(0, 7) + '-01'; }

  function render(container, refresh) {
    const uiR = ui();
    const today = App.clock.todayIso();
    if (!viewMonth) viewMonth = monthOf(today);

    const media = App.store.read('media');
    const cards = (media.cards || []).filter(function (c) {
      return !c.deletedAt && c.column === 'published' && c.publishedAt;
    });

    const byDay = {};
    cards.forEach(function (c) {
      const day = String(c.publishedAt).slice(0, 10);
      if (!byDay[day]) byDay[day] = [];
      byDay[day].push(c);
    });

    const head = uiR.el('div.section-head', [
      uiR.el('div.section-title', { text: '发布日历' }),
      uiR.el('span.spacer'),
      uiR.el('button.btn.btn-sm', {
        type: 'button', text: '上一月',
        onclick: function () {
          const d = App.clock.parseIso(viewMonth);
          viewMonth = App.clock.isoDate(new Date(d.getFullYear(), d.getMonth() - 1, 1));
          refresh();
        }
      }),
      uiR.el('div.small', { text: viewMonth.slice(0, 7).replace('-', ' 年 ') + ' 月' }),
      uiR.el('button.btn.btn-sm', {
        type: 'button', text: '下一月',
        onclick: function () {
          const d = App.clock.parseIso(viewMonth);
          viewMonth = App.clock.isoDate(new Date(d.getFullYear(), d.getMonth() + 1, 1));
          refresh();
        }
      }),
      uiR.el('button.btn.btn-sm.btn-ghost', {
        type: 'button', text: '回到本月',
        onclick: function () { viewMonth = monthOf(today); refresh(); }
      })
    ]);
    container.appendChild(head);

    const weekStart = App.domain.prefsWeekStart();
    const weekdayOrder = weekStart === 0 ? [0, 1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5, 6, 0];
    const labelRow = uiR.el('div', {
      style: {
        display: 'grid',
        gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
        gap: '6px',
        marginBottom: '6px'
      }
    });
    weekdayOrder.forEach(function (d) {
      labelRow.appendChild(uiR.el('div.tiny.muted', {
        text: App.clock.WEEKDAY_CN[d],
        style: { textAlign: 'center', padding: '2px 0' }
      }));
    });
    container.appendChild(labelRow);

    const cells = App.clock.monthGrid(viewMonth, weekStart);
    const grid = uiR.el('div', {
      style: {
        display: 'grid',
        gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
        gap: '6px'
      }
    });

    cells.forEach(function (cell) {
      const dayCards = byDay[cell.iso] || [];
      const node = uiR.el('div', {
        style: {
          minHeight: '76px',
          border: '1px solid ' + (cell.iso === today ? 'var(--accent)' : 'var(--line)'),
          borderRadius: '8px',
          padding: '5px 6px',
          background: cell.inMonth ? 'var(--surface)' : 'var(--surface-2)',
          opacity: cell.inMonth ? '1' : '.55'
        }
      });
      node.appendChild(uiR.el('div.tiny' + (cell.iso === today ? '.mono' : ''), {
        text: String(cell.day),
        style: { color: cell.iso === today ? 'var(--accent)' : 'var(--ink-3)', fontWeight: cell.iso === today ? '700' : '400' }
      }));
      dayCards.slice(0, 3).forEach(function (c) {
        node.appendChild(uiR.el('div', {
          text: c.title,
          title: c.title + (c.platform ? ' · ' + c.platform : ''),
          style: {
            fontSize: '11.5px',
            marginTop: '3px',
            background: 'var(--accent-soft)',
            color: 'var(--accent)',
            borderRadius: '4px',
            padding: '1px 4px',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap'
          }
        }));
      });
      if (dayCards.length > 3) {
        node.appendChild(uiR.el('div.tiny.muted', { text: '还有 ' + (dayCards.length - 3) + ' 条' }));
      }
      grid.appendChild(node);
    });
    container.appendChild(grid);

    // 空档提示
    const onlineDays = cells.filter(function (c) { return c.inMonth && (byDay[c.iso] || []).length; }).length;
    const inMonthDays = cells.filter(function (c) { return c.inMonth; }).length;
    container.appendChild(uiR.el('div.tiny.muted', {
      text: '本月 ' + inMonthDays + ' 天里有 ' + onlineDays + ' 天发过内容。',
      style: { marginTop: '12px' }
    }));
  }

  return { render: render, _setMonth: function (m) { viewMonth = m; } };
})();