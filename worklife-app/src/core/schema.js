/* 数据模板、版本号与迁移。所有模块的结构都在这里定义，其它文件只依赖这里的形状。 */
window.App = window.App || {};

App.schema = (function () {
  const VERSION = 1;

  const KEYS = {
    meta: 'worklife.meta',
    home: 'worklife.home',
    memo: 'worklife.memo',
    plan: 'worklife.plan',
    media: 'worklife.media',
    dev: 'worklife.dev',
    consult: 'worklife.consult',
    fitness: 'worklife.fitness',
    food: 'worklife.food',
    play: 'worklife.play',
    prefs: 'worklife.prefs',
    trash: 'worklife.trash',
    snap: 'worklife.snap.'
  };

  const MODULES = ['home', 'memo', 'plan', 'media', 'dev', 'consult', 'fitness', 'food', 'play', 'prefs'];

  const MODULE_LABEL = {
    home: '首页',
    memo: '快速备忘',
    plan: '今日计划',
    media: '自媒体',
    dev: '开发工作',
    consult: '咨询工作',
    fitness: '健身计划',
    food: '饮食计划',
    play: '游戏娱乐',
    prefs: '偏好设置'
  };

  function emptyMeta() {
    return {
      schemaVersion: VERSION,
      lastModified: null,
      lastExportAt: null,
      rolloverPromptedFor: null,
      writeCount: 0
    };
  }

  const TEMPLATES = {
    meta: emptyMeta,
    home: function () { return { daily: {} }; },
    memo: function () { return { items: [] }; },
    plan: function () { return { items: [] }; },
    media: function () { return { cards: [], records: [], batches: [] }; },
    dev: function () { return { projects: [], requests: [], notes: {} }; },
    consult: function () { return { clients: [], logs: [], cases: [] }; },
    fitness: function () { return { slots: {}, records: [] }; },
    food: function () { return { days: {} }; },
    play: function () { return { playing: [], wishlist: [] }; },
    prefs: function () { return { weekStart: 1, fitnessGoal: 2, defaultSort: 'time' }; },
    trash: function () { return { items: [] }; }
  };

  /** 深拷贝模板，避免共享引用 */
  function template(key) {
    const fn = TEMPLATES[key];
    return fn ? fn() : null;
  }

  /**
   * 迁移：从旧版本结构升到当前版本。第一版只有 1，留好接口。
   * 返回 { ok, data, error }
   */
  function migrate(fromVersion, data) {
    let v = Number(fromVersion) || 0;
    const out = data || {};
    if (v > VERSION) {
      return { ok: false, error: '数据来自更高版本（v' + v + '），当前程序只支持 v' + VERSION };
    }
    while (v < VERSION) {
      // 未来版本在此逐级补充迁移逻辑
      v += 1;
    }
    out.schemaVersion = VERSION;
    return { ok: true, out };
  }

  /** 校验一份导入数据的基本结构 */
  function validate(payload) {
    if (!payload || typeof payload !== 'object') return { ok: false, error: '文件内容不是一个有效的 JSON 对象' };
    if (!('schemaVersion' in payload)) return { ok: false, error: '文件缺少 schemaVersion 字段，可能不是本应用的备份文件' };
    if (!payload.data || typeof payload.data !== 'object') return { ok: false, error: '文件缺少 data 字段，可能不是本应用的备份文件' };
    const version = Number(payload.schemaVersion);
    if (!Number.isFinite(version) || version < 1) return { ok: false, error: 'schemaVersion 不合法：' + payload.schemaVersion };
    if (version > VERSION) return { ok: false, error: '备份来自更高版本（v' + version + '），当前程序只支持到 v' + VERSION };
    const data = payload.data;
    for (let i = 0; i < MODULES.length; i++) {
      const key = MODULES[i];
      if (!(key in data)) return { ok: false, error: '备份缺少「' + MODULE_LABEL[key] + '」模块数据' };
      if (!data[key] || typeof data[key] !== 'object') return { ok: false, error: '「' + MODULE_LABEL[key] + '」模块数据结构不合法' };
    }
    return { ok: true, version: version };
  }

  /** 统计某模块数据里的条目数（用于数据概况与导入预览） */
  function moduleCount(key, data) {
    if (!data || typeof data !== 'object') return 0;
    switch (key) {
      case 'home': return Object.keys(data.daily || {}).length;
      case 'memo': return (data.items || []).length;
      case 'plan': return (data.items || []).length;
      case 'media': return (data.cards || []).length + (data.records || []).length;
      case 'dev': return (data.projects || []).length + (data.requests || []).length;
      case 'consult': return (data.clients || []).length + (data.logs || []).length + (data.cases || []).length;
      case 'fitness': return (data.records || []).length;
      case 'food': return Object.keys(data.days || {}).length;
      case 'play': return (data.playing || []).length + (data.wishlist || []).length;
      case 'prefs': return 0;
      default: return 0;
    }
  }

  return {
    VERSION: VERSION,
    KEYS: KEYS,
    MODULES: MODULES,
    MODULE_LABEL: MODULE_LABEL,
    template: template,
    emptyMeta: emptyMeta,
    migrate: migrate,
    validate: validate,
    moduleCount: moduleCount
  };
})();