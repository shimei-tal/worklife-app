/* 自媒体 3：数据面板（导入 + 环比 + 排行） */
App.mediaData = (function () {
  const ui = function () { return App.ui; };

  const FIELD_LABEL = {
    workName: '作品名',
    date: '日期',
    platform: '平台',
    views: '播放量',
    fans: '新增粉丝',
    likes: '点赞',
    comments: '评论',
    saves: '收藏'
  };

  const FIELD_ORDER = ['workName', 'date', 'platform', 'views', 'fans', 'likes', 'comments', 'saves'];

  /** 把一批新记录写入存储 */
  function importRecords(rows, mode, existing) {
    const batchId = App.id.next('bd');
    const now = App.clock.nowIsoString();
    const incomingIds = {};
    const fresh = rows.map(function (r) {
      const id = App.id.next('md');
      incomingIds[App.table.keyOf(r)] = id;
      return {
        id: id,
        workName: r.workName,
        date: r.date,
        platform: r.platform,
        views: r.views || 0,
        fans: r.fans || 0,
        likes: r.likes || 0,
        comments: r.comments || 0,
        saves: r.saves || 0,
        batchId: batchId,
        createdAt: now,
        updatedAt: now,
        deletedAt: null
      };
    });

    App.store.update('media', function (d) {
      if (!d.records) d.records = [];
      if (!d.batches) d.batches = [];
      if (mode === 'overwrite') {
        // 覆盖：删掉同 key 的旧记录，再插入新的
        d.records = d.records.filter(function (old) { return !(App.table.keyOf(old) in incomingIds); });
      }
      d.records = d.records.concat(fresh);
      d.batches.push({
        id: batchId,
        importedAt: now,
        rowCount: fresh.length,
        source: 'paste',
        skipped: 0,
        overwritten: mode === 'overwrite' ? (existing || 0) : 0
      });
    });

    return { batchId: batchId, inserted: fresh.length };
  }

  function openImportDialog(refresh) {
    const uiR = ui();
    const textarea = uiR.el('textarea.textarea', {
      rows: 6,
      placeholder: '从平台后台复制表格，直接粘贴到这里。第一行是表头，例如：作品名\t日期\t播放量\t点赞'
    });
    const fileInput = uiR.el('input.input', { type: 'file', accept: '.csv,.txt,text/csv' });

    const step1 = uiR.el('div', [
      uiR.el('div.small.muted', { text: '方式一：粘贴表格（制表符或逗号分隔都行）' }),
      uiR.el('div', { style: { height: '6px' } }),
      textarea,
      uiR.el('div', { style: { height: '14px' } }),
      uiR.el('div.small.muted', { text: '方式二：选一个 CSV 文件（只在本机读取，不会上传）' }),
      uiR.el('div', { style: { height: '6px' } }),
      fileInput
    ]);

    let parsedRows = null;

    fileInput.addEventListener('change', function () {
      const file = fileInput.files && fileInput.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = function () {
        textarea.value = String(reader.result || '');
        uiR.toast('已读取文件，点下一步预览');
      };
      reader.onerror = function () { uiR.toast('文件读取失败'); };
      reader.readAsText(file, 'utf-8');
    });

    const modal = uiR.modal({
      title: '导入作品数据',
      body: step1,
      confirmText: '下一步：确认列',
      onConfirm: function () {
        const rows = App.table.parseText(textarea.value);
        if (rows.length < 2) { uiR.toast('至少需要一行表头和一行数据'); return false; }
        parsedRows = rows;
        modal.close();
        openMappingDialog(rows, refresh);
      }
    });
  }

  function openMappingDialog(rows, refresh) {
    const uiR = ui();
    const header = rows[0];
    const guess = App.table.guessMapping(header);
    const selects = {};

    const mapTable = uiR.el('table.tbl');
    const thead = uiR.el('thead');
    const htr = uiR.el('tr');
    htr.appendChild(uiR.el('th', { text: '字段' }));
    htr.appendChild(uiR.el('th', { text: '对应列' }));
    htr.appendChild(uiR.el('th', { text: '样例值' }));
    thead.appendChild(htr);
    mapTable.appendChild(thead);

    const tbody = uiR.el('tbody');
    const sample = rows[1] || [];
    FIELD_ORDER.forEach(function (field) {
      const tr = uiR.el('tr');
      const required = App.table.REQUIRED.indexOf(field) >= 0;
      tr.appendChild(uiR.el('td', { text: FIELD_LABEL[field] + (required ? ' *' : '') }));

      const opts = [{ value: '', label: '不导入' }].concat(
        header.map(function (h, i) { return { value: String(i), label: h || ('第 ' + (i + 1) + ' 列') }; })
      );
      const sel = uiR.select(opts, guess[field] === undefined ? '' : String(guess[field]));
      selects[field] = sel;
      const td = uiR.el('td');
      td.appendChild(sel);
      tr.appendChild(td);

      const idx = guess[field];
      tr.appendChild(uiR.el('td.tiny.muted', { text: idx === undefined ? '—' : String(sample[idx] === undefined ? '' : sample[idx]) }));
      tbody.appendChild(tr);
    });
    mapTable.appendChild(tbody);

    const body = uiR.el('div', [
      uiR.el('div.small.muted', { text: '确认一下每列对应什么。带 * 的是必填。' }),
      uiR.el('div', { style: { height: '10px' } }),
      mapTable
    ]);

    uiR.modal({
      title: '确认列对应关系',
      body: body,
      wide: true,
      confirmText: '预览导入结果',
      onConfirm: function () {
        const mapping = {};
        Object.keys(selects).forEach(function (field) {
          const v = selects[field].value;
          if (v !== '') mapping[field] = Number(v);
        });
        const check = App.table.validateMapping(mapping);
        if (!check.ok) {
          uiR.toast('还差必填字段：' + check.missing.map(function (f) { return FIELD_LABEL[f]; }).join('、'));
          return false;
        }
        const records = App.table.mapRows(rows, mapping, true);
        if (!records.length) { uiR.toast('没有解析到有效数据行'); return false; }
        openPreviewDialog(records, refresh);
      }
    });
  }

  function openPreviewDialog(records, refresh) {
    const uiR = ui();
    const media = App.store.read('media');
    const existing = (media.records || []).filter(function (r) { return !r.deletedAt; });
    const result = App.table.dedupe(records, existing);

    const table = uiR.el('table.tbl');
    const thead = uiR.el('tr');
    ['作品名', '日期', '平台', '播放量', '状态'].forEach(function (h) { thead.appendChild(uiR.el('th', { text: h })); });
    table.appendChild(uiR.el('thead', [thead]));
    const tbody = uiR.el('tbody');
    records.slice(0, 20).forEach(function (r) {
      const isDup = result.duplicates.indexOf(r) >= 0;
      const tr = uiR.el('tr');
      tr.appendChild(uiR.el('td', { text: r.workName || '(空)' }));
      tr.appendChild(uiR.el('td', { text: r.date || '' }));
      tr.appendChild(uiR.el('td', { text: r.platform || '' }));
      tr.appendChild(uiR.el('td', { text: String(r.views || 0) }));
      tr.appendChild(uiR.el('td', isDup
        ? uiR.el('span.chip.chip-warn', { text: '重复' })
        : uiR.el('span.chip.chip-accent', { text: '新增' })));
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);

    const summary = uiR.el('div.row-wrap', { style: { marginBottom: '10px' } }, [
      uiR.el('span.chip.chip-accent', { text: '新增 ' + result.fresh.length + ' 条' }),
      uiR.el('span.chip.chip-warn', { text: '重复 ' + result.duplicates.length + ' 条' })
    ]);

    const modeWrap = uiR.el('div');
    let mode = 'skip';
    if (result.duplicates.length) {
      const skipRadio = uiR.el('input', { type: 'radio', name: 'dupMode', checked: true });
      const overRadio = uiR.el('input', { type: 'radio', name: 'dupMode' });
      skipRadio.addEventListener('change', function () { mode = 'skip'; });
      overRadio.addEventListener('change', function () { mode = 'overwrite'; });
      modeWrap.appendChild(uiR.el('div.row', [skipRadio, uiR.el('label', { text: '重复的跳过，不写入' })]));
      modeWrap.appendChild(uiR.el('div.row', [overRadio, uiR.el('label', { text: '重复的用新数据覆盖旧的' })]));
    }

    const body = uiR.el('div', [
      summary,
      uiR.el('div', { style: { maxHeight: '300px', overflowY: 'auto', border: '1px solid var(--line)', borderRadius: '8px' } }, [table]),
      uiR.el('div', { style: { height: '12px' } }),
      modeWrap
    ]);

    uiR.modal({
      title: '确认导入（共 ' + records.length + ' 行）',
      body: body,
      wide: true,
      confirmText: '确认导入',
      onConfirm: function () {
        const toWrite = mode === 'overwrite' ? records : result.fresh;
        if (!toWrite.length) { uiR.toast('没有需要写入的新数据'); return false; }
        const r = importRecords(toWrite, mode === 'overwrite' ? 'overwrite' : 'append', result.duplicates.length);
        uiR.toast('已导入 ' + r.inserted + ' 条');
        if (refresh) refresh();
      }
    });
  }

  function compareChip(cmp) {
    const positive = cmp.current > cmp.previous;
    const cls = cmp.current === cmp.previous ? 'chip' : (positive ? 'chip-accent' : 'chip-danger');
    return App.ui.el('span.' + cls, { text: cmp.text });
  }

  function statCard(label, currentText, cmp) {
    const uiR = ui();
    const card = uiR.el('div.card');
    card.appendChild(uiR.el('div.tiny.muted', { text: label }));
    card.appendChild(uiR.el('div', {
      text: currentText,
      style: { fontSize: '20px', fontWeight: '660', margin: '4px 0 3px' }
    }));
    if (cmp) {
      const row = uiR.el('div.row', [
        compareChip(cmp),
        uiR.el('span.tiny.muted', { text: '上期 ' + App.ui.fmtNum(cmp.previous) })
      ]);
      card.appendChild(row);
    }
    return card;
  }

  function render(container, refresh) {
    const uiR = ui();
    const media = App.store.read('media');
    const records = (media.records || []).filter(function (r) { return !r.deletedAt; });
    const today = App.clock.todayIso();
    const week = App.domain.weekRange(today);
    const month = App.domain.monthRange(today);

    // 顶部操作
    const bar = uiR.el('div.section-head', [
      uiR.el('div.section-title', { text: '数据面板' }),
      uiR.el('div.section-sub', { text: '共 ' + records.length + ' 条记录' }),
      uiR.el('div.section-actions')
    ]);
    bar.querySelector('.section-actions').appendChild(uiR.el('button.btn.btn-sm.btn-primary', {
      type: 'button', text: '导入数据', onclick: function () { openImportDialog(refresh); }
    }));
    container.appendChild(bar);

    if (!records.length) {
      container.appendChild(uiR.empty({
        icon: 'chart',
        title: '还没有作品数据',
        hint: '从平台后台复制表格粘贴进来，或选一个 CSV 文件。',
        actionText: '导入数据',
        onAction: function () { openImportDialog(refresh); }
      }));
      return;
    }

    // 本周 / 本月统计
    const weekRec = App.table.inRange(records, week.start, week.end);
    const lastWeekRec = App.table.inRange(records, App.clock.addDays(week.start, -7), week.start);
    const monthRec = App.table.inRange(records, month.start, month.end);
    const lastMonthStart = App.clock.startOfMonth(App.clock.addDays(month.start, -1));
    const lastMonthRec = App.table.inRange(records, lastMonthStart, month.start);

    const weekViews = App.table.sumOf(weekRec, 'views');
    const lastWeekViews = App.table.sumOf(lastWeekRec, 'views');
    const weekFans = App.table.sumOf(weekRec, 'fans');
    const lastWeekFans = App.table.sumOf(lastWeekRec, 'fans');
    const weekEr = App.table.engagementRate(weekRec);
    const lastWeekEr = App.table.engagementRate(lastWeekRec);

    const monthViews = App.table.sumOf(monthRec, 'views');
    const lastMonthViews = App.table.sumOf(lastMonthRec, 'views');
    const monthFans = App.table.sumOf(monthRec, 'fans');
    const lastMonthFans = App.table.sumOf(lastMonthRec, 'fans');
    const monthEr = App.table.engagementRate(monthRec);
    const lastMonthEr = App.table.engagementRate(lastMonthRec);

    const pctText = function (cur, prev) {
      if (!prev) return '—';
      const p = ((cur - prev) / prev) * 100;
      return (p > 0 ? '+' : '') + p.toFixed(1) + '%';
    };

    const weekGrid = uiR.el('div.grid-3', { style: { marginBottom: '14px' } }, [
      statCard('本周播放', App.ui.fmtNum(weekViews), App.table.compare(weekViews, lastWeekViews)),
      statCard('本周涨粉', App.ui.fmtNum(weekFans), App.table.compare(weekFans, lastWeekFans)),
      statCard('本周互动率', (weekEr * 100).toFixed(1) + '%', {
        current: Math.round(weekEr * 1000),
        previous: Math.round(lastWeekEr * 1000),
        text: pctText(weekEr, lastWeekEr)
      })
    ]);
    container.appendChild(weekGrid);

    const monthGrid = uiR.el('div.grid-3', { style: { marginBottom: '18px' } }, [
      statCard('本月播放', App.ui.fmtNum(monthViews), App.table.compare(monthViews, lastMonthViews)),
      statCard('本月涨粉', App.ui.fmtNum(monthFans), App.table.compare(monthFans, lastMonthFans)),
      statCard('本月互动率', (monthEr * 100).toFixed(1) + '%', {
        current: Math.round(monthEr * 1000),
        previous: Math.round(lastMonthEr * 1000),
        text: pctText(monthEr, lastMonthEr)
      })
    ]);
    container.appendChild(monthGrid);

    // 作品排行
    const rankCard = uiR.el('div.card');
    rankCard.appendChild(uiR.el('div.section-title', { text: '作品排行（按播放量）', style: { marginBottom: '10px' } }));
    const rank = App.table.ranking(records, 'views', 10);
    const maxViews = (rank[0] && Number(rank[0].views)) || 1;
    rank.forEach(function (r, idx) {
      const row = uiR.el('div', { style: { marginBottom: '9px' } });
      row.appendChild(uiR.el('div.row', [
        uiR.el('span.tiny.muted', { text: String(idx + 1), style: { width: '16px' } }),
        uiR.el('span', { text: r.workName, style: { flex: '1', wordBreak: 'break-word' } }),
        uiR.el('span.tiny.mono', { text: App.ui.fmtNum(r.views) })
      ]));
      const barBg = uiR.el('div', {
        style: { height: '5px', background: 'var(--line-2)', borderRadius: '3px', marginTop: '4px', marginLeft: '16px' }
      });
      barBg.appendChild(uiR.el('div', {
        style: {
          width: Math.max(2, Math.round((Number(r.views) || 0) / maxViews * 100)) + '%',
          height: '100%', background: 'var(--accent)', borderRadius: '3px'
        }
      }));
      row.appendChild(barBg);
      rankCard.appendChild(row);
    });
    container.appendChild(rankCard);

    // 导入批次
    const batches = (media.batches || []).slice().reverse().slice(0, 5);
    if (batches.length) {
      const card = uiR.el('div.card', { style: { marginTop: '14px' } });
      card.appendChild(uiR.el('div.section-title', { text: '最近的导入', style: { marginBottom: '8px' } }));
      batches.forEach(function (b) {
        card.appendChild(uiR.el('div.list-item', [
          uiR.el('span.tiny.muted', { text: String(b.importedAt).slice(0, 16).replace('T', ' ') }),
          uiR.el('span.spacer'),
          uiR.el('span.small', { text: b.rowCount + ' 条' })
        ]));
      });
      container.appendChild(card);
    }
  }

  return {
    render: render,
    importRecords: importRecords,
    openImportDialog: openImportDialog,
    FIELD_LABEL: FIELD_LABEL,
    FIELD_ORDER: FIELD_ORDER
  };
})();