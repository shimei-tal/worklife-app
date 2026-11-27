/* 领域层：跨模块派生与回写。所有跨模块联动只在这里实现，模块层只调用。
   纯逻辑，不依赖 DOM。 */
window.App = window.App || {};

App.domain = (function () {
  const store = function () { return App.store; };
  const clock = function () { return App.clock; };

  const SOURCE_LABEL = { media: '自媒体', dev: '开发', consult: '咨询' };
  const SOURCE_ICON = { media: 'media', dev: 'dev', consult: 'consult' };

  function prefsWeekStart() {
    const prefs = App.store.read('prefs') || {};
    return prefs.weekStart === 0 ? 0 : 1;
  }

  function prefsFitnessGoal() {
    const prefs = App.store.read('prefs') || {};
    const n = Number(prefs.fitnessGoal);
    return Number.isFinite(n) && n > 0 ? n : 2;
  }

  /* ---------- 今日计划合并 ---------- */

  /** 某天来自其它模块的条目标记（todayFlag === date） */
  function collectFlagged(date) {
    const out = [];

    const media = App.store.read('media');
    (media.cards || []).forEach(function (card) {
      if (card.todayFlag === date) {
        out.push({
          key: 'media:' + card.id,
          module: 'media',
          refId: card.id,
          title: card.title || '（未命名内容）',
          note: card.platform ? card.platform : '',
          done: card.column === 'published',
          source: 'media'
        });
      }
    });

    const dev = App.store.read('dev');
    (dev.requests || []).forEach(function (req) {
      if (req.todayFlag === date) {
        const project = (dev.projects || []).filter(function (p) { return p.id === req.projectId; })[0];
        out.push({
          key: 'dev:' + req.id,
          module: 'dev',
          refId: req.id,
          title: req.title || '（未命名需求）',
          note: project ? project.name : '',
          done: req.status === 'done',
          source: 'dev'
        });
      }
    });

    const consult = App.store.read('consult');
    (consult.logs || []).forEach(function (log) {
      if (log.nextStepTodayFlag === date && log.nextStep) {
        const client = (consult.clients || []).filter(function (c) { return c.id === log.clientId; })[0];
        out.push({
          key: 'consult:' + log.id,
          module: 'consult',
          refId: log.id,
          title: log.nextStep,
          note: client ? client.name : '',
          done: !!log.nextStepDone,
          source: 'consult'
        });
      }
    });

    return out;
  }

  function manualPlanItems(date) {
    const plan = App.store.read('plan');
    return (plan.items || [])
      .filter(function (it) { return it.date === date; })
      .map(function (it) {
        return {
          key: 'plan:' + it.id,
          module: 'plan',
          refId: it.id,
          title: it.title || '（未命名事项）',
          note: it.note || '',
          time: it.time || null,
          priority: it.priority || null,
          done: !!it.done,
          source: 'plan',
          item: it
        };
      });
  }

  function sortPlanEntries(list) {
    return list.slice().sort(function (a, b) {
      const at = a.time ? 1 : 0;
      const bt = b.time ? 1 : 0;
      if (at !== bt) return bt - at;
      if (a.time && b.time && a.time !== b.time) return a.time < b.time ? -1 : 1;
      const ac = (a.item && a.item.createdAt) || '';
      const bc = (b.item && b.item.createdAt) || '';
      if (ac !== bc) return ac < bc ? -1 : 1;
      return 0;
    });
  }

  /** 今日计划统一列表：手工条目 + 各模块标记 */
  function getTodayPlan(date) {
    const day = date || App.clock.todayIso();
    const merged = manualPlanItems(day).concat(collectFlagged(day));
    return sortPlanEntries(merged);
  }

  function getYesterdayPendingCount(date) {
    const day = date || App.clock.todayIso();
    const y = App.clock.addDays(day, -1);
    const plan = App.store.read('plan');
    const manual = (plan.items || []).filter(function (it) { return it.date === y && !it.done; }).length;
    const flagged = collectFlagged(y).filter(function (e) { return !e.done; }).length;
    return manual + flagged;
  }

  /* ---------- 今天做开关 ---------- */

  function setTodayFlag(kind, refId, date) {
    if (kind === 'media') {
      App.store.update('media', function (data) {
        (data.cards || []).forEach(function (c) { if (c.id === refId) c.todayFlag = date || null; });
      });
    } else if (kind === 'dev') {
      App.store.update('dev', function (data) {
        (data.requests || []).forEach(function (r) { if (r.id === refId) r.todayFlag = date || null; });
      });
    } else if (kind === 'consult') {
      App.store.update('consult', function (data) {
        (data.logs || []).forEach(function (l) {
          if (l.id === refId) {
            l.nextStepTodayFlag = date || null;
            if (!date) l.nextStepDone = false;
          }
        });
      });
    } else {
      throw new Error('不支持把「' + kind + '」标成今天做');
    }
  }

  function clearTodayFlag(kind, refId) { setTodayFlag(kind, refId, null); }

  /* ---------- 完成回写 ---------- */

  /**
   * 勾选 / 取消勾选一条计划条目。
   * 手工条目改自身；来源条目回写源条目的完成状态。
   * 返回 { ok, error }
   */
  function togglePlanDone(entry, date) {
    if (!entry) return { ok: false, error: '条目不存在' };
    const next = !entry.done;

    if (entry.module === 'plan') {
      App.store.update('plan', function (data) {
        (data.items || []).forEach(function (it) {
          if (it.id === entry.refId) {
            it.done = next;
            it.doneAt = next ? App.clock.nowIsoString() : null;
            it.updatedAt = App.clock.nowIsoString();
          }
        });
      });
      return { ok: true };
    }

    if (entry.module === 'media') {
      App.store.update('media', function (data) {
        (data.cards || []).forEach(function (c) {
          if (c.id !== entry.refId) return;
          if (next) {
            c.columnBeforeDone = c.column === 'published' ? null : c.column;
            c.column = 'published';
            if (!c.publishedAt) c.publishedAt = date || App.clock.todayIso();
          } else if (c.columnBeforeDone) {
            c.column = c.columnBeforeDone;
            c.columnBeforeDone = null;
          }
          c.updatedAt = App.clock.nowIsoString();
        });
      });
      return { ok: true };
    }

    if (entry.module === 'dev') {
      App.store.update('dev', function (data) {
        (data.requests || []).forEach(function (r) {
          if (r.id !== entry.refId) return;
          if (next) {
            r.statusBeforeDone = r.status === 'done' ? null : r.status;
            r.status = 'done';
          } else if (r.statusBeforeDone) {
            r.status = r.statusBeforeDone;
            r.statusBeforeDone = null;
          }
          r.updatedAt = App.clock.nowIsoString();
        });
      });
      return { ok: true };
    }

    if (entry.module === 'consult') {
      App.store.update('consult', function (data) {
        (data.logs || []).forEach(function (l) {
          if (l.id !== entry.refId) return;
          l.nextStepDone = next;
          l.updatedAt = App.clock.nowIsoString();
        });
      });
      return { ok: true };
    }

    return { ok: false, error: '未知来源：' + entry.module };
  }

  /* ---------- 顺延 ---------- */

  /** 把 from 当天未完成的条目整体顺延到 to */
  function rolloverPlan(from, to) {
    let count = 0;

    App.store.update('plan', function (data) {
      (data.items || []).forEach(function (it) {
        if (it.date === from && !it.done) {
          it.date = to;
          it.updatedAt = App.clock.nowIsoString();
          count++;
        }
      });
    });

    const flagged = collectFlagged(from).filter(function (e) { return !e.done; });
    flagged.forEach(function (e) {
      setTodayFlag(e.module, e.refId, to);
      count++;
    });

    return count;
  }

  /** 单条移动日期（来源条目改标记日期） */
  function movePlanEntry(entry, toDate) {
    if (entry.module === 'plan') {
      App.store.update('plan', function (data) {
        (data.items || []).forEach(function (it) {
          if (it.id === entry.refId) {
            it.date = toDate;
            it.updatedAt = App.clock.nowIsoString();
          }
        });
      });
    } else {
      setTodayFlag(entry.module, entry.refId, toDate);
    }
    return { ok: true };
  }

  /** 删除手工计划条目（来源条目不可删） */
  function deletePlanItem(id) {
    let removed = null;
    App.store.update('plan', function (data) {
      const idx = (data.items || []).findIndex(function (it) { return it.id === id; });
      if (idx >= 0) {
        removed = data.items[idx];
        data.items.splice(idx, 1);
      }
    });
    if (removed) App.ui.softDelete('plan', id, removed, removed.title);
    return !!removed;
  }

  /* ---------- 首页摘要 ---------- */

  function weekRange(date) {
    const ws = prefsWeekStart();
    const start = App.clock.weekStartIso(date, ws);
    return { start: start, end: App.clock.addDays(start, 7) };
  }

  function monthRange(date) {
    const start = App.clock.startOfMonth(date);
    const end = App.clock.startOfNextMonth(date);
    return { start: start, end: end };
  }

  function getHomeSummary(date) {
    const day = date || App.clock.todayIso();
    const week = weekRange(day);
    const month = monthRange(day);

    // 自媒体
    const media = App.store.read('media');
    const publishedInWeek = (media.cards || []).filter(function (c) {
      return c.column === 'published' && c.publishedAt && c.publishedAt.slice(0, 10) >= week.start && c.publishedAt.slice(0, 10) < week.end;
    }).length;
    const readyCount = (media.cards || []).filter(function (c) { return c.column === 'ready'; }).length;
    const weekRecords = App.table.inRange(media.records || [], week.start, week.end);
    const lastWeekRecords = App.table.inRange(media.records || [], App.clock.addDays(week.start, -7), week.start);
    const weekViews = App.table.sumOf(weekRecords, 'views');
    const lastWeekViews = App.table.sumOf(lastWeekRecords, 'views');

    // 开发
    const dev = App.store.read('dev');
    const doingProjects = (dev.projects || []).filter(function (p) { return p.status === 'doing'; }).length;
    const doneInWeek = (dev.requests || []).filter(function (r) {
      return r.status === 'done' && r.updatedAt && r.updatedAt >= week.start;
    }).length;

    // 咨询
    const consult = App.store.read('consult');
    const logsInWeek = (consult.logs || []).filter(function (l) {
      return l.at && l.at >= week.start && l.at < week.end;
    }).length;
    const activeCases = (consult.cases || []).filter(function (c) { return c.stage !== 'closed'; }).length;

    // 健身
    const fitness = App.store.read('fitness');
    const fitnessGoal = prefsFitnessGoal();
    const trainedInWeek = (fitness.records || []).filter(function (r) {
      return r.date >= week.start && r.date < week.end;
    }).length;

    // 饮食
    const food = App.store.read('food');
    const todayMeals = (food.days || {})[day] || {};
    let mealsLogged = 0;
    ['breakfast', 'lunch', 'dinner'].forEach(function (k) {
      if ((todayMeals[k] || []).length) mealsLogged++;
    });

    // 游戏
    const play = App.store.read('play');
    const wk = App.clock.weekKey(day);
    const playingCount = (play.playing || []).filter(function (g) { return g.status === 'playing'; }).length;
    const weekHours = (play.playing || []).reduce(function (acc, g) {
      return acc + (Number((g.weekHours || {})[wk]) || 0);
    }, 0);
    const latestPlaying = (play.playing || []).filter(function (g) { return g.status === 'playing'; })[0];

    // 今日计划
    const plan = getTodayPlan(day);
    const planTotal = plan.length;
    const planDone = plan.filter(function (e) { return e.done; }).length;

    return {
      date: day,
      plan: {
        total: planTotal,
        done: planDone,
        pending: plan.filter(function (e) { return !e.done; })
      },
      media: {
        publishedInWeek: publishedInWeek,
        readyCount: readyCount,
        weekViews: weekViews,
        lastWeekViews: lastWeekViews,
        viewsCompare: App.table.compare(weekViews, lastWeekViews)
      },
      dev: { doingProjects: doingProjects, doneInWeek: doneInWeek },
      consult: { logsInWeek: logsInWeek, activeCases: activeCases },
      fitness: { trainedInWeek: trainedInWeek, goal: fitnessGoal },
      food: { mealsLogged: mealsLogged },
      play: { playingCount: playingCount, weekHours: weekHours, latest: latestLatest(latestPlaying) }
    };
  }

  function latestLatest(game) {
    if (!game) return null;
    return { name: game.name, progress: game.progress || '' };
  }

  /* ---------- 快速备忘转任务 ---------- */

  function convertMemo(memoId, target, extra) {
    const memo = App.store.read('memo');
    const item = (memo.items || []).filter(function (m) { return m.id === memoId; })[0];
    if (!item) return { ok: false, error: '备忘不存在' };
    if (item.convertedTo) return { ok: false, error: '这条备忘已经转过了' };

    let refId = null;
    const today = App.clock.todayIso();

    if (target === 'plan') {
      refId = App.id.next('pl');
      App.store.update('plan', function (data) {
        data.items.push({
          id: refId,
          title: item.content,
          date: (extra && extra.date) || today,
          time: (extra && extra.time) || null,
          priority: null,
          note: '',
          done: false,
          doneAt: null,
          createdAt: App.clock.nowIsoString(),
          updatedAt: App.clock.nowIsoString(),
          deletedAt: null
        });
      });
    } else if (target === 'media') {
      refId = App.id.next('mc');
      App.store.update('media', function (data) {
        data.cards.push({
          id: refId,
          title: item.content,
          platform: '',
          form: 'article',
          column: 'idea',
          plannedDate: null,
          publishedAt: null,
          link: '',
          note: '',
          todayFlag: null,
          createdAt: App.clock.nowIsoString(),
          updatedAt: App.clock.nowIsoString(),
          deletedAt: null
        });
      });
    } else if (target === 'dev') {
      refId = App.id.next('rq');
      const dev = App.store.read('dev');
      let projectId = (extra && extra.projectId) || (dev.projects[0] && dev.projects[0].id) || null;
      if (!projectId) {
        projectId = App.id.next('pj');
        App.store.update('dev', function (data) {
          data.projects.push({
            id: projectId,
            name: '收件箱项目',
            goal: '从快速备忘汇入的需求先放这里',
            status: 'idea',
            createdAt: App.clock.nowIsoString(),
            updatedAt: App.clock.nowIsoString(),
            deletedAt: null
          });
        });
      }
      App.store.update('dev', function (data) {
        data.requests.push({
          id: refId,
          projectId: projectId,
          title: item.content,
          status: 'todo',
          priority: null,
          estimateHours: null,
          blocker: '',
          todayFlag: null,
          createdAt: App.clock.nowIsoString(),
          updatedAt: App.clock.nowIsoString(),
          deletedAt: null
        });
      });
    } else if (target === 'consult') {
      refId = App.id.next('cl');
      App.store.update('consult', function (data) {
        data.clients.push({
          id: refId,
          name: item.content,
          contact: '',
          source: '快速备忘',
          status: 'potential',
          note: '',
          nextFollowUpAt: null,
          createdAt: App.clock.nowIsoString(),
          updatedAt: App.clock.nowIsoString(),
          deletedAt: null
        });
      });
    } else if (target === 'play') {
      refId = App.id.next('gw');
      App.store.update('play', function (data) {
        data.wishlist.push({
          id: refId,
          name: item.content,
          createdAt: App.clock.nowIsoString(),
          deletedAt: null
        });
      });
    } else if (target === 'food') {
      refId = null;
      App.store.update('food', function (data) {
        const day = today;
        if (!data.days[day]) data.days[day] = { breakfast: [], lunch: [], dinner: [], snack: [] };
        data.days[day].snack.push(item.content);
      });
    } else if (target === 'fitness') {
      refId = null;
      return { ok: false, error: '健身记录请直接在健身模块打卡' };
    } else {
      return { ok: false, error: '不支持转到：' + target };
    }

    App.store.update('memo', function (data) {
      (data.items || []).forEach(function (m) {
        if (m.id === memoId) {
          m.convertedTo = { type: target, refId: refId };
          m.updatedAt = App.clock.nowIsoString();
        }
      });
    });

    return { ok: true, refId: refId, target: target };
  }

  return {
    getTodayPlan: getTodayPlan,
    collectFlagged: collectFlagged,
    getYesterdayPendingCount: getYesterdayPendingCount,
    setTodayFlag: setTodayFlag,
    clearTodayFlag: clearTodayFlag,
    togglePlanDone: togglePlanDone,
    rolloverPlan: rolloverPlan,
    movePlanEntry: movePlanEntry,
    deletePlanItem: deletePlanItem,
    getHomeSummary: getHomeSummary,
    convertMemo: convertMemo,
    weekRange: weekRange,
    monthRange: monthRange,
    prefsWeekStart: prefsWeekStart,
    prefsFitnessGoal: prefsFitnessGoal,
    SOURCE_LABEL: SOURCE_LABEL,
    SOURCE_ICON: SOURCE_ICON
  };
})();