/* store.js · 本地学习记录
 * 单一存储键：localStorage["ai-learn-progress-v1"]
 * 状态规则：模块状态由「是否访问 / 是否答完 / 是否手动标记」推导，不单独冗余保存。
 * 题目记录字段：revealed / answer / selfMark / correct(客观题判分) / revealedAt / updatedAt。
 * 笔记：state.notes = [{ id, moduleId, text, createdAt }]。
 */
(function (root) {
  'use strict';

  var KEY = 'ai-learn-progress-v1';
  var STATUS = ['not_started', 'in_progress', 'completed'];
  var STATUS_LABEL = { not_started: '未开始', in_progress: '进行中', completed: '已完成' };

  function course() {
    return root.AI_COURSE;
  }

  function blankState() {
    return { version: 1, moduleStatus: {}, questions: {}, notes: [], lastVisit: null, updatedAt: null };
  }

  function normalize(raw) {
    var state = blankState();
    if (!raw || typeof raw !== 'object') return state;
    if (raw.moduleStatus && typeof raw.moduleStatus === 'object') {
      Object.keys(raw.moduleStatus).forEach(function (k) {
        var v = raw.moduleStatus[k];
        if (v && typeof v === 'object' && STATUS.indexOf(v.status) >= 0) state.moduleStatus[k] = v;
      });
    }
    if (raw.questions && typeof raw.questions === 'object') {
      Object.keys(raw.questions).forEach(function (k) {
        var v = raw.questions[k];
        if (v && typeof v === 'object') state.questions[k] = v;
      });
    }
    if (Array.isArray(raw.notes)) {
      state.notes = raw.notes
        .filter(function (n) {
          return n && typeof n === 'object' && typeof n.text === 'string' && n.text.trim() !== '';
        })
        .map(function (n) {
          return {
            id: typeof n.id === 'string' ? n.id : 'note-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7),
            moduleId: typeof n.moduleId === 'string' ? n.moduleId : '',
            text: String(n.text),
            createdAt: n.createdAt || null
          };
        });
    }
    if (raw.lastVisit && typeof raw.lastVisit === 'object') state.lastVisit = raw.lastVisit;
    if (raw.updatedAt) state.updatedAt = raw.updatedAt;
    return state;
  }

  function available() {
    try {
      var probe = '__ai_learn_probe__';
      root.localStorage.setItem(probe, '1');
      root.localStorage.removeItem(probe);
      return true;
    } catch (e) {
      return false;
    }
  }

  var memory = null; // localStorage 不可用时的内存兜底

  function read() {
    if (!available()) return memory ? normalize(memory) : blankState();
    try {
      var raw = root.localStorage.getItem(KEY);
      if (!raw) return blankState();
      return normalize(JSON.parse(raw));
    } catch (e) {
      return blankState();
    }
  }

  function write(state) {
    state.version = 1;
    state.updatedAt = nowIso();
    memory = JSON.parse(JSON.stringify(state));
    if (!available()) return false;
    try {
      root.localStorage.setItem(KEY, JSON.stringify(state));
      return true;
    } catch (e) {
      return false;
    }
  }

  function nowIso() {
    var d = new Date();
    var pad = function (n) {
      return n < 10 ? '0' + n : String(n);
    };
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
  }

  function moduleById(moduleId) {
    var list = (course() && course().modules) || [];
    for (var i = 0; i < list.length; i += 1) if (list[i].id === moduleId) return list[i];
    return null;
  }

  /* ---------- 题目级记录 ---------- */

  function getQuestion(qid) {
    var state = read();
    return state.questions[qid] || null;
  }

  function updateQuestion(qid, patch) {
    var state = read();
    var rec = state.questions[qid] || {};
    Object.keys(patch).forEach(function (k) {
      rec[k] = patch[k];
    });
    rec.updatedAt = nowIso();
    state.questions[qid] = rec;
    write(state);
    return rec;
  }

  function markRevealed(qid, revealed) {
    var rec = getQuestion(qid) || {};
    var patch = { revealed: !!revealed };
    // 首次显示答案的时间单独记录，之后重复展开不会漂移，学习曲线据此统计
    if (revealed && !rec.revealedAt) patch.revealedAt = nowIso();
    return updateQuestion(qid, patch);
  }

  function setAnswer(qid, answer) {
    return updateQuestion(qid, { answer: answer });
  }

  function setSelfMark(qid, mark) {
    return updateQuestion(qid, { selfMark: mark || null });
  }

  /* 客观题（选择/判断/匹配/排序）提交后的自动判分结果 */
  function markObjective(qid, correct) {
    return updateQuestion(qid, { correct: correct === true || correct === false ? correct : null });
  }

  function clearQuestion(qid) {
    var state = read();
    delete state.questions[qid];
    write(state);
  }

  /* ---------- 阅读笔记 ---------- */

  function getNotes() {
    return read().notes.slice().sort(function (a, b) {
      return String(a.createdAt || '') < String(b.createdAt || '') ? -1 : 1;
    });
  }

  function addNote(moduleId, text) {
    var state = read();
    var note = {
      id: 'note-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7),
      moduleId: moduleId || '',
      text: String(text).trim(),
      createdAt: nowIso()
    };
    state.notes.push(note);
    write(state);
    return note;
  }

  function removeNote(id) {
    var state = read();
    state.notes = state.notes.filter(function (n) {
      return n.id !== id;
    });
    write(state);
  }

  /* ---------- 模块级状态 ---------- */

  function answeredCount(moduleId) {
    var m = moduleById(moduleId);
    if (!m) return 0;
    var state = read();
    var n = 0;
    m.exercises.forEach(function (q) {
      var rec = state.questions[q.id];
      if (rec && rec.revealed) n += 1;
    });
    return n;
  }

  function computeStatus(moduleId) {
    var m = moduleById(moduleId);
    if (!m) return 'not_started';
    var state = read();
    var meta = state.moduleStatus[moduleId] || {};
    if (meta.status === 'completed') return 'completed';
    if (meta.status === 'in_progress') {
      if (answeredCount(moduleId) >= m.exercises.length) return 'completed';
      return 'in_progress';
    }
    if (answeredCount(moduleId) >= m.exercises.length) return 'completed';
    if (answeredCount(moduleId) > 0) return 'in_progress';
    return 'not_started';
  }

  function visitModule(moduleId) {
    var state = read();
    var meta = state.moduleStatus[moduleId] || {};
    var changed = false;
    if (!meta.firstVisitAt) {
      meta.firstVisitAt = nowIso();
      changed = true;
    }
    if (meta.status !== 'completed' && meta.status !== 'in_progress') {
      meta.status = 'in_progress';
      changed = true;
      if (!meta.startedAt) meta.startedAt = nowIso();
    }
    meta.lastVisitAt = nowIso();
    state.moduleStatus[moduleId] = meta;
    state.lastVisit = { moduleId: moduleId, time: meta.lastVisitAt };
    write(state);
    return meta;
  }

  function refreshStatus(moduleId) {
    var state = read();
    var meta = state.moduleStatus[moduleId] || {};
    var status = computeStatus(moduleId);
    var changed = false;
    if (meta.status !== status) {
      meta.status = status;
      changed = true;
      if (status === 'completed' && !meta.completedAt) meta.completedAt = nowIso();
    }
    state.moduleStatus[moduleId] = meta;
    if (changed) {
      state.lastVisit = state.lastVisit || { moduleId: moduleId, time: nowIso() };
      write(state);
    }
    return status;
  }

  function setManualComplete(moduleId, completed) {
    var state = read();
    var meta = state.moduleStatus[moduleId] || {};
    meta.manual = !!completed;
    meta.status = completed ? 'completed' : 'in_progress';
    if (completed && !meta.completedAt) meta.completedAt = nowIso();
    if (!completed) delete meta.completedAt;
    state.moduleStatus[moduleId] = meta;
    state.lastVisit = state.lastVisit || { moduleId: moduleId, time: nowIso() };
    write(state);
    return meta.status;
  }

  function isManualComplete(moduleId) {
    var state = read();
    var meta = state.moduleStatus[moduleId] || {};
    return !!meta.manual;
  }

  function statusLabel(status) {
    return STATUS_LABEL[status] || '未开始';
  }

  /* ---------- 闯关：关卡序号、星级、解锁 ---------- */

  function levelIndex(moduleId) {
    var list = (course() && course().modules) || [];
    for (var i = 0; i < list.length; i += 1) if (list[i].id === moduleId) return i + 1;
    return 0;
  }

  function starFor(correct, wrong) {
    var judged = correct + wrong;
    if (judged === 0) return 1; // 通关但没自评，保底 1 星
    var rate = correct / judged;
    if (rate >= 0.9) return 3;
    if (rate >= 0.7) return 2;
    return 1;
  }

  function moduleStats(moduleId) {
    var m = moduleById(moduleId);
    if (!m) return null;
    var state = read();
    var revealed = 0;
    var correct = 0;
    var wrong = 0;
    m.exercises.forEach(function (q) {
      var rec = state.questions[q.id];
      if (!rec) return;
      if (rec.revealed) revealed += 1;
      if (rec.correct === true || rec.selfMark === 'correct') correct += 1;
      else if (rec.correct === false || rec.selfMark === 'wrong') wrong += 1;
    });
    var status = computeStatus(moduleId);
    var completed = status === 'completed';
    return {
      id: moduleId,
      index: levelIndex(moduleId),
      total: m.exercises.length,
      revealed: revealed,
      correct: correct,
      wrong: wrong,
      status: status,
      completed: completed,
      stars: completed ? starFor(correct, wrong) : 0
    };
  }

  function isUnlocked(moduleId) {
    var idx = levelIndex(moduleId);
    if (!idx) return false;
    if (idx === 1) return true;
    var list = course().modules;
    var prev = list[idx - 2];
    return !!prev && computeStatus(prev.id) === 'completed';
  }

  function levelSummary() {
    var mods = (course() && course().modules) || [];
    return mods.map(function (m) {
      var s = moduleStats(m.id);
      s.unlocked = isUnlocked(m.id);
      return s;
    });
  }

  /* ---------- 学习曲线：按首次显示答案时间的时间线 ---------- */

  function timeline() {
    var state = read();
    var out = [];
    Object.keys(state.questions).forEach(function (qid) {
      var rec = state.questions[qid];
      if (!rec || !rec.revealed) return;
      var at = rec.revealedAt || rec.updatedAt;
      if (!at) return;
      out.push({ qid: qid, at: String(at) });
    });
    out.sort(function (a, b) {
      return a.at < b.at ? -1 : a.at > b.at ? 1 : 0;
    });
    return out;
  }

  /* ---------- 页面渲染 ---------- */

  function setBadge(el, status) {
    if (!el) return;
    el.setAttribute('data-status', status);
    el.textContent = statusLabel(status);
  }

  function renderHome() {
    var mods = (course() && course().modules) || [];
    mods.forEach(function (m) {
      var status = computeStatus(m.id);
      var done = answeredCount(m.id);
      Array.prototype.forEach.call(document.querySelectorAll('[data-module-card="' + m.id + '"]'), function (card) {
        setBadge(card.querySelector('[data-role="card-status"]'), status);
        var p = card.querySelector('[data-role="card-progress"]');
        if (p) p.textContent = done + ' / ' + m.exercises.length + ' 题';
      });
      Array.prototype.forEach.call(document.querySelectorAll('[data-plan-item="' + m.id + '"]'), function (item) {
        setBadge(item.querySelector('[data-role="plan-status"]'), status);
        var p = item.querySelector('[data-role="plan-progress"]');
        if (p) p.textContent = done + ' / ' + m.exercises.length + ' 题';
      });
    });
  }

  function refreshModuleHeader(moduleId) {
    var m = moduleById(moduleId);
    var status = refreshStatus(moduleId);
    var badge = document.querySelector('[data-role="module-status"]');
    setBadge(badge, status);
    var progress = document.querySelector('[data-role="module-progress"]');
    if (progress && m) {
      progress.textContent = '已完成 ' + answeredCount(moduleId) + ' / ' + m.exercises.length + ' 题';
    }
    var fill = document.querySelector('[data-role="section-progress-fill"]');
    if (fill && m) {
      fill.style.width = (answeredCount(moduleId) / m.exercises.length) * 100 + '%';
    }
    var btn = document.querySelector('[data-role="toggle-complete"]');
    if (btn) {
      btn.textContent = isManualComplete(moduleId) ? '取消「已完成」标记' : '手动标记为已完成';
    }
    return status;
  }

  function lastVisit() {
    return read().lastVisit;
  }

  function reset() {
    var state = blankState();
    write(state);
    return state;
  }

  function exportState() {
    return read();
  }

  function replaceState(state) {
    return write(normalize(state));
  }

  root.AIStore = {
    KEY: KEY,
    available: available,
    read: read,
    write: write,
    nowIso: nowIso,
    getQuestion: getQuestion,
    updateQuestion: updateQuestion,
    markRevealed: markRevealed,
    setAnswer: setAnswer,
    setSelfMark: setSelfMark,
    markObjective: markObjective,
    clearQuestion: clearQuestion,
    getNotes: getNotes,
    addNote: addNote,
    removeNote: removeNote,
    visitModule: visitModule,
    computeStatus: computeStatus,
    refreshStatus: refreshStatus,
    setManualComplete: setManualComplete,
    isManualComplete: isManualComplete,
    answeredCount: answeredCount,
    statusLabel: statusLabel,
    levelIndex: levelIndex,
    moduleStats: moduleStats,
    isUnlocked: isUnlocked,
    levelSummary: levelSummary,
    timeline: timeline,
    renderHome: renderHome,
    refreshModuleHeader: refreshModuleHeader,
    lastVisit: lastVisit,
    reset: reset,
    exportState: exportState,
    replaceState: replaceState
  };
})(typeof window !== 'undefined' ? window : globalThis);
