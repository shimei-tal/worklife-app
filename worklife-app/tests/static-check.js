// 静态检查：所有业务脚本语法可解析 + 未定义的 App 成员引用检测
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { createEnv, SCRIPTS, ROOT } = require('./load-app');

let failures = 0;
function fail(msg) {
  console.error('  ✗ ' + msg);
  failures++;
}
function ok(msg) {
  console.log('  ✓ ' + msg);
}

console.log('\n静态检查');

// 1. 每个脚本单独能解析
SCRIPTS.forEach(rel => {
  const file = path.join(ROOT, rel);
  const code = fs.readFileSync(file, 'utf8');
  try {
    new vm.Script(code, { filename: rel });
  } catch (err) {
    fail(rel + ' 语法错误：' + err.message);
  }
});
if (failures === 0) ok(SCRIPTS.length + ' 个脚本语法全部可解析');

// 2. index.html 里引用的脚本都存在，且顺序与 load-app 一致
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const scriptTags = Array.from(html.matchAll(/<script src="([^"]+)"><\/script>/g)).map(m => m[1]);
if (!scriptTags.length) fail('index.html 没有引用任何脚本');
scriptTags.forEach(src => {
  if (!fs.existsSync(path.join(ROOT, src))) fail('index.html 引用了不存在的文件：' + src);
});
const missingInHtml = SCRIPTS.filter(s => scriptTags.indexOf(s) < 0);
const extraInHtml = scriptTags.filter(s => s !== 'src/app.js' && SCRIPTS.indexOf(s) < 0);
missingInHtml.forEach(s => fail('index.html 漏引脚本：' + s));
extraInHtml.forEach(s => fail('index.html 多引了脚本（load-app 未加载）：' + s));
if (!missingInHtml.length && !extraInHtml.length) ok('index.html 脚本清单与加载清单一致（' + scriptTags.length + ' 个）');

// 3. 沙箱里 App 的成员完整性
const env = createEnv();
const App = env.App;

const required = {
  clock: ['todayIso', 'isoDate', 'parseIso', 'addDays', 'weekStartIso', 'weekKey', 'weekKeyToStartIso',
    'startOfMonth', 'startOfNextMonth', 'monthGrid', 'formatCn', 'isValidIso', 'dayOfWeekIso'],
  id: ['next'],
  events: ['on', 'emit', 'off'],
  schema: ['VERSION', 'KEYS', 'MODULES', 'template', 'validate', 'moduleCount', 'migrate'],
  store: ['read', 'write', 'update', 'snapshot', 'listSnapshots', 'restoreSnapshot',
    'exportPayload', 'subscribe', 'clearAll', 'usageBytes', 'resetBackend'],
  ui: ['el', 'icon', 'modal', 'confirm', 'prompt', 'field', 'select', 'inlineField',
    'empty', 'checkbox', 'softDelete', 'toast', 'fmtNum', 'fmtPct'],
  table: ['parseText', 'guessMapping', 'validateMapping', 'mapRows', 'toNumber',
    'dedupe', 'sumOf', 'engagementRate', 'compare', 'ranking', 'inRange'],
  domain: ['getTodayPlan', 'setTodayFlag', 'clearTodayFlag', 'togglePlanDone',
    'rolloverPlan', 'movePlanEntry', 'deletePlanItem', 'getHomeSummary',
    'convertMemo', 'getYesterdayPendingCount', 'weekRange', 'monthRange'],
  media: ['COLUMNS', 'FORMS', 'newCard', 'updateCard', 'deleteCard', 'moveCard', 'formLabel'],
  mediaData: ['render', 'importRecords'],
  mediaBoard: ['render'],
  mediaCalendar: ['render'],
  dev: ['newProject', 'updateProject', 'deleteProject', 'newRequest', 'updateRequest',
    'deleteRequest', 'getNote', 'saveNote', 'blockedList', 'otherList'],
  consult: ['newClient', 'updateClient', 'deleteClient', 'newLog', 'updateLog', 'deleteLog',
    'newCase', 'updateCase', 'deleteCase', 'shiftStage', 'followUpThisWeek'],
  fitness: ['slotsOf', 'setSlot', 'newRecord', 'updateRecord', 'deleteRecord',
    'lastWeeks', 'recordsOfWeek', 'trainedInWeek'],
  food: ['dayOf', 'addItem', 'removeItem', 'updateItem', 'mealsLogged', 'recentDays'],
  play: ['newGame', 'updateGame', 'deleteGame', 'setWeekHours', 'totalWeekHours',
    'addWish', 'deleteWish', 'wishToPlaying'],
  settings: ['buildExport', 'exportText', 'exportFileName', 'parseImport', 'applyImport',
    'dataOverview', 'trashItems', 'restoreTrash', 'purgeTrash', 'emptyTrash',
    'getPrefs', 'setPrefs']
};

Object.keys(required).forEach(ns => {
  if (!App[ns]) { fail('App.' + ns + ' 不存在'); return; }
  required[ns].forEach(member => {
    if (App[ns][member] === undefined) fail('App.' + ns + '.' + member + ' 未实现');
  });
});
if (failures === 0) ok('App 命名空间下 ' + Object.keys(required).length + ' 组接口全部就位');

// 4. 九个视图都已注册且有 render
const views = ['home', 'plan', 'media', 'dev', 'consult', 'fitness', 'food', 'play', 'settings'];
views.forEach(v => {
  if (!App.views || !App.views[v]) fail('缺少视图 App.views.' + v);
  else if (typeof App.views[v].render !== 'function') fail('App.views.' + v + '.render 不是函数');
});
if (failures === 0) ok('九个模块视图全部注册且可渲染');

// 5. 模块之间没有互相直接读对方存储键（应走 App.store / App.domain）
const moduleFiles = SCRIPTS.filter(s => s.indexOf('src/modules/') === 0);
const offenders = [];
moduleFiles.forEach(rel => {
  const code = fs.readFileSync(path.join(ROOT, rel), 'utf8');
  const direct = code.match(/localStorage\.(getItem|setItem)/g);
  if (direct) offenders.push(rel);
});
if (offenders.length) offenders.forEach(f => fail(f + ' 直接使用了 localStorage，应通过 App.store'));
else ok('模块层没有绕过 store 直接操作 localStorage');

// 6. 没有残留的占位文件被引用
if (scriptTags.some(s => s.indexOf('_placeholder') >= 0)) fail('index.html 仍然引用 _placeholder.js');

// 7. app.js 只在浏览器入口出现，不属于沙箱可测脚本集
const appOnly = scriptTags.filter(s => s === 'src/app.js');
if (appOnly.length === 1) ok('app.js 仅作为浏览器入口引用，未参与沙箱测试');

const offendingApp = scriptTags.filter(s => s !== 'src/app.js' && SCRIPTS.indexOf(s) < 0);
offendingApp.forEach(s => fail('index.html 引用了不在加载清单里的脚本：' + s));

console.log('');
if (failures) {
  console.error('静态检查失败 ' + failures + ' 项');
  process.exit(1);
}
console.log('静态检查全部通过');