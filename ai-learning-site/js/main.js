/* main.js · 全局入口：导航高亮、本地存储可用性、页面分发
 * 第一阶段只做外壳；后续阶段在此接入模块页 / 首页计划 / 备份页逻辑。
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

  function highlightNav() {
    var here = location.pathname.split('/').pop() || 'index.html';
    var links = document.querySelectorAll('.main-nav a');
    Array.prototype.forEach.call(links, function (a) {
      var href = (a.getAttribute('href') || '').split('/').pop();
      var active = href === here;
      a.classList.toggle('is-active', active);
      if (active) {
        a.setAttribute('aria-current', 'page');
      } else {
        a.removeAttribute('aria-current');
      }
    });
  }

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

  function init() {
    highlightNav();

    var storageOk = storageAvailable();
    if (!storageOk) showStorageNotice();

    var pageType = document.body.getAttribute('data-page');

    if (pageType === 'module') {
      var moduleId = document.body.getAttribute('data-module');
      var syncHeader = function (silent) {
        if (window.AIStore && window.AIStore.refreshModuleHeader) {
          window.AIStore.refreshModuleHeader(moduleId);
        }
        var level = null;
        if (window.AILevel && window.AILevel.syncModule) {
          level = window.AILevel.syncModule(moduleId, { silent: !!silent });
          if (level && level.justCompleted) {
            toast('第 ' + level.level + ' 关通关！获得 ' + window.AILevel.starText(level.stars));
          }
        }
        return level;
      };
      if (window.AIQuestions && window.AIQuestions.initModulePage) {
        window.AIQuestions.initModulePage(moduleId, {
          storageOk: storageOk,
          onChange: function () {
            syncHeader();
          }
        });
      }
      syncHeader(true);

      var toggleBtn = document.querySelector('[data-role="toggle-complete"]');
      if (toggleBtn && window.AIStore) {
        toggleBtn.addEventListener('click', function () {
          var done = window.AIStore.isManualComplete(moduleId) || window.AIStore.computeStatus(moduleId) === 'completed';
          window.AIStore.setManualComplete(moduleId, !done);
          var level = syncHeader(true);
          if (!done) {
            var stars = window.AILevel ? window.AILevel.starText(level ? level.stars : 0) : '';
            toast('第 ' + (level ? level.level : '?') + ' 关通关！获得 ' + stars);
          } else {
            toast('已取消「已完成」标记，继续闯关');
          }
        });
      }
    }

    if (pageType === 'index' && window.AIStore && window.AIStore.renderHome) {
      window.AIStore.renderHome({ storageOk: storageOk });
      if (window.AILevel && window.AILevel.renderHome) window.AILevel.renderHome();
      if (window.AIChart && window.AIChart.render) window.AIChart.render();
    }

    if (pageType === 'backup' && window.AIBackup && window.AIBackup.init) {
      window.AIBackup.init({ storageOk: storageOk });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  window.AIApp = { toast: toast };
})();
