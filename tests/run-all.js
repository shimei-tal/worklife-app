// Node 测试入口：node tests/run-all.js [过滤关键字]
'use strict';

const fs = require('fs');
const path = require('path');
const { createEnv } = require('./load-app');

const TR = require('./harness');

const env = createEnv();
const App = env.App;

// 让各类用例拿到同一份环境控制入口
global.__WL_TEST__ = { env, App, TR };

// 加载所有用例文件
const caseDir = path.join(__dirname, 'cases');
const files = fs.existsSync(caseDir)
  ? fs.readdirSync(caseDir).filter(f => f.endsWith('.js')).sort()
  : [];

if (!files.length) {
  console.error('没有找到任何用例文件（tests/cases/*.js）');
  process.exit(1);
}

files.forEach(f => require(path.join(caseDir, f)));

const filter = process.argv[2] || '';

(async () => {
  const colour = process.stdout.isTTY;
  const green = s => (colour ? '\x1b[32m' + s + '\x1b[0m' : s);
  const red = s => (colour ? '\x1b[31m' + s + '\x1b[0m' : s);
  const dim = s => (colour ? '\x1b[90m' + s + '\x1b[0m' : s);

  let currentSuite = '';
  const result = await TR.runAll({
    filter,
    onResult(rec) {
      if (rec.suite !== currentSuite) {
        currentSuite = rec.suite;
        console.log('\n' + currentSuite);
      }
      if (rec.ok) {
        console.log('  ' + green('✓') + ' ' + rec.test);
      } else {
        console.log('  ' + red('✗') + ' ' + rec.test);
        console.log('      ' + red(rec.error && rec.error.message ? rec.error.message : String(rec.error)));
        if (rec.error && rec.error.stack) {
          const line = String(rec.error.stack).split('\n').slice(1, 4).join('\n');
          console.log(dim(line.split('\n').map(l => '      ' + l.trim()).join('\n')));
        }
      }
    }
  });

  console.log('\n' + '─'.repeat(58));
  if (result.failed === 0) {
    console.log(green('全部通过：' + result.passed + ' / ' + result.total));
    process.exit(0);
  } else {
    console.log(red('失败 ' + result.failed + ' 个，通过 ' + result.passed + ' 个，共 ' + result.total));
    process.exit(1);
  }
})().catch(err => {
  console.error('测试运行器异常：', err);
  process.exit(2);
});