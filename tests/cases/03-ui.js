/* 测试用例：通用 UI 组件的纯逻辑部分（软删除、格式化、工具函数）
   DOM 交互部分在 test-runner.html 里由人工/浏览器检查。 */
const { TR, App, env } = global.__WL_TEST__;
const { describe, it, beforeEach, assert } = TR;

describe('core/ui 软删除与回收站数据', () => {
  beforeEach(() => env.reset());

  it('softDelete 把条目写入回收站', () => {
    const item = { id: 'pl_1', title: '剪视频', date: '2026-11-27' };
    App.ui.softDelete('plan', 'pl_1', item, '剪视频');
    const trash = App.store.read('trash');
    assert.equal(trash.items.length, 1);
    assert.equal(trash.items[0].module, 'plan');
    assert.equal(trash.items[0].sourceId, 'pl_1');
    assert.equal(trash.items[0].label, '剪视频');
    assert.deepEqual(trash.items[0].item, item);
    assert.isNotNull(trash.items[0].deletedAt);
    assert.isNotNull(trash.items[0].trashId);
  });

  it('回收站条目带唯一 trashId', () => {
    App.ui.softDelete('plan', 'a', { id: 'a' }, 'A');
    App.ui.softDelete('plan', 'b', { id: 'b' }, 'B');
    const ids = App.store.read('trash').items.map(t => t.trashId);
    assert.equal(new Set(ids).size, 2);
  });

  it('回收站按模块筛选可用', () => {
    App.ui.softDelete('plan', 'a', { id: 'a' }, 'A');
    App.ui.softDelete('media', 'b', { id: 'b' }, 'B');
    const trash = App.store.read('trash');
    const planOnly = trash.items.filter(t => t.module === 'plan');
    assert.equal(planOnly.length, 1);
    assert.equal(planOnly[0].sourceId, 'a');
  });
});

describe('core/ui 数字格式化', () => {
  it('fmtNum 处理万与亿', () => {
    assert.equal(App.ui.fmtNum(1234), '1,234');
    assert.equal(App.ui.fmtNum(12345), '1.2万');
    assert.equal(App.ui.fmtNum(123456789), '1.2亿');
    assert.equal(App.ui.fmtNum(0), '0');
    assert.equal(App.ui.fmtNum('abc'), '0');
  });

  it('fmtPct 处理上期为 0', () => {
    assert.equal(App.ui.fmtPct(100, 0), '新增');
    assert.equal(App.ui.fmtPct(0, 0), '持平');
    assert.equal(App.ui.fmtPct(200, 100), '+100.0%');
    assert.equal(App.ui.fmtPct(50, 100), '-50.0%');
  });
});

describe('core/ui field / select 构造器', () => {
  it('el 支持 class 简写与属性', () => {
    // 该用例只在有 document 的浏览器环境运行
    if (typeof document === 'undefined') return;
    const node = App.ui.el('div.card.big', { text: '内容' });
    assert.equal(node.className, 'card big');
    assert.equal(node.textContent, '内容');
  });
});