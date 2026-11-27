/* 测试用例：饮食计划与游戏娱乐（PRD 10.9、10.10） */
const { TR, App, env } = global.__WL_TEST__;
const { describe, it, beforeEach, assert } = TR;

const D = '2026-11-27';

describe('food/三餐记录', () => {
  beforeEach(() => env.reset());

  it('空的一天返回四类空数组', () => {
    const day = App.food.dayOf(D);
    assert.deepEqual(day.breakfast, []);
    assert.deepEqual(day.lunch, []);
    assert.deepEqual(day.dinner, []);
    assert.deepEqual(day.snack, []);
  });

  it('加一条内容后能读回', () => {
    const r = App.food.addItem(D, 'breakfast', '豆浆油条');
    assert.isTrue(r.ok);
    assert.deepEqual(App.food.dayOf(D).breakfast, ['豆浆油条']);
  });

  it('空内容不写入', () => {
    const r = App.food.addItem(D, 'lunch', '   ');
    assert.isFalse(r.ok);
    assert.equal(App.food.dayOf(D).lunch.length, 0);
  });

  it('同一顿饭可加多条', () => {
    App.food.addItem(D, 'lunch', '米饭');
    App.food.addItem(D, 'lunch', '红烧肉');
    App.food.addItem(D, 'lunch', '青菜');
    assert.equal(App.food.dayOf(D).lunch.length, 3);
    assert.deepEqual(App.food.dayOf(D).lunch, ['米饭', '红烧肉', '青菜']);
  });

  it('删除单条只影响那一条', () => {
    App.food.addItem(D, 'dinner', 'A');
    App.food.addItem(D, 'dinner', 'B');
    App.food.addItem(D, 'dinner', 'C');
    App.food.removeItem(D, 'dinner', 1);
    assert.deepEqual(App.food.dayOf(D).dinner, ['A', 'C']);
  });

  it('删除不存在的下标不报错', () => {
    App.food.addItem(D, 'dinner', 'A');
    const r = App.food.removeItem(D, 'dinner', 9);
    assert.isFalse(r);
    assert.equal(App.food.dayOf(D).dinner.length, 1);
  });

  it('修改某一条内容', () => {
    App.food.addItem(D, 'snack', '苹果');
    App.food.updateItem(D, 'snack', 0, '香蕉');
    assert.deepEqual(App.food.dayOf(D).snack, ['香蕉']);
  });

  it('不同餐次互不影响', () => {
    App.food.addItem(D, 'breakfast', '包子');
    App.food.addItem(D, 'lunch', '面条');
    const day = App.food.dayOf(D);
    assert.deepEqual(day.breakfast, ['包子']);
    assert.deepEqual(day.lunch, ['面条']);
    assert.deepEqual(day.dinner, []);
  });

  it('不同日期互不影响', () => {
    App.food.addItem(D, 'lunch', '今天的');
    App.food.addItem('2026-11-26', 'lunch', '昨天的');
    assert.deepEqual(App.food.dayOf(D).lunch, ['今天的']);
    assert.deepEqual(App.food.dayOf('2026-11-26').lunch, ['昨天的']);
  });

  it('删除的条目进回收站', () => {
    App.food.addItem(D, 'lunch', '要删的');
    App.food.removeItem(D, 'lunch', 0);
    const trash = App.store.read('trash').items;
    assert.equal(trash.length, 1);
    assert.equal(trash[0].module, 'food');
    assert.equal(trash[0].label, '要删的');
  });

  it('餐次中文标签', () => {
    assert.equal(App.food.mealLabel('breakfast'), '早餐');
    assert.equal(App.food.mealLabel('lunch'), '午餐');
    assert.equal(App.food.mealLabel('dinner'), '晚餐');
    assert.equal(App.food.mealLabel('snack'), '加餐');
  });
});

describe('food/记录了几顿与最近七天', () => {
  beforeEach(() => env.reset());

  it('只记早餐算 1 顿', () => {
    App.food.addItem(D, 'breakfast', '豆浆');
    assert.equal(App.food.mealsLogged(D), 1);
  });

  it('三餐齐全算 3 顿，加餐不计入', () => {
    App.food.addItem(D, 'breakfast', 'a');
    App.food.addItem(D, 'lunch', 'b');
    App.food.addItem(D, 'dinner', 'c');
    App.food.addItem(D, 'snack', 'd');
    assert.equal(App.food.mealsLogged(D), 3);
  });

  it('最近七天返回 7 天，今天在最前', () => {
    const days = App.food.recentDays(D, 7);
    assert.equal(days.length, 7);
    assert.equal(days[0].date, D);
    assert.equal(days[6].date, '2026-11-21');
  });

  it('最近七天按日期倒序', () => {
    const days = App.food.recentDays(D, 7);
    for (let i = 1; i < days.length; i++) {
      assert.isTrue(days[i - 1].date > days[i].date, '日期应严格递减');
    }
  });

  it('没有记录的天标记为空', () => {
    App.food.addItem(D, 'lunch', '面条');
    const days = App.food.recentDays(D, 7);
    assert.isTrue(days[0].hasAny);
    assert.isFalse(days[1].hasAny);
  });

  it('跨月边界也能连续取七天', () => {
    const days = App.food.recentDays('2026-12-02', 7);
    assert.equal(days[0].date, '2026-12-02');
    assert.equal(days[1].date, '2026-12-01');
    assert.equal(days[2].date, '2026-11-30');
  });
});

