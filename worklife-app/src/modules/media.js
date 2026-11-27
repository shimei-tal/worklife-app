/* 自媒体：数据模型与操作（看板、发布、导入、日历都用它） */
window.App = window.App || {};
App.views = App.views || {};

App.media = (function () {
  const COLUMNS = [
    { key: 'idea', label: '选题池' },
    { key: 'writing', label: '写稿中' },
    { key: 'ready', label: '待发布' },
    { key: 'published', label: '已发布' }
  ];

  const FORMS = [
    { value: 'article', label: '图文' },
    { value: 'video', label: '短视频' }
  ];

  function formLabel(v) {
    const f = FORMS.filter(function (x) { return x.value === v; })[0];
    return f ? f.label : '图文';
  }

  function columnLabel(v) {
    const c = COLUMNS.filter(function (x) { return x.key === v; })[0];
    return c ? c.label : v;
  }

  function newCard(data) {
    const id = App.id.next('mc');
    App.store.update('media', function (d) {
      d.cards.push({
        id: id,
        title: data.title,
        platform: data.platform || '',
        form: data.form || 'article',
        column: data.column || 'idea',
        plannedDate: data.plannedDate || null,
        publishedAt: null,
        link: '',
        note: data.note || '',
        todayFlag: null,
        createdAt: App.clock.nowIsoString(),
        updatedAt: App.clock.nowIsoString(),
        deletedAt: null
      });
    });
    return id;
  }

  function updateCard(id, patch) {
    App.store.update('media', function (d) {
      (d.cards || []).forEach(function (c) {
        if (c.id !== id) return;
        Object.keys(patch).forEach(function (k) { c[k] = patch[k]; });
        c.updatedAt = App.clock.nowIsoString();
      });
    });
  }

  function deleteCard(id) {
    let removed = null;
    App.store.update('media', function (d) {
      const idx = (d.cards || []).findIndex(function (c) { return c.id === id; });
      if (idx >= 0) { removed = d.cards[idx]; d.cards.splice(idx, 1); }
    });
    if (removed) App.ui.softDelete('media', id, removed, removed.title);
    return !!removed;
  }

  /** 换列：拖入「已发布」时需要补填链接与时间 */
  function moveCard(id, targetColumn, callback) {
    if (targetColumn === 'published') {
      const card = (App.store.read('media').cards || []).filter(function (c) { return c.id === id; })[0];
      if (!card) return;
      if (card.column === 'published') { if (callback) callback(); return; }
      openPublishDialog(card, function () { if (callback) callback(); });
      return;
    }
    updateCard(id, { column: targetColumn });
    if (callback) callback();
  }

  function openPublishDialog(card, onDone) {
    const ui = App.ui;
    const linkInput = ui.el('input.input', { type: 'url', value: card.link || '', placeholder: 'https://' });
    const timeInput = ui.el('input.input', {
      type: 'datetime-local',
      value: card.publishedAt ? String(card.publishedAt).slice(0, 16) : new Date().toISOString().slice(0, 16)
    });
    const body = ui.el('div', [
      ui.el('div.small.muted', { text: '「' + card.title + '」要移到已发布了，补一下链接和时间。' }),
      ui.el('div', { style: { height: '10px' } }),
      ui.field('发布链接', linkInput),
      ui.field('实际发布时间', timeInput)
    ]);
    ui.modal({
      title: '标记为已发布',
      body: body,
      confirmText: '确认发布',
      cancelText: '不放这里了',
      onConfirm: function () {
        const link = linkInput.value.trim();
        if (!link) { ui.toast('请填发布链接'); linkInput.focus(); return false; }
        const time = timeInput.value ? new Date(timeInput.value).toISOString() : App.clock.nowIsoString();
        updateCard(card.id, { column: 'published', link: link, publishedAt: time });
        ui.toast('已标记发布');
        if (onDone) onDone();
      }
    });
  }

  return {
    COLUMNS: COLUMNS,
    FORMS: FORMS,
    formLabel: formLabel,
    columnLabel: columnLabel,
    newCard: newCard,
    updateCard: updateCard,
    deleteCard: deleteCard,
    moveCard: moveCard,
    openPublishDialog: openPublishDialog
  };
})();