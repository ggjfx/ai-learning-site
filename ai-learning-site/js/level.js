/* level.js · 闯关玩法渲染
 * 关卡 = 模块；通关 = 该关所有题都显示过答案（或手动标记完成）。
 * 星级 = 通关后按自评正确率：≥90% 三星，≥70% 两星，其余一星；未通关 0 星。
 * 解锁 = 第一关默认开放，之后每关需上一关通关（只做提示，不锁死页面，保证全站可访问）。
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

  /* ---------- 首页 ---------- */

  function renderHome() {
    var s = store();
    if (!s || !root.AI_COURSE) return;
    var mods = root.AI_COURSE.modules;
    var cleared = 0;
    var stars = 0;
    var currentSet = false;

    mods.forEach(function (m) {
      var st = s.moduleStats(m.id);
      var unlocked = s.isUnlocked(m.id);
      cleared += st.completed ? 1 : 0;
      stars += st.stars;

      var card = document.querySelector('[data-module-card="' + m.id + '"]');
      if (!card) return;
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
          ? '复习这一关 →'
          : st.revealed > 0
            ? '继续闯关 →'
            : unlocked
              ? '开始闯关 →'
              : '先看一遍 →'
      );
      var lock = card.querySelector('[data-role="card-lock"]');
      if (lock) lock.hidden = unlocked;
    });

    setText(document.querySelector('[data-role="overview-count"]'), cleared + ' / ' + mods.length + ' 关');
    setText(document.querySelector('[data-role="overview-stars"]'), stars + ' / ' + mods.length * 3 + ' 星');
    var bar = document.querySelector('[data-role="overview-bar"]');
    if (bar) bar.style.width = (mods.length ? (cleared / mods.length) * 100 : 0) + '%';
  }

  /* ---------- 模块页 ---------- */

  function syncModule(moduleId, options) {
    var s = store();
    if (!s) return null;
    var st = s.moduleStats(moduleId);
    if (!st) return null;

    setText(document.querySelector('[data-role="module-level"]'), '第 ' + st.index + ' 关');
    setText(document.querySelector('[data-role="module-stars"]'), starText(st.stars));
    setText(
      document.querySelector('[data-role="module-cond"]'),
      '通关条件：本关 ' + st.total + ' 题全部显示过答案（已完成 ' + st.revealed + ' / ' + st.total + ' 题）'
    );

    var last = prevStatus[moduleId];
    var justCompleted = last !== undefined && last !== 'completed' && st.completed;
    prevStatus[moduleId] = st.status;

    var silent = options && options.silent;
    var result = {
      level: st.index,
      stars: st.stars,
      status: st.status,
      completed: st.completed,
      justCompleted: justCompleted && !silent
    };
    return result;
  }

  root.AILevel = {
    starText: starText,
    renderHome: renderHome,
    syncModule: syncModule
  };
})(typeof window !== 'undefined' ? window : globalThis);
