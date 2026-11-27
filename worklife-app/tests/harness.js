// 极简测试运行器：零依赖，浏览器与 Node 共用
// 用法：在浏览器里打开 tests/test-runner.html；或在 Node 里 node tests/run-all.js
(function (root) {
  'use strict';

  const state = {
    suites: [],
    current: null,
    results: []
  };

  function describe(name, fn) {
    const suite = { name: name, before: null, beforeEach: null, tests: [] };
    state.suites.push(suite);
    const prev = state.current;
    state.current = suite;
    fn();
    state.current = prev;
  }

  function it(name, fn) {
    if (!state.current) throw new Error('it() 必须写在 describe() 内');
    state.current.tests.push({ name: name, fn: fn });
  }

  function beforeEach(fn) { if (state.current) state.current.beforeEach = fn; }

  function assert(cond, message) {
    if (!cond) throw new assert.AssertionError(message || '断言失败');
  }

  assert.AssertionError = class extends Error {
    constructor(message) {
      super(message);
      this.name = 'AssertionError';
    }
  };

  assert.equal = function (actual, expected, message) {
    if (actual !== expected) {
      throw new assert.AssertionError((message || '值不相等') + '：期望 ' + JSON.stringify(expected) + '，实际 ' + JSON.stringify(actual));
    }
  };

  assert.notEqual = function (actual, expected, message) {
    if (actual === expected) {
      throw new assert.AssertionError((message || '值应不相等') + '：都是 ' + JSON.stringify(actual));
    }
  };

  assert.deepEqual = function (actual, expected, message) {
    const a = JSON.stringify(actual);
    const b = JSON.stringify(expected);
    if (a !== b) {
      throw new assert.AssertionError((message || '对象不相等') + '：期望 ' + b + '，实际 ' + a);
    }
  };

  assert.ok = function (value, message) { assert(!!value, message || '值应为真'); };

  assert.isTrue = function (value, message) { assert(value === true, message || '值应为 true'); };

  assert.isFalse = function (value, message) { assert(value === false, message || '值应为 false'); };

  assert.throws = function (fn, message) {
    let threw = false;
    try { fn(); } catch (err) { threw = true; }
    if (!threw) throw new assert.AssertionError(message || '应当抛出异常但没有');
  };

  assert.isNull = function (value, message) { assert(value === null, (message || '应为 null') + '，实际 ' + JSON.stringify(value)); };

  assert.isNotNull = function (value, message) { assert(value !== null && value !== undefined, message || '不应为 null'); };

  async function runAll(options) {
    const opts = options || {};
    const results = [];
    const errors = [];

    for (const suite of state.suites) {
      if (opts.filter && suite.name.indexOf(opts.filter) < 0) continue;
      for (const test of suite.tests) {
        const record = { suite: suite.name, test: test.name, ok: true, error: null };
        try {
          if (suite.beforeEach) await suite.beforeEach();
          await test.fn();
        } catch (err) {
          record.ok = false;
          record.error = err;
          errors.push({ suite: suite.name, test: test.name, error: err });
        }
        results.push(record);
        if (opts.onResult) opts.onResult(record);
      }
    }

    state.results = results;
    const passed = results.filter(r => r.ok).length;
    const failed = results.length - passed;
    return { total: results.length, passed, failed, results, errors };
  }

  function listTests() {
    const out = [];
    state.suites.forEach(suite => suite.tests.forEach(t => out.push(suite.name + ' › ' + t.name)));
    return out;
  }

  root.TestRunner = { describe, it, beforeEach, assert, runAll, listTests, state };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = root.TestRunner;
  }
})(typeof window !== 'undefined' ? window : globalThis);