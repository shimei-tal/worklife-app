/* 咨询工作：客户 → 沟通记录 → 案子 */
window.App = window.App || {};
App.views = App.views || {};

App.consult = (function () {
  const CLIENT_STATUS = [
    { value: 'potential', label: '潜在' },
    { value: 'active', label: '合作中' },
    { value: 'closed', label: '已结束' }
  ];

  const CHANNELS = [
    { value: 'wechat', label: '微信' },
    { value: 'phone', label: '电话' },
    { value: 'meeting', label: '会议' }
  ];

  const STAGES = [
    { value: 'need', label: '了解需求' },
    { value: 'plan', label: '方案' },
    { value: 'exec', label: '执行' },
    { value: 'review', label: '复盘' },
    { value: 'closed', label: '结案' }
  ];

  function labelOf(list, v) {
    const f = list.filter(function (x) { return x.value === v; })[0];
    return f ? f.label : v;
  }

  function clientStatusLabel(v) { return labelOf(CLIENT_STATUS, v); }
  function channelLabel(v) { return labelOf(CHANNELS, v); }
  function stageLabel(v) { return labelOf(STAGES, v); }

  function clients() {
    return (App.store.read('consult').clients || []).filter(function (c) { return !c.deletedAt; });
  }

  function newClient(data) {
    const id = App.id.next('cl');
    App.store.update('consult', function (d) {
      d.clients.push({
        id: id,
        name: data.name,
        contact: data.contact || '',
        source: data.source || '',
        status: data.status || 'potential',
        note: data.note || '',
        nextFollowUpAt: data.nextFollowUpAt || null,
        createdAt: App.clock.nowIsoString(),
        updatedAt: App.clock.nowIsoString(),
        deletedAt: null
      });
    });
    return id;
  }

  function updateClient(id, patch) {
    App.store.update('consult', function (d) {
      (d.clients || []).forEach(function (c) {
        if (c.id !== id) return;
        Object.keys(patch).forEach(function (k) { c[k] = patch[k]; });
        c.updatedAt = App.clock.nowIsoString();
      });
    });
  }

  function deleteClient(id) {
    let removed = null;
    App.store.update('consult', function (d) {
      const idx = (d.clients || []).findIndex(function (c) { return c.id === id; });
      if (idx >= 0) { removed = d.clients[idx]; d.clients.splice(idx, 1); }
      d.logs = (d.logs || []).filter(function (l) { return l.clientId !== id; });
      d.cases = (d.cases || []).filter(function (c) { return c.clientId !== id; });
    });
    if (removed) App.ui.softDelete('consult', id, removed, removed.name);
    return !!removed;
  }

  function logsOf(clientId) {
    return (App.store.read('consult').logs || [])
      .filter(function (l) { return !l.deletedAt && l.clientId === clientId; })
      .sort(function (a, b) {
        if (a.at === b.at) return 0;
        return a.at < b.at ? 1 : -1; // 倒序
      });
  }

  function newLog(clientId, data) {
    const id = App.id.next('cm');
    App.store.update('consult', function (d) {
      d.logs.push({
        id: id,
        clientId: clientId,
        at: data.at || App.clock.todayIso(),
        channel: data.channel || 'wechat',
        points: data.points || '',
        nextStep: data.nextStep || '',
        nextStepTodayFlag: null,
        nextStepDone: false,
        createdAt: App.clock.nowIsoString(),
        updatedAt: App.clock.nowIsoString(),
        deletedAt: null
      });
    });
    return id;
  }

  function updateLog(id, patch) {
    App.store.update('consult', function (d) {
      (d.logs || []).forEach(function (l) {
        if (l.id !== id) return;
        Object.keys(patch).forEach(function (k) { l[k] = patch[k]; });
        l.updatedAt = App.clock.nowIsoString();
      });
    });
  }

  function deleteLog(id) {
    let removed = null;
    App.store.update('consult', function (d) {
      const idx = (d.logs || []).findIndex(function (l) { return l.id === id; });
      if (idx >= 0) { removed = d.logs[idx]; d.logs.splice(idx, 1); }
    });
    if (removed) App.ui.softDelete('consult', id, removed, removed.points);
    return !!removed;
  }

  function casesOf(clientId) {
    return (App.store.read('consult').cases || []).filter(function (c) {
      return !c.deletedAt && c.clientId === clientId;
    });
  }

  function newCase(clientId, data) {
    const id = App.id.next('cs');
    App.store.update('consult', function (d) {
      d.cases.push({
        id: id,
        clientId: clientId,
        name: data.name,
        stage: data.stage || 'need',
        stageNote: data.stageNote || '',
        nextAction: data.nextAction || '',
        dueDate: data.dueDate || null,
        createdAt: App.clock.nowIsoString(),
        updatedAt: App.clock.nowIsoString(),
        deletedAt: null
      });
    });
    return id;
  }

  function updateCase(id, patch) {
    App.store.update('consult', function (d) {
      (d.cases || []).forEach(function (c) {
        if (c.id !== id) return;
        Object.keys(patch).forEach(function (k) { c[k] = patch[k]; });
        c.updatedAt = App.clock.nowIsoString();
      });
    });
  }

  function deleteCase(id) {
    let removed = null;
    App.store.update('consult', function (d) {
      const idx = (d.cases || []).findIndex(function (c) { return c.id === id; });
      if (idx >= 0) { removed = d.cases[idx]; d.cases.splice(idx, 1); }
    });
    if (removed) App.ui.softDelete('consult', id, removed, removed.name);
    return !!removed;
  }

  /** 阶段推进：prev / next，两端不越界 */
  function stageIndex(v) {
    const i = STAGES.map(function (s) { return s.value; }).indexOf(v);
    return i < 0 ? 0 : i;
  }

  function shiftStage(caseId, delta) {
    const target = (App.store.read('consult').cases || []).filter(function (c) { return c.id === caseId; })[0];
    if (!target) return { ok: false, error: '案子不存在' };
    const next = Math.min(STAGES.length - 1, Math.max(0, stageIndex(target.stage) + delta));
    updateCase(caseId, { stage: STAGES[next].value });
    return { ok: true, stage: STAGES[next].value };
  }

  /** 本周待跟进：nextFollowUpAt 落在本周的客户 */
  function followUpThisWeek(date) {
    const day = date || App.clock.todayIso();
    const week = App.domain.weekRange(day);
    return clients().filter(function (c) {
      return c.nextFollowUpAt && c.nextFollowUpAt >= week.start && c.nextFollowUpAt < week.end;
    });
  }

  return {
    CLIENT_STATUS: CLIENT_STATUS,
    CHANNELS: CHANNELS,
    STAGES: STAGES,
    clientStatusLabel: clientStatusLabel,
    channelLabel: channelLabel,
    stageLabel: stageLabel,
    clients: clients,
    newClient: newClient,
    updateClient: updateClient,
    deleteClient: deleteClient,
    logsOf: logsOf,
    newLog: newLog,
    updateLog: updateLog,
    deleteLog: deleteLog,
    casesOf: casesOf,
    newCase: newCase,
    updateCase: updateCase,
    deleteCase: deleteCase,
    stageIndex: stageIndex,
    shiftStage: shiftStage,
    followUpThisWeek: followUpThisWeek
  };
})();