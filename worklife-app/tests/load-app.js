// Node 端加载全部业务脚本：在沙箱里模拟 window，供自动测试使用
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');

const SCRIPTS = [
  'assets/icons.js',
  'src/core/clock.js',
  'src/core/id.js',
  'src/core/events.js',
  'src/core/schema.js',
  'src/core/store.js',
  'src/core/ui.js',
  'src/core/table.js',
  'src/core/domain.js',
  'src/core/domain.js',
  'src/modules/home.js',
  'src/modules/plan.js',
  'src/modules/media.js',
  'src/modules/media-board.js',
  'src/modules/media-data.js',
  'src/modules/media-calendar.js',
  'src/modules/media-view.js',
  'src/modules/dev.js',
  'src/modules/dev-view.js',
  'src/modules/consult.js',
  'src/modules/consult-view.js',
  'src/modules/fitness.js',
  'src/modules/fitness-view.js',
  'src/modules/food.js',
  'src/modules/food-view.js',
  'src/modules/play.js',
  'src/modules/play-view.js',
  'src/modules/settings.js',
  'src/modules/settings-view.js'
];

/** 内存版 localStorage，行为与浏览器一致 */
function createMemoryStorage() {
  const map = new Map();
  return {
    get length() { return map.size; },
    key(i) { return Array.from(map.keys())[i] ?? null; },
    getItem(k) { return map.has(String(k)) ? map.get(String(k)) : null; },
    setItem(k, v) { map.set(String(k), String(v)); },
    removeItem(k) { map.delete(String(k)); },
    clear() { map.clear(); },
    _dump() { return Object.fromEntries(map); }
  };
}

let cachedContext = null;
let cachedStorage = null;

function buildContext() {
  const storage = createMemoryStorage();

  const sandbox = {
    console,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    Date,
    Math,
    JSON,
    Promise,
    Map,
    Set,
    Array,
    Object,
    String,
    Number,
    Boolean,
    RegExp,
    Error,
    parseInt,
    parseFloat,
    isNaN,
    encodeURIComponent,
    decodeURIComponent,
    document: undefined,
    localStorage: storage,
    location: { hash: '#/home', replace() {}, href: 'file:///index.html' },
    navigator: { userAgent: 'node' },
    URL: { createObjectURL() { return 'blob:test'; }, revokeObjectURL() {} },
    Blob: class Blob { constructor(parts, opts) { this.parts = parts; this.type = opts && opts.type; } },
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent() {},
    alert() {},
    confirm() { return true; },
    requestAnimationFrame(fn) { return setTimeout(fn, 0); }
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;

  const context = vm.createContext(sandbox);

  SCRIPTS.forEach(rel => {
    const file = path.join(ROOT, rel);
    if (!fs.existsSync(file)) {
      throw new Error('缺少脚本：' + rel);
    }
    const code = fs.readFileSync(file, 'utf8');
    vm.runInContext(code, context, { filename: rel });
  });

  if (!sandbox.App) throw new Error('App 命名空间未被创建');
  return { sandbox, storage, context };
}

/**
 * 返回共享的应用环境。所有用例运行在同一个沙箱里，
 * 所以用例内部一定要在 beforeEach 里 env.reset()。
 */
function createEnv() {
  if (!cachedContext) {
    cachedContext = buildContext();
    cachedStorage = cachedContext.storage;
  }
  const sandbox = cachedContext.sandbox;
  return {
    App: sandbox.App,
    sandbox,
    storage: cachedStorage,
    context: cachedContext.context,
    reset() {
      cachedStorage.clear();
      sandbox.App.events.clear();
      if (sandbox.App.store.resetBackend) sandbox.App.store.resetBackend();
      else sandbox.App.store.useBackend(null);
    }
  };
}

module.exports = { createEnv, createMemoryStorage, SCRIPTS, ROOT };