describe('play/在玩清单', () => {
  beforeEach(() => env.reset());

  it('新增在玩默认状态 playing', () => {
    const id = App.play.newGame({ name: '塞尔达' });
    const g = App.store.read('play').playing[0];
    assert.equal(g.id, id);
    assert.equal(g.name, '塞尔达');
    assert.equal(g.status, 'playing');
  });

  it('改状态与进度一句话', () => {
    const id = App.play.newGame({ name: '空洞骑士' });
    App.play.updateGame(id, { status: 'paused', progress: '打完第一章' });
    const g = App.store.read('play').playing[0];
    assert.equal(g.status, 'paused');
    assert.equal(g.progress, '打完第一章');
  });

  it('状态中文标签', () => {
    assert.equal(App.play.statusLabel('playing'), '在玩');
    assert.equal(App.play.statusLabel('paused'), '搁置');
    assert.equal(App.play.statusLabel('finished'), '通关');
  });

  it('删除在玩条目进回收站', () => {
    const id = App.play.newGame({ name: 'X' });
    App.play.deleteGame(id);
    assert.equal(App.store.read('play').playing.length, 0);
    assert.equal(App.store.read('trash').items.length, 1);
  });
});

describe('play/本周时长', () => {
  beforeEach(() => env.reset());

  it('记录单条本周时长', () => {
    const id = App.play.newGame({ name: '塞尔达' });
    const r = App.play.setWeekHours(id, 3, D);
    assert.isTrue(r.ok);
    const g = App.store.read('play').playing[0];
    assert.equal(App.play.weekHoursOf(g, D), 3);
  });

  it('本周累计等于各条目之和', () => {
    const a = App.play.newGame({ name: 'A' });
    const b = App.play.newGame({ name: 'B' });
    App.play.setWeekHours(a, 3, D);
    App.play.setWeekHours(b, 1.5, D);
    assert.equal(App.play.totalWeekHours(D), 4.5);
  });

  it('覆盖同一周的时长而不是累加', () => {
    const id = App.play.newGame({ name: 'A' });
    App.play.setWeekHours(id, 2, D);
    App.play.setWeekHours(id, 5, D);
    assert.equal(App.play.totalWeekHours(D), 5);
  });

  it('不同周互不影响', () => {
    const id = App.play.newGame({ name: 'A' });
    App.play.setWeekHours(id, 2, '2026-11-20');
    App.play.setWeekHours(id, 4, D);
    const g = App.store.read('play').playing[0];
    assert.equal(App.play.weekHoursOf(g, '2026-11-20'), 2);
    assert.equal(App.play.weekHoursOf(g, D), 4);
  });

  it('非法时长被拒绝', () => {
    const id = App.play.newGame({ name: 'A' });
    assert.isFalse(App.play.setWeekHours(id, -1, D).ok);
    assert.isFalse(App.play.setWeekHours(id, 'abc', D).ok);
    assert.equal(App.play.totalWeekHours(D), 0);
  });

  it('通关的游戏时长仍计入本周累计（本周玩过就记）', () => {
    const id = App.play.newGame({ name: 'A', status: 'finished' });
    App.play.setWeekHours(id, 2, D);
    assert.equal(App.play.totalWeekHours(D), 2);
  });
});

describe('play/愿望单', () => {
  beforeEach(() => env.reset());

  it('新增愿望单条目', () => {
    const r = App.play.addWish('哈迪斯2');
    assert.isTrue(r.ok);
    assert.equal(App.play.wishlist().length, 1);
    assert.equal(App.play.wishlist()[0].name, '哈迪斯2');
  });

  it('空名字不加入', () => {
    assert.isFalse(App.play.addWish('  ').ok);
    assert.equal(App.play.wishlist().length, 0);
  });

  it('移到在玩后从愿望单消失', () => {
    App.play.addWish('哈迪斯2');
    const wish = App.play.wishlist()[0];
    const r = App.play.wishToPlaying(wish.id);
    assert.isTrue(r.ok);
    assert.equal(App.play.wishlist().length, 0);
    assert.equal(App.play.playing().length, 1);
    assert.equal(App.play.playing()[0].name, '哈迪斯2');
    assert.equal(App.play.playing()[0].status, 'playing');
  });

  it('移到在玩后回到正确的游戏条目', () => {
    App.play.addWish('X');
    const wish = App.play.wishlist()[0];
    const r = App.play.wishToPlaying(wish.id);
    assert.equal(App.play.playing()[0].id, r.id);
  });

  it('删除愿望单条目', () => {
    App.play.addWish('X');
    const wish = App.play.wishlist()[0];
    App.play.deleteWish(wish.id);
    assert.equal(App.play.wishlist().length, 0);
  });

  it('移不存在的愿望单返回失败', () => {
    const r = App.play.wishToPlaying('nope');
    assert.isFalse(r.ok);
  });
});

describe('首页摘要读取饮食与游戏（跨模块一致性）', () => {
  beforeEach(() => env.reset());

  it('饮食记了三餐时首页显示 3 顿', () => {
    App.food.addItem(D, 'breakfast', 'a');
    App.food.addItem(D, 'lunch', 'b');
    App.food.addItem(D, 'dinner', 'c');
    assert.equal(App.domain.getHomeSummary(D).food.mealsLogged, 3);
  });

  it('游戏摘要读取本周时长与在玩游戏名', () => {
    const id = App.play.newGame({ name: '塞尔达', progress: '第三个神兽' });
    App.play.setWeekHours(id, 6, D);
    const s = App.domain.getHomeSummary(D);
    assert.equal(s.play.weekHours, 6);
    assert.equal(s.play.playingCount, 1);
    assert.equal(s.play.latest.name, '塞尔达');
  });
});