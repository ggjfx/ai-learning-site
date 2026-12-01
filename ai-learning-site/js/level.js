/* level.js · 闯关玩法渲染
 * 关卡 = 模块；通关 = 该关所有题都显示过答案（或手动标记完成）。
 * 星级 = 通关后按答对率（客观判分 + 自评）：≥90% 三星，≥70% 两星，其余一星；未通关 0 星。
 * 解锁 = 第一关默认开放，之后每关需上一关通关（只做提示，不锁死页面，保证全站可访问）。
 * 渲染范围：首页学习路线 / 课程分类卡片 / 章节页头部 / 练习页通关检测。
 */
(function (root) {
  'use strict';

  var prevStatus = {}; // 本页生命周期内的上一次状态，用于只提示一次「通关」

  function store() {
    return root.AIStore;
  }

  function starText(n) {
    var filled = '';
    var empty = '';
    for (var i = 0; i < n; i += 1) filled += '★';
    for (var j = n; j < 3; j += 1) empty += '☆';
    return filled + empty;
  }

  function setText(el, text) {
    if (el) el.textContent = text;
  }

  /* ---------- 首页：学习路线进度 + 四功能卡状态 + 横幅按钮 ---------- */

  function renderHome() {
    var s = store();
    if (!s || !root.AI_COURSE) return;
    var mods = root.AI_COURSE.modules;
    var currentSet = false;

    mods.forEach(function (m, i) {
      var st = s.moduleStats(m.id);
      var stage = document.querySelector('[data-role="stage"][data-module="' + m.id + '"]');
      if (!stage) return;
      var pct = Math.round((st.revealed / st.total) * 100);
      var percent = stage.querySelector('[data-role="stage-percent"]');
      var bar = stage.querySelector('[data-role="stage-fill"]');
      var name = stage.querySelector('[data-role="stage-name"]');
      setText(percent, pct + '%');
      if (bar) bar.style.width = pct + '%';
      stage.classList.toggle('is-done', st.completed);
      var isCurrent = false;
      if (!st.completed && s.isUnlocked(m.id) && !currentSet) {
        isCurrent = true;
        currentSet = true;
      }
      stage.classList.toggle('is-current', isCurrent);
      if (name && isCurrent) name.textContent = m.navTitle + ' · 当前阶段';
      else if (name) name.textContent = m.navTitle;
    });

    /* 四功能卡完成度 */
    var totalQ = 0;
    var doneQ = 0;
    var stars = 0;
    mods.forEach(function (m) {
      var st = s.moduleStats(m.id);
      totalQ += st.total;
      doneQ += st.revealed;
      stars += st.stars;
    });
    var feature = document.querySelector('[data-feature="course"]');
    if (feature) setText(feature.querySelector('[data-role="feature-status"]'), '已学 ' + doneQ + ' / ' + totalQ + ' 题');
    var practice = document.querySelector('[data-feature="practice"]');
    if (practice) setText(practice.querySelector('[data-role="feature-status"]'), doneQ + ' 题已作答');
    var notes = document.querySelector('[data-feature="notes"]');
    if (notes) setText(notes.querySelector('[data-role="feature-status"]'), s.getNotes().length + ' 条笔记');
    var records = document.querySelector('[data-feature="records"]');
    if (records) setText(records.querySelector('[data-role="feature-status"]'), stars + ' 星 · ' + mods.length + ' 关');

    /* 横幅主按钮：跳到当前应学的章节 */
    var startBtn = document.querySelector('[data-role="hero-start"]');
    if (startBtn) {
      var target = null;
      mods.forEach(function (m) {
        var st = s.moduleStats(m.id);
        if (!target && !st.completed && s.isUnlocked(m.id)) target = m;
      });
      if (!target) {
        mods.forEach(function (m) {
          var st = s.moduleStats(m.id);
          if (!target && st.completed && st.revealed < st.total) target = m;
        });
      }
      if (target) {
        startBtn.setAttribute('href', target.id + '.html');
        startBtn.textContent = target.completed ? '继续学习' : '开始学习';
      }
    }
  }

  /* ---------- 课程分类页：课程卡片 ---------- */

  function renderCourses() {
    var s = store();
    if (!s || !root.AI_COURSE) return;
    var mods = root.AI_COURSE.modules;
    var currentSet = false;

    mods.forEach(function (m) {
      var st = s.moduleStats(m.id);
      var unlocked = s.isUnlocked(m.id);

      Array.prototype.forEach.call(document.querySelectorAll('[data-module-card="' + m.id + '"]'), function (card) {
        card.setAttribute('data-level', String(st.index));
        card.setAttribute('data-unlocked', unlocked ? 'true' : 'false');
        card.classList.toggle('is-cleared', st.completed);
        card.classList.toggle('is-locked', !unlocked);

        var isCurrent = false;
        if (!st.completed && unlocked && !currentSet) {
          isCurrent = true;
          currentSet = true;
        }
        card.classList.toggle('is-current', isCurrent);

        setText(card.querySelector('[data-role="card-stars"]'), starText(st.stars));
        setText(
          card.querySelector('[data-role="card-stars-note"]'),
          st.completed
            ? '已通关 · ' + st.stars + ' 星'
            : st.revealed > 0
              ? '闯关中 · 答对越多星越多'
              : '未通关'
        );
        setText(
          card.querySelector('[data-role="card-cta"]'),
          st.completed
            ? '复习这一章 →'
            : st.revealed > 0
              ? '继续闯关 →'
              : unlocked
                ? '开始闯关 →'
                : '先看一遍 →'
        );
        var lock = card.querySelector('[data-role="card-lock"]');
        if (lock) lock.hidden = unlocked;
      });
    });
  }

  /* ---------- 章节页头部 ---------- */

  function syncSection(moduleId) {
    var s = store();
    if (!s) return null;
    var st = s.moduleStats(moduleId);
    if (!st) return null;

    setText(document.querySelector('[data-role="module-level"]'), '第 ' + st.index + ' 章');
    setText(document.querySelector('[data-role="module-stars"]'), starText(st.stars));
    var last = prevStatus[moduleId];
    var justCompleted = last !== undefined && last !== 'completed' && st.completed;
    prevStatus[moduleId] = st.status;
    return {
      level: st.index,
      stars: st.stars,
      status: st.status,
      completed: st.completed,
      justCompleted: justCompleted
    };
  }

  /* ---------- 练习页：通关检测（供提交/自评后调用） ---------- */

  function checkCompletion(moduleId, opts) {
    var silent = opts && opts.silent;
    var result = syncSection(moduleId);
    if (result && result.justCompleted && !silent) {
      if (root.AIApp && root.AIApp.toast) {
        root.AIApp.toast('第 ' + result.level + ' 关通关！获得 ' + starText(result.stars));
      }
    }
    return result;
  }

  root.AILevel = {
    starText: starText,
    renderHome: renderHome,
    renderCourses: renderCourses,
    syncSection: syncSection,
    checkCompletion: checkCompletion
  };
})(typeof window !== 'undefined' ? window : globalThis);
