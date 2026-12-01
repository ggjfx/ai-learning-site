/* backup.js · 本地备份导出与恢复
 * 备份内容只含学习记录，不含网页程序本身；只在本机文件系统流转，不上传云端。
 */
(function (root) {
  'use strict';

  var SCHEMA = 'ai-learn-backup';
  var VERSION = 1;
  var STORE = null;

  function course() {
    return root.AI_COURSE;
  }

  function pad(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function stamp(d) {
    return (
      d.getFullYear() +
      pad(d.getMonth() + 1) +
      pad(d.getDate()) +
      '-' +
      pad(d.getHours()) +
      pad(d.getMinutes())
    );
  }

  function backupFileName(date) {
    return 'ai-learn-backup-' + stamp(date || new Date()) + '.json';
  }

  function buildBackup(state, now) {
    return {
      schema: SCHEMA,
      version: VERSION,
      app: (course() && course().meta && course().meta.title) || 'AI 学习网页',
      exportedAt: (now || new Date()).toISOString(),
      data: state
    };
  }

  function validMap() {
    var modules = {};
    var questions = {};
    ((course() && course().modules) || []).forEach(function (m) {
      modules[m.id] = true;
      m.exercises.forEach(function (q) {
        questions[q.id] = { moduleId: m.id, type: q.type };
      });
    });
    return { modules: modules, questions: questions };
  }

  function parseBackup(text) {
    var obj;
    try {
      obj = JSON.parse(text);
    } catch (e) {
      return { ok: false, error: '文件不是有效的 JSON 文本' };
    }
    if (!obj || typeof obj !== 'object') {
      return { ok: false, error: '文件内容为空或格式不正确' };
    }
    if (obj.schema !== SCHEMA) {
      return { ok: false, error: '不是本平台的备份文件（schema 不匹配）' };
    }
    if (obj.version !== VERSION) {
      return { ok: false, error: '备份版本不兼容（期望 ' + VERSION + '，实际 ' + obj.version + '）' };
    }
    if (!obj.data || typeof obj.data !== 'object') {
      return { ok: false, error: '备份文件缺少学习记录数据' };
    }

    var maps = validMap();
    var clean = { version: 1, moduleStatus: {}, questions: {}, notes: [], lastVisit: null, updatedAt: null };
    var state = obj.data;
    var dropped = 0;

    if (state.moduleStatus && typeof state.moduleStatus === 'object') {
      Object.keys(state.moduleStatus).forEach(function (id) {
        var meta = state.moduleStatus[id];
        if (!maps.modules[id] || !meta || typeof meta !== 'object') {
          dropped += 1;
          return;
        }
        var status = ['not_started', 'in_progress', 'completed'].indexOf(meta.status) >= 0 ? meta.status : 'not_started';
        clean.moduleStatus[id] = {
          status: status,
          firstVisitAt: typeof meta.firstVisitAt === 'string' ? meta.firstVisitAt : null,
          lastVisitAt: typeof meta.lastVisitAt === 'string' ? meta.lastVisitAt : null,
          completedAt: typeof meta.completedAt === 'string' ? meta.completedAt : null,
          manual: !!meta.manual
        };
      });
    }

    if (state.questions && typeof state.questions === 'object') {
      Object.keys(state.questions).forEach(function (qid) {
        var rec = state.questions[qid];
        if (!maps.questions[qid] || !rec || typeof rec !== 'object') {
          dropped += 1;
          return;
        }
        var out = {};
        if (rec.revealed) out.revealed = true;
        if (typeof rec.answer === 'string' || typeof rec.answer === 'number') out.answer = rec.answer;
        if (Array.isArray(rec.answer)) {
          out.answer = rec.answer.map(function (v) {
            return typeof v === 'number' ? v : String(v == null ? '' : v);
          });
        }
        if (rec.selfMark === 'correct' || rec.selfMark === 'wrong') out.selfMark = rec.selfMark;
        if (rec.correct === true || rec.correct === false) out.correct = rec.correct;
        clean.questions[qid] = out;
      });
    }

    if (Array.isArray(state.notes)) {
      state.notes.forEach(function (n) {
        if (!n || typeof n !== 'object') return;
        if (typeof n.text !== 'string' || n.text.trim() === '') return;
        clean.notes.push({
          id: typeof n.id === 'string' ? n.id : 'note-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7),
          moduleId: typeof n.moduleId === 'string' ? n.moduleId : '',
          text: n.text,
          createdAt: typeof n.createdAt === 'string' ? n.createdAt : null
        });
      });
    }

    if (state.lastVisit && typeof state.lastVisit === 'object' && maps.modules[state.lastVisit.moduleId]) {
      clean.lastVisit = {
        moduleId: state.lastVisit.moduleId,
        time: typeof state.lastVisit.time === 'string' ? state.lastVisit.time : null
      };
    }

    return {
      ok: true,
      data: clean,
      stats: {
        modules: Object.keys(clean.moduleStatus).length,
        questions: Object.keys(clean.questions).length,
        notes: clean.notes.length,
        dropped: dropped
      },
      exportedAt: obj.exportedAt || null,
      app: obj.app || null
    };
  }

  function status(text) {
    var el = document.querySelector('[data-role="backup-status"]');
    if (el) el.textContent = text;
  }

  function toast(text) {
    if (root.AIApp && root.AIApp.toast) root.AIApp.toast(text);
  }

  /* ---------- 导出 ---------- */

  function exportBackup() {
    var state = STORE.exportState();
    var payload = buildBackup(state);
    var json = JSON.stringify(payload, null, 2);
    var name = backupFileName(new Date());
    var blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
    root.setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 3000);
    var count = Object.keys(state.questions || {}).length;
    var noteCount = (state.notes || []).length;
    status('已导出备份：' + name + '（含 ' + count + ' 条题目记录、' + noteCount + ' 条笔记）');
    toast('备份已导出：' + name);
    return { name: name, json: json };
  }

  /* ---------- 恢复 ---------- */

  function applyParsed(parsed) {
    STORE.replaceState(parsed.data);
    render();
    status('已从备份恢复：' + parsed.stats.questions + ' 条题目记录，' + parsed.stats.modules + ' 个模块状态，' + parsed.stats.notes + ' 条笔记');
    toast('备份已恢复');
  }

  function restoreFromText(text, options) {
    options = options || {};
    var parsed = parseBackup(text);
    if (!parsed.ok) {
      status('恢复失败：' + parsed.error + '（当前记录未改动）');
      toast('恢复失败：' + parsed.error);
      return parsed;
    }
    if (!options.skipConfirm) {
      var current = STORE.exportState();
      var curCount = Object.keys(current.questions || {}).length;
      var msg =
        '恢复后将覆盖当前学习记录：\n当前 ' + curCount + ' 条题目记录 → 备份 ' + parsed.stats.questions + ' 条题目记录。\n\n确定继续吗？';
      var confirmed = root.confirm(msg);
      if (!confirmed) {
        status('已取消恢复，当前记录未改动。');
        return { ok: false, canceled: true, error: '已取消恢复' };
      }
    }
    applyParsed(parsed);
    return parsed;
  }

  function readFile(file, done) {
    var reader = new FileReader();
    reader.onload = function () {
      done(String(reader.result || ''));
    };
    reader.onerror = function () {
      status('恢复失败：文件读取失败');
      toast('恢复失败：文件读取失败');
      done(null);
    };
    reader.readAsText(file, 'utf-8');
  }

  /* ---------- 页面渲染 ---------- */

  function formatTime(iso) {
    if (!iso) return '—';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return iso;
    return (
      d.getFullYear() +
      '-' +
      pad(d.getMonth() + 1) +
      '-' +
      pad(d.getDate()) +
      ' ' +
      pad(d.getHours()) +
      ':' +
      pad(d.getMinutes())
    );
  }

  function moduleName(moduleId) {
    var mods = (course() && course().modules) || [];
    for (var i = 0; i < mods.length; i += 1) {
      if (mods[i].id === moduleId) return mods[i].no + '：' + mods[i].navTitle;
    }
    return moduleId;
  }

  function render() {
    var state = STORE.exportState();
    var mods = (course() && course().modules) || [];

    mods.forEach(function (m) {
      var row = document.querySelector('[data-module-row="' + m.id + '"]');
      if (!row) return;
      var badge = row.querySelector('[data-role="row-status"] .badge');
      if (badge) {
        var st = STORE.computeStatus(m.id);
        badge.setAttribute('data-status', st);
        badge.textContent = STORE.statusLabel(st);
      }
      var prog = row.querySelector('[data-role="row-progress"]');
      if (prog) prog.textContent = STORE.answeredCount(m.id) + ' / ' + m.exercises.length;
      var visit = row.querySelector('[data-role="row-visit"]');
      if (visit) {
        var meta = state.moduleStatus[m.id];
        visit.textContent = meta && meta.lastVisitAt ? formatTime(meta.lastVisitAt) : '—';
      }
    });

    Array.prototype.forEach.call(document.querySelectorAll('.qlog-chip'), function (chip) {
      var qid = chip.getAttribute('data-qlog');
      var idx = chip.getAttribute('data-idx');
      var rec = state.questions[qid];
      var revealed = !!(rec && rec.revealed);
      chip.setAttribute('data-revealed', revealed ? 'true' : 'false');
      if (rec && rec.selfMark) chip.setAttribute('data-self', rec.selfMark);
      else chip.removeAttribute('data-self');
      var tail = '未作答';
      if (rec && rec.correct === true) tail = '答对';
      else if (rec && rec.correct === false) tail = '答错';
      else if (rec && rec.selfMark === 'correct') tail = '答对';
      else if (rec && rec.selfMark === 'wrong') tail = '答错';
      else if (revealed) tail = '已看答案';
      chip.textContent = '第 ' + idx + ' 题 · ' + tail;
    });

    var last = document.querySelector('[data-role="last-visit"]');
    if (last) {
      last.textContent = state.lastVisit
        ? '最近访问：' + moduleName(state.lastVisit.moduleId) + '（' + formatTime(state.lastVisit.time) + '）'
        : '最近访问：—';
    }
  }

  /* ---------- 初始化 ---------- */

  function init(options) {
    options = options || {};
    STORE = root.AIStore;
    if (!STORE) return;

    if (options.storageOk === false) {
      var notice = document.getElementById('storage-notice');
      if (notice) notice.hidden = false;
      status('当前浏览器不支持本地存储，导出或恢复之前的学习记录不可用。');
    }

    render();

    var exportBtn = document.querySelector('[data-role="export"]');
    if (exportBtn) {
      exportBtn.addEventListener('click', function () {
        try {
          exportBackup();
        } catch (e) {
          status('导出失败：' + (e && e.message ? e.message : e));
        }
      });
    }

    var input = document.querySelector('[data-role="restore-input"]');
    if (input) {
      input.addEventListener('change', function () {
        var file = input.files && input.files[0];
        if (!file) return;
        readFile(file, function (text) {
          if (text !== null) restoreFromText(text);
          input.value = '';
        });
      });
    }
  }

  root.AIBackup = {
    SCHEMA: SCHEMA,
    VERSION: VERSION,
    backupFileName: backupFileName,
    buildBackup: buildBackup,
    parseBackup: parseBackup,
    exportBackup: exportBackup,
    restoreFromText: restoreFromText,
    render: render,
    init: init
  };
})(typeof window !== 'undefined' ? window : globalThis);
