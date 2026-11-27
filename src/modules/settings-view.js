/* 数据与设置界面 */
window.App = window.App || {};
App.views = App.views || {};

App.views.settings = (function () {
  const ui = function () { return App.ui; };

  let trashFilter = '';

  function downloadText(text, filename) {
    try {
      const blob = new Blob([text], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      setTimeout(function () {
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }, 200);
      return true;
    } catch (err) {
      console.error('[settings] 导出失败', err);
      return false;
    }
  }

  function openImportDialog(refresh) {
    const uiR = ui();
    const fileInput = uiR.el('input.input', { type: 'file', accept: '.json,application/json' });
    const textarea = uiR.el('textarea.textarea', {
      rows: 4,
      placeholder: '也可以直接粘贴备份文件的 JSON 内容'
    });
    const body = uiR.el('div', [
      uiR.el('div.small.muted', { text: '方式一：选一个之前导出的备份文件' }),
      uiR.el('div', { style: { height: '6px' } }),
      fileInput,
      uiR.el('div', { style: { height: '14px' } }),
      uiR.el('div.small.muted', { text: '方式二：粘贴备份内容' }),
      uiR.el('div', { style: { height: '6px' } }),
      textarea
    ]);

    let pickedText = '';

    fileInput.addEventListener('change', function () {
      const file = fileInput.files && fileInput.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = function () {
        pickedText = String(reader.result || '');
        uiR.toast('文件已读取，点下一步校验');
      };
      reader.onerror = function () { uiR.toast('文件读取失败'); };
      reader.readAsText(file, 'utf-8');
    });

    const handle = uiR.modal({
      title: '导入备份',
      body: body,
      confirmText: '校验并预览',
      onConfirm: function () {
        const text = pickedText || textarea.value;
        if (!text.trim()) { uiR.toast('请先选文件或粘贴内容'); return false; }
        const result = App.settings.parseImport(text);
        if (!result.ok) {
          uiR.toast(result.error);
          const banner = uiR.el('div.banner.banner-danger', { text: result.error, style: { marginTop: '10px' } });
          if (!body.querySelector('.banner-danger')) body.appendChild(banner);
          return false;
        }
        handle.close();
        openConfirmImportDialog(result, refresh);
      }
    });
  }

  function openConfirmImportDialog(parsed, refresh) {
    const uiR = ui();
    const table = uiR.el('table.tbl');
    const thead = uiR.el('tr');
    ['模块', '将要写入的条目数'].forEach(function (h) { thead.appendChild(uiR.el('th', { text: h })); });
    table.appendChild(uiR.el('thead', [thead]));
    const tbody = uiR.el('tbody');
    parsed.preview.forEach(function (p) {
      const tr = uiR.el('tr');
      tr.appendChild(uiR.el('td', { text: p.label }));
      tr.appendChild(uiR.el('td', { text: String(p.count) }));
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);

    const body = uiR.el('div', [
      uiR.el('div.banner.banner-warn', {
        text: '导入会用备份内容覆盖当前全部数据。覆盖前会自动存一份当前快照，万一后悔还可以回来。'
      }),
      table
    ]);

    uiR.modal({
      title: '确认导入（备份版本 v' + parsed.version + '）',
      body: body,
      wide: true,
      confirmText: '覆盖并导入',
      danger: true,
      onConfirm: function () {
        const r = App.settings.applyImport(parsed.payload);
        if (!r.ok) {
          uiR.toast(r.error);
          console.error('[settings] 导入失败', r.error);
          return false;
        }
        uiR.toast('已导入');
        App.app.refresh();
      }
    });
  }

  function renderOverview(container) {
    const uiR = ui();
    const ov = App.settings.dataOverview();
    const card = uiR.el('div.card', { style: { marginBottom: '16px' } });
    card.appendChild(uiR.el('div.section-title', { text: '数据概况', style: { marginBottom: '10px' } }));

    const grid = uiR.el('div.grid-4');
    App.schema.MODULES.forEach(function (m) {
      if (m === 'prefs') return;
      const info = ov.modules[m];
      const box = uiR.el('div', {
        style: { background: 'var(--surface-2)', borderRadius: '8px', padding: '9px 11px' }
      });
      box.appendChild(uiR.el('div.tiny.muted', { text: info.label }));
      box.appendChild(uiR.el('div', { text: String(info.count), style: { fontSize: '18px', fontWeight: '650' } }));
      grid.appendChild(box);
    });
    card.appendChild(grid);

    const meta = uiR.el('div.tiny.muted', { style: { marginTop: '12px', lineHeight: '1.8' } });
    meta.appendChild(uiR.el('div', {
      text: '最近修改：' + (ov.lastModified ? String(ov.lastModified).slice(0, 19).replace('T', ' ') : '还没有修改过')
    }));
    meta.appendChild(uiR.el('div', {
      text: '最近导出：' + (ov.lastExportAt ? String(ov.lastExportAt).slice(0, 19).replace('T', ' ') : '还没有导出过')
    }));
    meta.appendChild(uiR.el('div', { text: '回收站里：' + ov.trashCount + ' 条' }));
    meta.appendChild(uiR.el('div', { text: '占用空间：约 ' + Math.round(ov.usageBytes / 1024) + ' KB' }));
    meta.appendChild(uiR.el('div', { text: '自动快照：' + ov.snapshots.length + ' 份' }));
    card.appendChild(meta);
    container.appendChild(card);
  }

  function renderBackup(container, refresh) {
    const uiR = ui();
    const card = uiR.el('div.card', { style: { marginBottom: '16px' } });
    card.appendChild(uiR.el('div.section-title', { text: '备份与恢复', style: { marginBottom: '6px' } }));

    const warn = uiR.el('div.banner.banner-warn', {
      style: { marginBottom: '12px' }
    });
    warn.appendChild(uiR.el('span', {
      text: '数据存在这台电脑的浏览器里。清理浏览器缓存、换用别的浏览器、开无痕模式或重装系统，都会读不到原来的数据。定期点一次「导出全部数据」是唯一的保险。'
    }));
    card.appendChild(warn);

    const row = uiR.el('div.row-wrap');
    row.appendChild(uiR.el('button.btn.btn-primary', {
      type: 'button',
      text: '导出全部数据',
      onclick: function () {
        const text = App.settings.exportText();
        const name = App.settings.exportFileName();
        const ok = downloadText(text, name);
        if (!ok) { uiR.toast('导出失败，请换个浏览器再试'); return; }
        App.settings.markExported();
        uiR.toast('已导出 ' + name);
        refresh();
      }
    }));
    row.appendChild(uiR.el('button.btn', {
      type: 'button',
      text: '导入备份',
      onclick: function () { openImportDialog(refresh); }
    }));
    card.appendChild(row);

    // 快照
    const ov = App.settings.dataOverview();
    if (ov.snapshots.length) {
      const snapWrap = uiR.el('div', { style: { marginTop: '14px' } });
      snapWrap.appendChild(uiR.el('div.tiny.muted', { text: '自动快照（可以回退到之前的状态）' }));
      ov.snapshots.forEach(function (s) {
        const r = uiR.el('div.list-item', [
          uiR.el('span.small', { text: String(s.takenAt).slice(0, 19).replace('T', ' ') })
        ]);
        r.appendChild(uiR.el('span.spacer'));
        r.appendChild(uiR.el('button.btn.btn-sm', {
          type: 'button', text: '恢复到这份',
          onclick: function () {
            uiR.confirm({ title: '恢复到这份快照？', text: '当前数据会先自动存一份快照。', danger: true }).then(function (ok) {
              if (!ok) return;
              const res = App.store.restoreSnapshot(s.index);
              if (!res.ok) { uiR.toast(res.error); return; }
              uiR.toast('已恢复');
              App.app.refresh();
            });
          }
        }));
        snapWrap.appendChild(r);
      });
      card.appendChild(snapWrap);
    }

    container.appendChild(card);
  }

  function renderTrash(container, refresh) {
    const uiR = ui();
    const card = uiR.el('div.card', { style: { marginBottom: '16px' } });
    const head = uiR.el('div.section-head', [
      uiR.el('div.section-title', { text: '回收站' }),
      uiR.el('div.section-sub', { text: App.settings.trashItems().length + ' 条' }),
      uiR.el('div.section-actions')
    ]);
    const filterOpts = [{ value: '', label: '全部模块' }].concat(
      App.schema.MODULES.map(function (m) {
        return { value: m, label: App.schema.MODULE_LABEL[m] };
      })
    );
    head.querySelector('.section-actions').appendChild(uiR.select(filterOpts, trashFilter, function (v) {
      trashFilter = v;
      refresh();
    }, { style: { width: '130px', padding: '3px 8px', fontSize: '12.5px' } }));
    if (App.settings.trashItems().length) {
      head.querySelector('.section-actions').appendChild(uiR.el('button.btn.btn-sm', {
        type: 'button', text: '清空回收站',
        onclick: function () {
          uiR.confirm({ title: '清空回收站？', text: '清空后这些条目就找不回来了。', danger: true }).then(function (ok) {
            if (!ok) return;
            const n = App.settings.emptyTrash();
            uiR.toast('已清空 ' + n + ' 条');
            refresh();
          });
        }
      }));
    }
    card.appendChild(head);

    const items = App.settings.trashItems(trashFilter);
    if (!items.length) {
      card.appendChild(uiR.el('div.small.muted', { text: '回收站是空的。' }));
    } else {
      items.slice(0, 50).forEach(function (t) {
        const row = uiR.el('div.list-item', { style: { alignItems: 'flex-start' } });
        const main = uiR.el('div', { style: { flex: '1', minWidth: '0' } });
        main.appendChild(uiR.el('div.small', {
          text: t.label || (t.item && t.item.title) || (t.item && t.item.name) || '（无标题）',
          style: { wordBreak: 'break-word' }
        }));
        main.appendChild(uiR.el('div.tiny.muted', {
          text: (App.schema.MODULE_LABEL[t.module] || t.module) + ' · 删除于 ' + String(t.deletedAt).slice(0, 16).replace('T', ' ')
        }));
        row.appendChild(main);
        row.appendChild(uiR.el('button.btn.btn-sm', {
          type: 'button', text: '恢复',
          onclick: function () {
            const r = App.settings.restoreTrash(t.trashId);
            if (!r.ok) { uiR.toast(r.error); return; }
            uiR.toast('已恢复');
            refresh();
          }
        }));
        row.appendChild(uiR.el('button.btn.btn-sm.btn-danger', {
          type: 'button', text: '彻底删除',
          onclick: function () {
            uiR.confirm({ title: '彻底删除？', text: '这条就再也找不回来了。', danger: true }).then(function (ok) {
              if (!ok) return;
              App.settings.purgeTrash(t.trashId);
              uiR.toast('已彻底删除');
              refresh();
            });
          }
        }));
        card.appendChild(row);
      });
    }
    container.appendChild(card);
  }

  function renderPrefs(container, refresh) {
    const uiR = ui();
    const prefs = App.settings.getPrefs();
    const card = uiR.el('div.card');
    card.appendChild(uiR.el('div.section-title', { text: '偏好', style: { marginBottom: '10px' } }));

    card.appendChild(uiR.field('一周从哪天开始',
      uiR.select([{ value: '1', label: '周一' }, { value: '0', label: '周日' }], String(prefs.weekStart), function (v) {
        const r = App.settings.setPrefs({ weekStart: Number(v) });
        if (!r.ok) { uiR.toast(r.error); return; }
        uiR.toast('已保存');
        App.app.refresh();
      })
    ));

    const goalInput = uiR.el('input.input', { type: 'number', min: '1', max: '14', value: String(prefs.fitnessGoal) });
    goalInput.addEventListener('change', function () {
      const r = App.settings.setPrefs({ fitnessGoal: Number(goalInput.value) });
      if (!r.ok) { uiR.toast(r.error); return; }
      uiR.toast('已保存');
      refresh();
    });
    card.appendChild(uiR.field('健身每周目标次数', goalInput, '首页和健身模块的「本周 n / 目标」用的就是这个数'));

    card.appendChild(uiR.field('今日计划默认排序',
      uiR.select([
        { value: 'time', label: '按时间点' },
        { value: 'manual', label: '按添加顺序' }
      ], prefs.defaultSort, function (v) {
        const r = App.settings.setPrefs({ defaultSort: v });
        if (!r.ok) { uiR.toast(r.error); return; }
        uiR.toast('已保存');
      })
    ));

    container.appendChild(card);
  }

  function render(container) {
    const uiR = ui();
    const refresh = function () { render(container); };
    uiR.clear(container);

    const head = uiR.el('div.section-head', [
      uiR.el('div.section-title', { text: '数据与设置' }),
      uiR.el('div.section-sub', { text: '所有数据都在本机，不上传任何地方' })
    ]);
    container.appendChild(head);

    renderOverview(container);
    renderBackup(container, refresh);
    renderTrash(container, refresh);
    renderPrefs(container, refresh);
  }

  return {
    title: '数据与设置',
    render: render,
    onNew: function () { App.ui.toast('这个模块不需要新建条目'); }
  };
})();