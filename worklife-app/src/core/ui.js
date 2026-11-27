/* 通用 UI：DOM 构造、弹层、就地编辑、Toast、确认框、空状态、软删除入口 */
window.App = window.App || {};

App.ui = (function () {
  /**
   * 轻量 DOM 构造器
   * el('div.card', {onclick: fn}, [child, '文本'])
   */
  function el(tag, attrs, children) {
    let tagName = 'div';
    const classes = [];
    const parts = String(tag).split('.');
    tagName = parts[0] || 'div';
    for (let i = 1; i < parts.length; i++) if (parts[i]) classes.push(parts[i]);
    const node = document.createElement(tagName);
    if (classes.length) node.className = classes.join(' ');

    if (attrs && typeof attrs === 'object' && !Array.isArray(attrs) && !(attrs instanceof Node)) {
      Object.keys(attrs).forEach(function (key) {
        const val = attrs[key];
        if (val === null || val === undefined || val === false) return;
        if (key === 'class' || key === 'className') {
          node.className = (node.className ? node.className + ' ' : '') + val;
        } else if (key === 'text') {
          node.textContent = String(val);
        } else if (key === 'html') {
          node.innerHTML = val;
        } else if (key === 'style' && typeof val === 'object') {
          Object.keys(val).forEach(function (s) { node.style[s] = val[s]; });
        } else if (key === 'dataset' && typeof val === 'object') {
          Object.keys(val).forEach(function (d) { node.dataset[d] = val[d]; });
        } else if (key.slice(0, 2) === 'on' && typeof val === 'function') {
          node.addEventListener(key.slice(2).toLowerCase(), val);
        } else if (key in node && key !== 'list' && typeof val !== 'object') {
          try { node[key] = val; } catch (err) { node.setAttribute(key, val); }
        } else {
          node.setAttribute(key, val);
        }
      });
    } else if (attrs !== undefined && attrs !== null) {
      children = attrs;
    }

    appendChildren(node, children);
    return node;
  }

  function appendChildren(node, children) {
    if (children === undefined || children === null) return;
    if (Array.isArray(children)) {
      children.forEach(function (c) { appendChildren(node, c); });
    } else if (children instanceof Node) {
      node.appendChild(children);
    } else {
      node.appendChild(document.createTextNode(String(children)));
    }
  }

  function clear(node) {
    while (node && node.firstChild) node.removeChild(node.firstChild);
  }

  function icon(name, cls) {
    const span = document.createElement('span');
    span.className = 'ico' + (cls ? ' ' + cls : '');
    span.innerHTML = (App.icons && App.icons[name]) || '';
    const svg = span.querySelector('svg');
    if (svg) { svg.style.width = '100%'; svg.style.height = '100%'; svg.style.display = 'block'; }
    return span;
  }

  /* ---------- Toast ---------- */
  let toastTimer = null;
  function toast(text) {
    const node = document.getElementById('save-toast');
    if (!node) return;
    node.textContent = text || '已保存';
    node.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { node.classList.remove('show'); }, 1200);
  }

  /* ---------- 弹层 ---------- */
  let openModals = [];

  /**
   * modal({ title, body, confirmText, cancelText, danger, wide, onConfirm, hideFoot })
   * 返回 { close }
   */
  function modal(options) {
    const opts = options || {};
    const root = document.getElementById('modal-root') || document.body;
    const previousFocus = document.activeElement;

    const mask = el('div.modal-mask');
    const box = el('div.modal' + (opts.wide ? '.wide' : ''));

    const head = el('div.modal-head', [opts.title || '']);
    const closeBtn = el('button.icon-btn.close', { type: 'button', title: '关闭（Esc）', onclick: function () { close(); } });
    closeBtn.appendChild(icon('close'));
    closeBtn.firstChild.style.width = '15px';
    closeBtn.firstChild.style.height = '15px';
    head.appendChild(closeBtn);

    const body = el('div.modal-body');
    if (opts.body) body.appendChild(opts.body);

    box.appendChild(head);
    box.appendChild(body);

    let foot = null;
    if (!opts.hideFoot) {
      foot = el('div.modal-foot');
      const cancel = el('button.btn', {
        type: 'button',
        text: opts.cancelText || '取消',
        onclick: function () { close(); }
      });
      foot.appendChild(cancel);
      if (opts.confirmText !== null) {
        const confirm = el('button.btn.btn-primary' + (opts.danger ? '.btn-danger' : ''), {
          type: 'button',
          text: opts.confirmText || '确定',
          onclick: function () {
            if (typeof opts.onConfirm === 'function') {
              const result = opts.onConfirm(close);
              if (result === false) return;
            }
            close();
          }
        });
        foot.appendChild(confirm);
      }
      box.appendChild(foot);
    }

    mask.appendChild(box);
    root.appendChild(mask);

    function onMaskClick(e) { if (e.target === mask) close(); }
    function onKey(e) {
      if (e.key === 'Escape') { e.stopPropagation(); close(); }
    }
    mask.addEventListener('mousedown', onMaskClick);
    document.addEventListener('keydown', onKey, true);

    function close() {
      if (!mask.parentNode) return;
      document.removeEventListener('keydown', onKey, true);
      mask.parentNode.removeChild(mask);
      openModals = openModals.filter(function (m) { return m !== handle; });
      if (previousFocus && typeof previousFocus.focus === 'function') {
        try { previousFocus.focus(); } catch (err) { /* ignore */ }
      }
      if (opts.onClose) opts.onClose();
    }

    const handle = { close: close, body: body, mask: mask, box: box };
    openModals.push(handle);

    const focusTarget = body.querySelector('input, textarea, select');
    if (focusTarget) setTimeout(function () { focusTarget.focus(); }, 20);

    return handle;
  }

  function closeTopModal() {
    const top = openModals[openModals.length - 1];
    if (top) top.close();
    return !!top;
  }

  function hasModal() { return openModals.length > 0; }

  /** 确认框：返回 Promise<boolean> */
  function confirm(options) {
    const opts = typeof options === 'string' ? { text: options } : (options || {});
    return new Promise(function (resolve) {
      let settled = false;
      const finish = function (val) { if (!settled) { settled = true; resolve(val); } };
      modal({
        title: opts.title || '请确认',
        body: el('div', { text: opts.text || '' }),
        confirmText: opts.confirmText || '确定',
        cancelText: opts.cancelText || '取消',
        danger: !!opts.danger,
        confirmOnEnter: false,
        onConfirm: function () { finish(true); },
        onClose: function () { finish(false); }
      });
    });
  }

  /** 输入框弹层：返回 Promise<string|null> */
  function prompt(options) {
    const opts = options || {};
    return new Promise(function (resolve) {
      let settled = false;
      const finish = function (val) { if (!settled) { settled = true; resolve(val); } };
      const input = el('input.input', {
        type: 'text',
        value: opts.value || '',
        placeholder: opts.placeholder || ''
      });
      if (opts.multiline) {
        const ta = el('textarea.textarea', { rows: 4, value: opts.value || '', placeholder: opts.placeholder || '' });
        const wrap = el('div', [opts.label ? el('div.field', [el('label', opts.label), ta]) : ta]);
        const m = modal({
          title: opts.title || '输入',
          body: wrap,
          confirmText: opts.confirmText || '保存',
          onConfirm: function () { finish(ta.value.trim() || null); },
          onClose: function () { finish(null); }
        });
        setTimeout(function () { ta.focus(); }, 20);
        return m;
      }
      const wrap = el('div', [opts.label ? el('div.field', [el('label', opts.label), input]) : input]);
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); finish(input.value.trim() || null); }
      });
      modal({
        title: opts.title || '输入',
        body: wrap,
        confirmText: opts.confirmText || '保存',
        onConfirm: function () { finish(input.value.trim() || null); },
        onClose: function () { finish(null); }
      });
    });
  }

  /* ---------- 表单字段 ---------- */
  function field(label, control, hint) {
    const wrap = el('div.field');
    if (label) wrap.appendChild(el('label', { text: label }));
    wrap.appendChild(control);
    if (hint) wrap.appendChild(el('div.tiny.muted', { text: hint }));
    return wrap;
  }

  function select(options, value, onChange, attrs) {
    const sel = el('select.select', Object.assign({}, attrs || {}));
    options.forEach(function (opt) {
      const o = document.createElement('option');
      o.value = opt.value;
      o.textContent = opt.label;
      if (String(opt.value) === String(value)) o.selected = true;
      sel.appendChild(o);
    });
    if (onChange) sel.addEventListener('change', function () { onChange(sel.value); });
    return sel;
  }

  /* ---------- 就地编辑 ---------- */
  /**
   * inlineField(container, { value, placeholder, type, onSave, multiline })
   * 失焦保存，Enter 提交（多行为 Ctrl+Enter），Esc 撤销
   */
  function inlineField(container, options) {
    const opts = options || {};
    const original = opts.value === null || opts.value === undefined ? '' : String(opts.value);
    let editing = false;
    let current = original;

    function renderDisplay() {
      clear(container);
      editing = false;
      const text = current || '';
      const disp = el('div', {
        class: 'inline-display' + (text ? '' : ' muted'),
        text: text || (opts.placeholder || '点击填写'),
        tabindex: '0',
        style: {
          padding: '3px 6px',
          margin: '-3px -6px',
          borderRadius: '6px',
          cursor: 'text',
          minHeight: '22px',
          whiteSpace: 'pre-wrap',
          wordBreak: 'break-word'
        }
      });
      disp.addEventListener('click', startEdit);
      disp.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); startEdit(); }
      });
      container.appendChild(disp);
    }

    function startEdit() {
      if (editing) return;
      editing = true;
      clear(container);
      const input = opts.multiline
        ? el('textarea.textarea', { rows: opts.rows || 3, value: current, placeholder: opts.placeholder || '' })
        : el('input.input', { type: opts.type || 'text', value: current, placeholder: opts.placeholder || '' });
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' && (!opts.multiline || e.ctrlKey || e.metaKey)) {
          e.preventDefault();
          commit(input.value);
        } else if (e.key === 'Escape') {
          e.preventDefault();
          renderDisplay();
        }
      });
      input.addEventListener('blur', function () {
        setTimeout(function () {
          if (editing) commit(input.value);
        }, 0);
      });
      container.appendChild(input);
      input.focus();
      if (input.select) input.select();
    }

    function commit(value) {
      editing = false;
      const next = value === null || value === undefined ? '' : String(value).trim();
      if (next === current) { renderDisplay(); return; }
      current = next;
      renderDisplay();
      if (typeof opts.onSave === 'function') {
        opts.onSave(next);
      }
      toast('已保存');
    }

    renderDisplay();
    return {
      get value() { return current; },
      set: function (v) { current = v === null || v === undefined ? '' : String(v); renderDisplay(); },
      startEdit: startEdit
    };
  }

  /* ---------- 空状态 ---------- */
  function empty(options) {
    const opts = options || {};
    const wrap = el('div.empty');
    if (opts.icon) {
      const ic = icon(opts.icon);
      ic.style.width = '22px';
      ic.style.height = '22px';
      ic.style.margin = '0 auto 10px';
      ic.style.opacity = '.45';
      wrap.appendChild(ic);
    }
    wrap.appendChild(el('div.empty-title', { text: opts.title || '还没有内容' }));
    if (opts.hint) wrap.appendChild(el('div.empty-hint', { text: opts.hint }));
    if (opts.actionText) {
      wrap.appendChild(el('button.btn.btn-primary.btn-sm', {
        type: 'button',
        text: opts.actionText,
        onclick: opts.onAction || function () {}
      }));
    }
    return wrap;
  }

  /* ---------- 复选框 ---------- */
  function checkbox(checked, onChange, attrs) {
    const btn = el('button.checkbox' + (checked ? '.checked' : ''), Object.assign({
      type: 'button',
      role: 'checkbox',
      'aria-checked': checked ? 'true' : 'false',
      onclick: function () {
        const next = !btn.classList.contains('checked');
        btn.classList.toggle('checked', next);
        btn.setAttribute('aria-checked', next ? 'true' : 'false');
        if (onChange) onChange(next);
      }
    }, attrs || {}));
    if (checked) {
      btn.innerHTML = App.icons.check;
      const svg = btn.querySelector('svg');
      if (svg) { svg.style.width = '11px'; svg.style.height = '11px'; }
    }
    return btn;
  }

  /* ---------- 软删除 ---------- */
  /** 删除一条记录：从原模块移除，写入回收站 */
  function softDelete(moduleKey, id, item, label) {
    const trash = App.store.read('trash');
    trash.items.push({
      trashId: App.id.next('tr'),
      module: moduleKey,
      sourceId: id,
      label: label || '',
      item: item,
      deletedAt: App.clock.nowIsoString()
    });
    App.store.write('trash', trash);
  }

  function fmtNum(n) {
    const num = Number(n);
    if (!Number.isFinite(num)) return '0';
    if (Math.abs(num) >= 100000000) return (num / 100000000).toFixed(1) + '亿';
    if (Math.abs(num) >= 10000) return (num / 10000).toFixed(1) + '万';
    return num.toLocaleString('zh-CN');
  }

  function fmtPct(a, b) {
    const prev = Number(b) || 0;
    const cur = Number(a) || 0;
    if (prev === 0) return cur === 0 ? '持平' : '新增';
    const pct = ((cur - prev) / prev) * 100;
    const sign = pct > 0 ? '+' : '';
    return sign + pct.toFixed(1) + '%';
  }

  function debounce(fn, wait) {
    let t = null;
    return function () {
      const args = arguments;
      const self = this;
      if (t) clearTimeout(t);
      t = setTimeout(function () { fn.apply(self, args); }, wait || 200);
    };
  }

  return {
    el: el,
    clear: clear,
    icon: icon,
    toast: toast,
    modal: modal,
    closeTopModal: closeTopModal,
    hasModal: hasModal,
    confirm: confirm,
    prompt: prompt,
    field: field,
    select: select,
    inlineField: inlineField,
    empty: empty,
    checkbox: checkbox,
    softDelete: softDelete,
    fmtNum: fmtNum,
    fmtPct: fmtPct,
    debounce: debounce
  };
})();