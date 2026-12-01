/* main.js · 全局入口：导航高亮、入场动画、本地存储可用性、页面分发
 * 页面类型：index 首页 / courses 课程分类 / section 章节学习 / practice 章节练习
 *           notes 阅读笔记 / backup 学习记录与数据备份
 */
(function () {
  'use strict';

  function toast(message) {
    var el = document.getElementById('toast');
    if (!el) return;
    el.textContent = message;
    el.hidden = false;
    window.clearTimeout(toast._timer);
    toast._timer = window.setTimeout(function () {
      el.hidden = true;
    }, 2600);
  }

  /* ---------- 导航高亮 ---------- */

  function navKeyFor() {
    var pageType = document.body.getAttribute('data-page') || '';
    if (pageType === 'index') return 'index';
    if (pageType === 'courses') return 'courses';
    if (pageType === 'section' || pageType === 'practice' || pageType === 'notes') return 'study';
    if (pageType === 'backup') {
      return location.hash === '#backup' ? 'backup' : 'records';
    }
    return '';
  }

  function highlightNav() {
    var key = navKeyFor();
    var links = document.querySelectorAll('.main-nav a');
    Array.prototype.forEach.call(links, function (a) {
      var href = (a.getAttribute('href') || '').split('#')[0].split('/').pop();
      var hrefHash = (a.getAttribute('href') || '').split('#')[1] || '';
      var active = false;
      if (key === 'records' || key === 'backup') {
        active = href === 'data-backup.html' && (hrefHash === key || (key === 'records' && hrefHash === 'records'));
      } else {
        active = href ===
          { index: 'index.html', courses: 'courses.html', study: 'section-1.html' }[key];
      }
      a.classList.toggle('is-active', active);
      if (active) {
        a.setAttribute('aria-current', 'page');
      } else {
        a.removeAttribute('aria-current');
      }
    });
  }

  /* ---------- 入场动画（无 JS 时内容照常可见） ---------- */

  function initReveal() {
    var els = document.querySelectorAll('[data-reveal]');
    if (!('IntersectionObserver' in window)) {
      Array.prototype.forEach.call(els, function (el) {
        el.classList.add('is-in');
      });
      return;
    }
    document.documentElement.classList.add('js-anim');
    var io = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-in');
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08 }
    );
    Array.prototype.forEach.call(els, function (el) {
      io.observe(el);
    });
  }

  /* ---------- 本地存储可用性 ---------- */

  function storageAvailable() {
    try {
      var key = '__ai_learn_probe__';
      window.localStorage.setItem(key, '1');
      window.localStorage.removeItem(key);
      return true;
    } catch (err) {
      return false;
    }
  }

  function showStorageNotice() {
    var notice = document.getElementById('storage-notice');
    if (notice) {
      notice.hidden = false;
    } else {
      toast('当前浏览器不支持本地存储，学习记录无法保存，请改用 Chrome 或 Edge 打开。');
    }
  }

  /* ---------- 学习记录页：环形图 + 统计卡 ---------- */

  function ringPct() {
    var course = window.AI_COURSE;
    var store = window.AIStore;
    if (!course || !store) return 0;
    var total = 0;
    var done = 0;
    course.modules.forEach(function (m) {
      total += m.exercises.length;
      m.exercises.forEach(function (q) {
        var rec = store.getQuestion(q.id) || {};
        if (rec.revealed) done += 1;
      });
    });
    return total ? Math.round((done / total) * 100) : 0;
  }

  function distinctDays() {
    var store = window.AIStore;
    if (!store) return 0;
    var days = {};
    store.timeline().forEach(function (t) {
      days[String(t.at).slice(0, 10)] = true;
    });
    return Object.keys(days).length;
  }

  function renderRecords() {
    var store = window.AIStore;
    var course = window.AI_COURSE;
    if (!store || !course) return;
    var pct = ringPct();

    var num = document.querySelector('[data-role="ring-num"]');
    if (num) num.textContent = String(pct);
    var ringFill = document.querySelector('.ring-fill');
    if (ringFill) {
      var C = 2 * Math.PI * 70;
      ringFill.style.strokeDashoffset = String(C * (1 - pct / 100));
    }

    var done = 0;
    var total = 0;
    var stars = 0;
    var completed = 0;
    course.modules.forEach(function (m) {
      var st = store.moduleStats(m.id);
      total += st.total;
      done += st.revealed;
      stars += st.stars;
      if (st.completed) completed += 1;
    });

    var daysEl = document.querySelector('[data-role="stat-days2"]');
    var totalEl = document.querySelector('[data-role="stat-total2"]');
    var starsEl = document.querySelector('[data-role="stat-stars"]');
    var coursesEl = document.querySelector('[data-role="stat-courses"]');
    if (daysEl) daysEl.textContent = String(distinctDays());
    if (totalEl) totalEl.textContent = String(done);
    if (starsEl) starsEl.textContent = stars + ' / ' + course.modules.length * 3;
    if (coursesEl) coursesEl.textContent = completed + ' / ' + course.modules.length;
  }

  /* ---------- 章节页：标记完成 ---------- */

  function initSectionPage(moduleId) {
    var store = window.AIStore;
    var level = window.AILevel;
    if (!store) return;

    store.visitModule(moduleId); // 进入章节页即记为「进行中」

    var sync = function (silent) {
      store.refreshModuleHeader(moduleId);
      if (level && level.syncSection) level.syncSection(moduleId);
      if (!silent && window.AIStore.computeStatus(moduleId) === 'completed') {
        var st = store.moduleStats(moduleId);
        toast('第 ' + st.index + ' 关通关！获得 ' + (level ? level.starText(st.stars) : '') );
      }
    };

    var toggleBtn = document.querySelector('[data-role="toggle-complete"]');
    if (toggleBtn) {
      toggleBtn.addEventListener('click', function () {
        var done = store.isManualComplete(moduleId) || store.computeStatus(moduleId) === 'completed';
        store.setManualComplete(moduleId, !done);
        if (!done) {
          var st = store.moduleStats(moduleId);
          toast('第 ' + st.index + ' 关通关！获得 ' + (level ? level.starText(st.stars) : ''));
        } else {
          toast('已取消「已完成」标记，继续闯关');
        }
        sync(true);
      });
    }

    sync(true);
  }

  /* ---------- 页面分发 ---------- */

  function init() {
    highlightNav();
    initReveal();

    var storageOk = storageAvailable();
    if (!storageOk) showStorageNotice();

    var pageType = document.body.getAttribute('data-page');
    var moduleId = document.body.getAttribute('data-module');

    if (pageType === 'index') {
      if (window.AIStore && window.AIStore.renderHome) window.AIStore.renderHome();
      if (window.AILevel && window.AILevel.renderHome) window.AILevel.renderHome();
    }

    if (pageType === 'courses') {
      if (window.AILevel && window.AILevel.renderCourses) window.AILevel.renderCourses();
      if (window.AIStore && window.AIStore.renderHome) window.AIStore.renderHome();
    }

    if (pageType === 'section' && moduleId) {
      initSectionPage(moduleId);
    }

    if (pageType === 'practice' && moduleId) {
      if (window.AIQuestions && window.AIQuestions.initPractice) {
        window.AIQuestions.initPractice(moduleId, {
          onChange: function () {
            if (window.AILevel && window.AILevel.checkCompletion) {
              window.AILevel.checkCompletion(moduleId);
            }
          }
        });
        /* 首次进入先记录基准状态，避免整页已通关时误报通关 */
        if (window.AILevel && window.AILevel.syncSection) {
          window.AILevel.syncSection(moduleId);
        }
      }
    }

    if (pageType === 'notes') {
      if (window.AINotes && window.AINotes.init) window.AINotes.init();
    }

    if (pageType === 'backup') {
      renderRecords();
      if (window.AIChart && window.AIChart.render) window.AIChart.render();
      if (window.AIBackup && window.AIBackup.init) window.AIBackup.init({ storageOk: storageOk });
      window.addEventListener('hashchange', function () {
        highlightNav();
        if (location.hash) {
          var target = document.querySelector(location.hash);
          if (target) target.scrollIntoView({ behavior: 'smooth' });
        }
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  window.AIApp = { toast: toast };
})();
