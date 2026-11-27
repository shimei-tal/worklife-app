/* 开发工作：项目 → 需求 → 卡点 → 笔记 */
window.App = window.App || {};
App.views = App.views || {};

App.dev = (function () {
  const PROJECT_STATUS = [
    { value: 'idea', label: '想法' },
    { value: 'doing', label: '进行中' },
    { value: 'paused', label: '暂停' },
    { value: 'done', label: '已完成' }
  ];

  const REQUEST_STATUS = [
    { value: 'todo', label: '待做' },
    { value: 'doing', label: '在做' },
    { value: 'blocked', label: '卡住' },
    { value: 'done', label: '完成' }
  ];

  const PRIORITY = [
    { value: '', label: '不设优先级' },
    { value: 'high', label: '高' },
    { value: 'mid', label: '中' },
    { value: 'low', label: '低' }
  ];

  function statusLabel(list, v) {
    const f = list.filter(function (x) { return x.value === v; })[0];
    return f ? f.label : v;
  }

  function projectStatusLabel(v) { return statusLabel(PROJECT_STATUS, v); }
  function requestStatusLabel(v) { return statusLabel(REQUEST_STATUS, v); }

  function projects(includeDeleted) {
    const dev = App.store.read('dev');
    return (dev.projects || []).filter(function (p) { return includeDeleted || !p.deletedAt; });
  }

  function requestsOf(projectId) {
    const dev = App.store.read('dev');
    return (dev.requests || []).filter(function (r) {
      return !r.deletedAt && r.projectId === projectId;
    });
  }

  function newProject(data) {
    const id = App.id.next('pj');
    App.store.update('dev', function (d) {
      d.projects.push({
        id: id,
        name: data.name,
        goal: data.goal || '',
        status: data.status || 'idea',
        createdAt: App.clock.nowIsoString(),
        updatedAt: App.clock.nowIsoString(),
        deletedAt: null
      });
    });
    return id;
  }

  function updateProject(id, patch) {
    App.store.update('dev', function (d) {
      (d.projects || []).forEach(function (p) {
        if (p.id !== id) return;
        Object.keys(patch).forEach(function (k) { p[k] = patch[k]; });
        p.updatedAt = App.clock.nowIsoString();
      });
    });
  }

  function deleteProject(id) {
    let removed = null;
    App.store.update('dev', function (d) {
      const idx = (d.projects || []).findIndex(function (p) { return p.id === id; });
      if (idx >= 0) { removed = d.projects[idx]; d.projects.splice(idx, 1); }
      // 连带把该项目下的需求一起进回收站
      d.requests = (d.requests || []).filter(function (r) { return r.projectId !== id; });
      if (d.notes) delete d.notes[id];
    });
    if (removed) App.ui.softDelete('dev', id, removed, removed.name);
    return !!removed;
  }

  function newRequest(projectId, data) {
    const id = App.id.next('rq');
    App.store.update('dev', function (d) {
      d.requests.push({
        id: id,
        projectId: projectId,
        title: data.title,
        status: data.status || 'todo',
        priority: data.priority || null,
        estimateHours: data.estimateHours === '' || data.estimateHours === undefined ? null : Number(data.estimateHours),
        blocker: data.blocker || '',
        todayFlag: null,
        createdAt: App.clock.nowIsoString(),
        updatedAt: App.clock.nowIsoString(),
        deletedAt: null
      });
    });
    return id;
  }

  /** 改状态：改成「卡住」时必须有卡点说明 */
  function updateRequest(id, patch) {
    if (patch.status === 'blocked') {
      const blocker = patch.blocker;
      const existing = (App.store.read('dev').requests || []).filter(function (r) { return r.id === id; })[0];
      const text = (blocker !== undefined ? blocker : (existing && existing.blocker) || '').trim();
      if (!text) return { ok: false, error: '状态改成「卡住」时，需要写一句卡在哪里' };
    }
    App.store.update('dev', function (d) {
      (d.requests || []).forEach(function (r) {
        if (r.id !== id) return;
        Object.keys(patch).forEach(function (k) { r[k] = patch[k]; });
        r.updatedAt = App.clock.nowIsoString();
      });
    });
    return { ok: true };
  }

  function deleteRequest(id) {
    let removed = null;
    App.store.update('dev', function (d) {
      const idx = (d.requests || []).findIndex(function (r) { return r.id === id; });
      if (idx >= 0) { removed = d.requests[idx]; d.requests.splice(idx, 1); }
    });
    if (removed) App.ui.softDelete('dev', id, removed, removed.title);
    return !!removed;
  }

  function getNote(projectId) {
    const dev = App.store.read('dev');
    return (dev.notes || {})[projectId] || '';
  }

  function saveNote(projectId, text) {
    App.store.update('dev', function (d) {
      if (!d.notes) d.notes = {};
      d.notes[projectId] = text;
    });
  }

  function blockedList(projectId) {
    return requestsOf(projectId).filter(function (r) { return r.status === 'blocked'; });
  }

  function otherList(projectId) {
    return requestsOf(projectId).filter(function (r) { return r.status !== 'blocked'; });
  }

  function doneCount(projectId) {
    return requestsOf(projectId).filter(function (r) { return r.status === 'done'; }).length;
  }

  return {
    PROJECT_STATUS: PROJECT_STATUS,
    REQUEST_STATUS: REQUEST_STATUS,
    PRIORITY: PRIORITY,
    projectStatusLabel: projectStatusLabel,
    requestStatusLabel: requestStatusLabel,
    projects: projects,
    requestsOf: requestsOf,
    newProject: newProject,
    updateProject: updateProject,
    deleteProject: deleteProject,
    newRequest: newRequest,
    updateRequest: updateRequest,
    deleteRequest: deleteRequest,
    getNote: getNote,
    saveNote: saveNote,
    blockedList: blockedList,
    otherList: otherList,
    doneCount: doneCount
  };
})();