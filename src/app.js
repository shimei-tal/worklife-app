/* 应用外壳：路由、导航渲染、状态条、快捷键、全局事件绑定 */
window.App = window.App || {};
App.views = App.views || {};

App.app = (function () {
  const ROUTES = [
    { key: 'home', label: '首页总览', icon: 'home', group: 'g1' },
    { key: 'plan', label: '今日计划', icon: 'plan', group: 'g1' },
    { key: 'media', label: '自媒体', icon: 'media', group: 'g2' },
    { key: 'dev', label: '开发工作', icon: 'dev', group: 'g2' },
    { key: 'consult', label: '咨询工作', icon: 'consult', group: 'g2' },
    { key: 'fitness', label: '健身计划', icon: 'fitness', group: 'g3' },
    { key: 'food', label: '饮食计划', icon: 'food', group: 'g3' },
    { key: 'play', label: '游戏娱乐', icon: 'play', group: 'g3' },
    { key: 'settings', label: '数据与设置', icon: 'settings', group: 'g4' }
  ];

  const GROUP_LABEL = {
    g1: '今天',
    g2: '工作',
    g3: '生活',
    g4: '系统'
  };

  let currentKey = 'home';
  let navEl = null;
  let viewEl = null;
  let crumbEl = null;

  function routeFromHash() {
    const raw = String(window.location.hash || '').replace(/^#\/?/, '');
    const key = raw.split('?')[0];
    const found = ROUTES.some(function (r) { return r.key === key; });
    return found ? key : 'home';
  }

  function renderNav() {
    if (!navEl) return;
    const ui = App.ui;
    ui.clear(navEl);
    let lastGroup = null;
    ROUTES.forEach(function (route) {
      if (route.group !== lastGroup) {
        navEl.appendChild(ui.el('div.nav-group-label', { text: GROUP_LABEL[route.group] }));
        lastGroup = route.group;
      }
      const btn = ui.el('button.nav-item' + (route.key === currentKey ? '.active' : ''), {
        type: 'button',
        'data-route': route.key,
        onclick: function () { navigate(route.key); }
      });
      const ic = ui.icon(route.icon);
      ic.classList.add('ico');
      ic.style.width = '16px';
      ic.style.height = '16px';
      btn.appendChild(ic);
      btn.appendChild(ui.el('span', { text: route.label }));
      const badge = badgeFor(route.key);
      if (badge) btn.appendChild(ui.el('span.nav-badge', { text: String(badge) }));
      navEl.appendChild(btn);
    });
  }

  /** 导航角标：今日计划未完成数、各处待处理数 */
  function badgeFor(key) {
    try {
      if (key === 'plan') {
        const list = App.store.getTodayPlan ? App.store.getTodayPlan(App.clock.todayIso()) : [];
        const n = list.filter(function (i) { return !i.done; }).length;
        return n || null;
      }
    } catch (err) { return null; }
    return null;
  }

  function renderCrumb() {
    const route = ROUTES.filter(function (r) { return r.key === currentKey; })[0];
    if (crumbEl && route) crumbEl.textContent = route.label;
    const dateEl = document.getElementById('date-cn');
    if (dateEl) dateEl.textContent = App.clock.formatCn(App.clock.todayIso(), true);
    document.title = (route ? route.label : '工作生活') + ' · 工作生活 App';
  }

  function renderView() {
    if (!viewEl) return;
    App.ui.clear(viewEl);
    const view = App.views[currentKey];
    if (!view) {
      viewEl.appendChild(App.ui.empty({ title: '这个模块还没做好', hint: '请稍后再试' }));
      return;
    }
    try {
      view.render(viewEl, {
        render: renderView,
        refresh: refreshChrome
      });
    } catch (err) {
      console.error('[app] 渲染失败', currentKey, err);
      viewEl.appendChild(App.ui.el('div.banner.banner-danger', [
        App.ui.el('span', { text: '页面渲染出错了：' + (err && err.message ? err.message : String(err)) })
      ]));
    }
  }

  function refreshChrome() {
    renderNav();
    renderCrumb();
  }

  function refresh() {
    refreshChrome();
    renderView();
  }

  function navigate(key, opts) {
    const target = ROUTES.some(function (r) { return r.key === key; }) ? key : 'home';
    currentKey = target;
    const hash = '#/' + target;
    if (window.location.hash !== hash) {
      if (opts && opts.replace) window.location.replace(hash);
      else window.location.hash = hash;
      return; // hashchange 会触发渲染
    }
    refresh();
  }

  function currentViewKey() { return currentKey; }

  function bindShortcuts() {
    document.addEventListener('keydown', function (e) {
      const tag = (e.target && e.target.tagName) || '';
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(tag) || (e.target && e.target.isContentEditable);

      if (e.key === 'Escape') {
        if (App.ui.closeTopModal()) e.preventDefault();
        return;
      }

      if (typing) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        const view = App.views[currentKey];
        if (view && typeof view.onNew === 'function') view.onNew();
        return;
      }

      if (e.key === '/') {
        e.preventDefault();
        openSearch();
        return;
      }
    });
  }

  /* ---------- 全局搜索 ---------- */
  function collectSearchable(term) {
    const kw = String(term || '').trim().toLowerCase();
    if (!kw) return [];
    const out = [];
    const push = function (module, id, title, sub) {
      out.push({ module: module, id: id, title: title, sub: sub || '' });
    };
    const plan = App.store.read('plan');
    plan.items.forEach(function (it) {
      if (String(it.title || '').toLowerCase().indexOf(kw) >= 0) push('plan', it.id, it.title, App.clock.formatCn(it.date));
    });
    const memo = App.store.read('memo');
    memo.items.forEach(function (it) {
      if (String(it.content || '').toLowerCase().indexOf(kw) >= 0) push('memo', it.id, it.content, '快速备忘');
    });
    const media = App.store.read('media');
    media.cards.forEach(function (c) {
      if (String(c.title || '').toLowerCase().indexOf(kw) >= 0) push('media', c.id, c.title, '自媒体内容');
    });
    const dev = App.store.read('dev');
    dev.projects.forEach(function (p) {
      if (String(p.name || '').toLowerCase().indexOf(kw) >= 0) push('dev', p.id, p.name, '项目');
    });
    dev.requests.forEach(function (r) {
      if (String(r.title || '').toLowerCase().indexOf(kw) >= 0) push('dev', r.id, r.title, '开发需求');
    });
    const consult = App.store.read('consult');
    consult.clients.forEach(function (c) {
      if (String(c.name || '').toLowerCase().indexOf(kw) >= 0) push('consult', c.id, c.name, '咨询客户');
    });
    const play = App.store.read('play');
    play.playing.forEach(function (g) {
      if (String(g.name || '').toLowerCase().indexOf(kw) >= 0) push('play', g.id, g.name, '在玩');
    });
    const food = App.store.read('food');
    Object.keys(food.days || {}).forEach(function (day) {
      const meals = food.days[day];
      Object.keys(meals || {}).forEach(function (meal) {
        (meals[meal] || []).forEach(function (line, idx) {
          if (String(line || '').toLowerCase().indexOf(kw) >= 0) push('food', day + ':' + meal + ':' + idx, line, App.clock.formatCn(day) + ' ' + mealLabel(meal));
        });
      });
    });
    return out;
  }

  function mealLabel(key) {
    return { breakfast: '早餐', lunch: '午餐', dinner: '晚餐', snack: '加餐' }[key] || key;
  }

  function openSearch() {
    const ui = App.ui;
    const input = ui.el('input.input', { type: 'search', placeholder: '搜计划、备忘、内容、项目、客户、餐食…' });
    const results = ui.el('div.search-results');
    const body = ui.el('div', [input, ui.el('div', { style: { height: '10px' } }), results]);

    function run() {
      const hits = collectSearchable(input.value);
      ui.clear(results);
      if (!input.value.trim()) {
        results.appendChild(ui.el('div.tiny.muted', { text: '输入关键字开始搜索，结果会立刻出现。' }));
        return;
      }
      if (!hits.length) {
        results.appendChild(ui.el('div.tiny.muted', { text: '没有找到匹配的内容。' }));
        return;
      }
      hits.slice(0, 30).forEach(function (hit) {
        const item = ui.el('div.search-hit', {
          onclick: function () {
            modalHandle.close();
            navigate(hit.module);
          }
        }, [
          ui.chip(hit.sub),
          ui.el('span', { text: hit.title })
        ]);
        results.appendChild(item);
      });
    }
    // chip 简写
    ui.chip = function (text) { return ui.el('span.chip', { text: text }); };

    input.addEventListener('input', run);
    run();
    const modalHandle = ui.modal({ title: '搜索', body: body, hideFoot: true });
  }

  function init() {
    navEl = document.getElementById('nav');
    viewEl = document.getElementById('view');
    crumbEl = document.getElementById('crumb');

    window.addEventListener('hashchange', function () {
      currentKey = routeFromHash();
      refresh();
    });

    document.getElementById('btn-search').addEventListener('click', openSearch);
    document.getElementById('btn-memo').addEventListener('click', function () {
      if (App.memo && App.memo.openQuick) App.memo.openQuick();
      else navigate('home');
    });

    App.store.subscribe(function () { renderNav(); });

    bindShortcuts();
    currentKey = routeFromHash();
    refresh();
  }

  return {
    init: init,
    navigate: navigate,
    currentViewKey: currentViewKey,
    refresh: refresh,
    refreshChrome: refreshChrome,
    ROUTES: ROUTES,
    openSearch: openSearch
  };
})();

document.addEventListener('DOMContentLoaded', function () {
  App.app.init();
});