/* questions.js · 练习题交互
 * 五种题型：单选 / 判断 / 填空 / 匹配 / 流程排序（改写题按文本自评处理）
 * 交互结果即时写入 AIStore（localStorage），刷新后回显。
 * 首期不做自动判分：只展示正确答案与解析，由用户点「我答对了 / 我答错了」记录自评。
 */
(function (root) {
  'use strict';

  var STORE = null;
  var onChangeCb = null;

  function each(list, fn) {
    Array.prototype.forEach.call(list, fn);
  }

  function findQuestion(qid) {
    var mods = (root.AI_COURSE && root.AI_COURSE.modules) || [];
    for (var i = 0; i < mods.length; i += 1) {
      var qs = mods[i].exercises || [];
      for (var j = 0; j < qs.length; j += 1) if (qs[j].id === qid) return qs[j];
    }
    return null;
  }

  function isAnswered(q, rec) {
    if (!q || !rec) return false;
    var v = rec.answer;
    if (q.type === 'single' || q.type === 'judge') return typeof v === 'number';
    if (q.type === 'blank' || q.type === 'match') return Array.isArray(v) && v.some(function (x) { return String(x).trim() !== ''; });
    if (q.type === 'sort') return Array.isArray(v) && v.length > 0;
    if (q.type === 'rewrite') return typeof v === 'string' && v.trim() !== '';
    return false;
  }

  function resultText(q, rec) {
    var parts = [isAnswered(q, rec) ? '已作答' : '未作答'];
    if (rec && rec.revealed) parts.push('已看答案');
    if (rec && rec.selfMark) parts.push(rec.selfMark === 'correct' ? '自评：答对' : '自评：答错');
    return parts.join(' · ');
  }

  function highlightCorrect(card, q) {
    if (!q) return;
    if (q.type === 'single' || q.type === 'judge') {
      each(card.querySelectorAll('.q-option'), function (btn) {
        if (Number(btn.getAttribute('data-key')) === q.answer) btn.classList.add('is-correct');
      });
    }
  }

  function debounce(fn, wait) {
    var timer = null;
    return function () {
      var args = arguments;
      window.clearTimeout(timer);
      timer = window.setTimeout(function () {
        fn.apply(null, args);
      }, wait);
    };
  }

  function setupCard(card, moduleId) {
    var qid = card.getAttribute('data-qid');
    var type = card.getAttribute('data-type');
    var q = findQuestion(qid);
    var revealBtn = card.querySelector('[data-role="reveal"]');
    var answerBox = card.querySelector('[data-role="answer"]');
    var selfBox = card.querySelector('[data-role="selfmark"]');
    var resultEl = card.querySelector('[data-role="result"]');
    if (!q || !revealBtn || !answerBox) return;

    function notify() {
      updateResult();
      if (typeof onChangeCb === 'function') onChangeCb(moduleId);
    }

    function updateResult() {
      if (resultEl) resultEl.textContent = resultText(q, STORE.getQuestion(qid));
    }

    function setOpen(open, persist) {
      answerBox.hidden = !open;
      revealBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      revealBtn.textContent = open ? '收起答案与解析' : '显示答案与解析';
      if (open) {
        if (selfBox) selfBox.hidden = false;
        highlightCorrect(card, q);
        if (persist !== false) STORE.markRevealed(qid, true);
      }
    }

    /* ---- 单选 / 判断 ---- */
    if (type === 'single' || type === 'judge') {
      var options = card.querySelectorAll('.q-option');
      each(options, function (btn) {
        btn.addEventListener('click', function () {
          each(options, function (b) {
            b.classList.remove('is-selected');
          });
          btn.classList.add('is-selected');
          STORE.setAnswer(qid, Number(btn.getAttribute('data-key')));
          notify();
        });
      });
      var rec0 = STORE.getQuestion(qid) || {};
      if (typeof rec0.answer === 'number') {
        each(options, function (b) {
          if (Number(b.getAttribute('data-key')) === rec0.answer) b.classList.add('is-selected');
        });
      }
    }

    /* ---- 填空 ---- */
    if (type === 'blank') {
      var inputs = card.querySelectorAll('.q-input');
      var saveBlank = debounce(function () {
        var vals = [];
        each(inputs, function (inp) {
          vals.push(inp.value);
        });
        STORE.setAnswer(qid, vals);
        notify();
      }, 350);
      each(inputs, function (inp) {
        inp.addEventListener('input', saveBlank);
      });
      var recBlank = STORE.getQuestion(qid) || {};
      if (Array.isArray(recBlank.answer)) {
        each(inputs, function (inp, i) {
          inp.value = recBlank.answer[i] == null ? '' : String(recBlank.answer[i]);
        });
      }
    }

    /* ---- 匹配 ---- */
    if (type === 'match') {
      var selects = card.querySelectorAll('.q-match-select');
      var saveMatch = function () {
        var vals = [];
        each(selects, function (s) {
          vals.push(s.value === '' ? '' : Number(s.value));
        });
        STORE.setAnswer(qid, vals);
        notify();
      };
      each(selects, function (s) {
        s.addEventListener('change', saveMatch);
      });
      var recMatch = STORE.getQuestion(qid) || {};
      if (Array.isArray(recMatch.answer)) {
        each(selects, function (s, i) {
          var v = recMatch.answer[i];
          s.value = v === '' || v == null ? '' : String(v);
        });
      }
    }

    /* ---- 流程排序 ---- */
    if (type === 'sort') {
      var chips = card.querySelectorAll('.q-sort-item');
      var order = [];
      each(chips, function (chip) {
        var num = document.createElement('span');
        num.className = 'q-sort-num';
        chip.insertBefore(num, chip.firstChild);
      });
      var paint = function () {
        each(chips, function (chip) {
          var key = Number(chip.getAttribute('data-key'));
          var pos = order.indexOf(key);
          chip.classList.toggle('is-picked', pos >= 0);
          var num = chip.querySelector('.q-sort-num');
          if (num) num.textContent = pos >= 0 ? String(pos + 1) : '';
        });
      };
      each(chips, function (chip) {
        chip.addEventListener('click', function () {
          var key = Number(chip.getAttribute('data-key'));
          var pos = order.indexOf(key);
          if (pos >= 0) order.splice(pos, 1);
          else if (order.length < q.steps.length) order.push(key);
          STORE.setAnswer(qid, order.slice());
          paint();
          notify();
        });
      });
      var recSort = STORE.getQuestion(qid) || {};
      order = Array.isArray(recSort.answer) ? recSort.answer.slice() : [];
      paint();
    }

    /* ---- 改写（文本自评） ---- */
    if (type === 'rewrite') {
      var area = card.querySelector('.q-textarea');
      var saveRewrite = debounce(function () {
        STORE.setAnswer(qid, area.value);
        notify();
      }, 400);
      area.addEventListener('input', saveRewrite);
      var recRw = STORE.getQuestion(qid) || {};
      if (typeof recRw.answer === 'string') area.value = recRw.answer;
    }

    /* ---- 显示答案与解析 ---- */
    revealBtn.addEventListener('click', function () {
      var willOpen = answerBox.hidden;
      setOpen(willOpen);
      notify();
    });

    /* ---- 自评 ---- */
    var markBtns = card.querySelectorAll('[data-mark]');
    each(markBtns, function (btn) {
      btn.addEventListener('click', function () {
        var mark = btn.getAttribute('data-mark');
        var wasActive = btn.classList.contains('is-active');
        each(markBtns, function (b) {
          b.classList.remove('is-active');
        });
        if (wasActive) {
          STORE.setSelfMark(qid, null);
        } else {
          btn.classList.add('is-active');
          STORE.setSelfMark(qid, mark);
        }
        notify();
      });
    });

    var rec = STORE.getQuestion(qid) || {};
    if (rec.revealed) setOpen(true, false);
    else setOpen(false, false);
    if (rec.selfMark) {
      each(markBtns, function (b) {
        if (b.getAttribute('data-mark') === rec.selfMark) b.classList.add('is-active');
      });
    }
    updateResult();
  }

  function initModulePage(moduleId, opts) {
    opts = opts || {};
    STORE = root.AIStore;
    if (!STORE) return;
    onChangeCb = opts.onChange || null;

    STORE.visitModule(moduleId);

    each(document.querySelectorAll('.q-card'), function (card) {
      setupCard(card, moduleId);
    });

    if (onChangeCb) onChangeCb(moduleId);
  }

  root.AIQuestions = {
    initModulePage: initModulePage,
    isAnswered: isAnswered,
    resultText: resultText
  };
})(typeof window !== 'undefined' ? window : globalThis);
