/* questions.js · 章节练习（做题流程引擎）
 * 单题流：每次展示一道题，点「提交答案」判分并展开答案解析，再「下一题」。
 * 客观题（单选 / 判断 / 匹配 / 排序）自动判分：正确 / 错误写入 AIStore；
 * 主观题（填空 / 改写）提交后展示参考答案，由用户点「我答对了 / 我答错了」自评。
 * 答题进度、正确、错误统计实时更新；记录写入 localStorage，刷新后回显。
 */
(function (root) {
  'use strict';

  var STORE = null;
  var MODULE = null;
  var onChangeCb = null;
  var cards = [];
  var idx = 0;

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

  function isSubjective(q) {
    return q.type === 'blank' || q.type === 'rewrite';
  }

  function toast(msg) {
    if (root.AIApp && root.AIApp.toast) root.AIApp.toast(msg);
  }

  /* ---------- 统计 ---------- */

  function stats() {
    var st = { done: 0, correct: 0, wrong: 0, total: MODULE.exercises.length };
    MODULE.exercises.forEach(function (q) {
      var rec = STORE.getQuestion(q.id) || {};
      if (rec.revealed) st.done += 1;
      if (rec.correct === true || rec.selfMark === 'correct') st.correct += 1;
      else if (rec.correct === false || rec.selfMark === 'wrong') st.wrong += 1;
    });
    return st;
  }

  function refreshStats() {
    var st = stats();
    var doneEl = document.querySelector('[data-role="pr-done"]');
    var okEl = document.querySelector('[data-role="pr-correct"]');
    var badEl = document.querySelector('[data-role="pr-wrong"]');
    var fill = document.querySelector('[data-role="pr-fill"]');
    if (doneEl) doneEl.textContent = st.done + ' / ' + st.total;
    if (okEl) okEl.textContent = String(st.correct);
    if (badEl) badEl.textContent = String(st.wrong);
    if (fill) fill.style.width = (st.done / st.total) * 100 + '%';
    return st;
  }

  /* ---------- 导航 ---------- */

  function show(i) {
    idx = Math.max(0, Math.min(i, cards.length - 1));
    each(cards, function (card, k) {
      card.hidden = k !== idx;
    });
    var pos = document.querySelector('[data-role="pos"]');
    if (pos) pos.textContent = '第 ' + (idx + 1) + ' / ' + cards.length + ' 题';
    var prev = document.querySelector('[data-role="prev"]');
    var next = document.querySelector('[data-role="next"]');
    if (prev) prev.disabled = idx === 0;
    if (next) next.disabled = idx === cards.length - 1;
    if (cards[idx]) cards[idx].scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  /* ---------- 判分 ---------- */

  function grade(q, rec) {
    if (q.type === 'single' || q.type === 'judge') {
      return typeof rec.answer === 'number' && rec.answer === q.answer;
    }
    if (q.type === 'match') {
      var sel = Array.isArray(rec.answer) ? rec.answer : [];
      if (sel.length < q.left.length) return false;
      return q.pairs.every(function (p) {
        return sel[p[0]] === p[1];
      });
    }
    if (q.type === 'sort') {
      var ord = Array.isArray(rec.answer) ? rec.answer : [];
      return ord.length === q.answer.length && ord.every(function (k, i) {
        return k === q.answer[i];
      });
    }
    return null;
  }

  function lockCard(card) {
    each(card.querySelectorAll('.q-option, .q-sort-item, .q-match-select, .q-input, .q-textarea'), function (el) {
      el.disabled = true;
    });
  }

  function paintGrade(card, q, correct) {
    var answerBox = card.querySelector('[data-role="answer"]');
    var resultEl = card.querySelector('[data-role="result"]');
    if (answerBox) {
      answerBox.hidden = false;
      answerBox.classList.toggle('is-correct', correct === true);
      answerBox.classList.toggle('is-wrong', correct === false);
    }
    if (resultEl) {
      if (correct === true) {
        resultEl.textContent = '回答正确';
        resultEl.setAttribute('data-grade', 'correct');
      } else if (correct === false) {
        resultEl.textContent = '回答错误';
        resultEl.setAttribute('data-grade', 'wrong');
      }
    }
    /* 具体高亮 */
    if (q.type === 'single' || q.type === 'judge') {
      each(card.querySelectorAll('.q-option'), function (btn) {
        if (Number(btn.getAttribute('data-key')) === q.answer) btn.classList.add('is-correct');
        if (correct === false && btn.classList.contains('is-selected')) btn.classList.add('is-wrong');
      });
    }
    if (q.type === 'match') {
      each(card.querySelectorAll('.q-match-select'), function (sel, i) {
        var picked = Number(sel.value);
        var wanted = null;
        q.pairs.forEach(function (p) {
          if (p[0] === i) wanted = p[1];
        });
        if (wanted !== null && picked === wanted) sel.classList.add('is-right');
        else sel.classList.add('is-wrong');
      });
    }
    if (q.type === 'sort') {
      each(card.querySelectorAll('.q-sort-item'), function (chip) {
        var key = Number(chip.getAttribute('data-key'));
        var pos = q.answer.indexOf(key);
        var userPos = (STORE.getQuestion(q.id) || {}).answer ? ((STORE.getQuestion(q.id) || {}).answer || []).indexOf(key) : -1;
        if (userPos >= 0 && userPos !== pos) chip.classList.add('is-wrong-pick');
        else chip.classList.add('is-locked');
      });
    }
  }

  function afterSubmit(card, q, correct) {
    lockCard(card);
    paintGrade(card, q, correct);
    var submitBtn = card.querySelector('[data-role="submit"]');
    if (submitBtn) submitBtn.disabled = true;
    refreshStats();
    if (typeof onChangeCb === 'function') onChangeCb(MODULE.id);
  }

  function restoreCard(card, moduleId) {
    var qid = card.getAttribute('data-qid');
    var q = findQuestion(qid);
    var rec = STORE.getQuestion(qid) || {};
    var submitBtn = card.querySelector('[data-role="submit"]');

    /* 回显作答内容 */
    if ((q.type === 'single' || q.type === 'judge') && typeof rec.answer === 'number') {
      each(card.querySelectorAll('.q-option'), function (btn) {
        if (Number(btn.getAttribute('data-key')) === rec.answer) btn.classList.add('is-selected');
      });
    }
    if (q.type === 'blank' && Array.isArray(rec.answer)) {
      each(card.querySelectorAll('.q-input'), function (inp, i) {
        inp.value = rec.answer[i] == null ? '' : String(rec.answer[i]);
      });
    }
    if (q.type === 'match' && Array.isArray(rec.answer)) {
      each(card.querySelectorAll('.q-match-select'), function (s, i) {
        var v = rec.answer[i];
        s.value = v === '' || v == null ? '' : String(v);
      });
    }
    if (q.type === 'sort') {
      /* 序号角标与回显已在 setupCard 处理（sortOrder 直接取自记录） */
    }
    if (q.type === 'rewrite' && typeof rec.answer === 'string') {
      var area = card.querySelector('.q-textarea');
      if (area) area.value = rec.answer;
    }

    /* 已提交过的题：锁定 + 展示结果 */
    if (rec.revealed) {
      var correct = isSubjective(q) ? null : grade(q, rec);
      lockCard(card);
      paintGrade(card, q, correct);
      if (submitBtn) submitBtn.disabled = true;
      if (isSubjective(q)) {
        var selfBox = card.querySelector('[data-role="selfmark"]');
        if (selfBox) selfBox.hidden = false;
        var resultEl = card.querySelector('[data-role="result"]');
        if (resultEl) {
          resultEl.textContent = rec.selfMark === 'correct' ? '自评：答对' : rec.selfMark === 'wrong' ? '自评：答错' : '已作答 · 待自评';
          resultEl.setAttribute('data-grade', rec.selfMark === 'correct' ? 'correct' : rec.selfMark === 'wrong' ? 'wrong' : '');
        }
      }
      if (rec.selfMark) {
        each(card.querySelectorAll('[data-mark]'), function (b) {
          if (b.getAttribute('data-mark') === rec.selfMark) b.classList.add('is-active');
        });
      }
    }
  }

  /* ---------- 单题装配 ---------- */

  function setupCard(card, moduleId) {
    var qid = card.getAttribute('data-qid');
    var q = findQuestion(qid);
    var submitBtn = card.querySelector('[data-role="submit"]');
    var selfBox = card.querySelector('[data-role="selfmark"]');
    if (!q || !submitBtn) return;
    var sortOrder = []; // 排序题点击顺序（与展示顺序无关）

    function currentAnswer() {
      if (q.type === 'single' || q.type === 'judge') {
        var picked = null;
        each(card.querySelectorAll('.q-option'), function (btn) {
          if (btn.classList.contains('is-selected')) picked = Number(btn.getAttribute('data-key'));
        });
        return picked;
      }
      if (q.type === 'match') {
        var vals = [];
        each(card.querySelectorAll('.q-match-select'), function (s) {
          vals.push(s.value === '' ? '' : Number(s.value));
        });
        return vals;
      }
      if (q.type === 'sort') {
        return sortOrder.slice();
      }
      if (q.type === 'blank') {
        var bvals = [];
        each(card.querySelectorAll('.q-input'), function (inp) {
          bvals.push(inp.value);
        });
        return bvals;
      }
      if (q.type === 'rewrite') {
        var area = card.querySelector('.q-textarea');
        return area ? area.value : '';
      }
      return null;
    }

    function hasInput() {
      var ans = currentAnswer();
      if (q.type === 'single' || q.type === 'judge') return typeof ans === 'number';
      if (q.type === 'match') return Array.isArray(ans) && ans.some(function (x) { return x !== ''; });
      if (q.type === 'sort') return Array.isArray(ans) && ans.length > 0;
      if (q.type === 'blank') return Array.isArray(ans) && ans.some(function (x) { return String(x).trim() !== ''; });
      if (q.type === 'rewrite') return typeof ans === 'string' && ans.trim() !== '';
      return false;
    }

    /* 选择类交互 */
    if (q.type === 'single' || q.type === 'judge') {
      each(card.querySelectorAll('.q-option'), function (btn) {
        btn.addEventListener('click', function () {
          each(card.querySelectorAll('.q-option'), function (b) {
            b.classList.remove('is-selected');
          });
          btn.classList.add('is-selected');
        });
      });
    }

    /* 排序交互 */
    if (q.type === 'sort') {
      var recSort = STORE.getQuestion(qid) || {};
      if (Array.isArray(recSort.answer)) sortOrder = recSort.answer.slice();
      each(card.querySelectorAll('.q-sort-item'), function (chip) {
        if (!chip.querySelector('.q-sort-num')) {
          var num = document.createElement('span');
          num.className = 'q-sort-num';
          chip.insertBefore(num, chip.firstChild);
        }
      });
      var paint = function () {
        each(card.querySelectorAll('.q-sort-item'), function (chip) {
          var key = Number(chip.getAttribute('data-key'));
          var pos = sortOrder.indexOf(key);
          chip.classList.toggle('is-picked', pos >= 0);
          var num = chip.querySelector('.q-sort-num');
          if (num) num.textContent = pos >= 0 ? String(pos + 1) : '';
        });
      };
      paint();
      each(card.querySelectorAll('.q-sort-item'), function (chip) {
        chip.addEventListener('click', function () {
          var key = Number(chip.getAttribute('data-key'));
          var pos = sortOrder.indexOf(key);
          if (pos >= 0) sortOrder.splice(pos, 1);
          else if (sortOrder.length < q.steps.length) sortOrder.push(key);
          paint();
        });
      });
    }

    /* 提交 */
    submitBtn.addEventListener('click', function () {
      if (!hasInput()) {
        toast('请先作答，再提交');
        return;
      }
      var ans = currentAnswer();
      STORE.setAnswer(qid, ans);
      STORE.markRevealed(qid, true);
      if (isSubjective(q)) {
        afterSubmit(card, q, null);
        if (selfBox) selfBox.hidden = false;
        var resultEl = card.querySelector('[data-role="result"]');
        if (resultEl) {
          resultEl.textContent = '已作答 · 对照参考自评';
          resultEl.setAttribute('data-grade', '');
        }
        toast('客观题自动判分；这道题请对照参考答案自评');
      } else {
        var correct = grade(q, STORE.getQuestion(qid) || {});
        STORE.markObjective(qid, correct);
        afterSubmit(card, q, correct);
      }
    });

    /* 自评（主观题） */
    each(card.querySelectorAll('[data-mark]'), function (btn) {
      btn.addEventListener('click', function () {
        var mark = btn.getAttribute('data-mark');
        var wasActive = btn.classList.contains('is-active');
        each(card.querySelectorAll('[data-mark]'), function (b) {
          b.classList.remove('is-active');
        });
        if (wasActive) {
          STORE.setSelfMark(qid, null);
        } else {
          btn.classList.add('is-active');
          STORE.setSelfMark(qid, mark);
        }
        var resultEl = card.querySelector('[data-role="result"]');
        if (resultEl) {
          resultEl.textContent = mark === 'correct' ? '自评：答对' : '自评：答错';
          resultEl.setAttribute('data-grade', mark);
        }
        refreshStats();
        if (typeof onChangeCb === 'function') onChangeCb(moduleId);
      });
    });

    restoreCard(card, moduleId);
  }

  /* ---------- 入口 ---------- */

  function initPractice(moduleId, opts) {
    opts = opts || {};
    STORE = root.AIStore;
    if (!STORE || !root.AI_COURSE) return;
    MODULE = null;
    var mods = root.AI_COURSE.modules;
    for (var i = 0; i < mods.length; i += 1) if (mods[i].id === moduleId) MODULE = mods[i];
    if (!MODULE) return;
    onChangeCb = opts.onChange || null;

    STORE.visitModule(moduleId);

    cards = Array.prototype.slice.call(document.querySelectorAll('.q-card'));
    each(cards, function (card) {
      setupCard(card, moduleId);
    });

    /* 从第一道未作答的题继续 */
    var start = 0;
    for (var k = 0; k < cards.length; k += 1) {
      var qid = cards[k].getAttribute('data-qid');
      var rec = STORE.getQuestion(qid) || {};
      if (!rec.revealed) {
        start = k;
        break;
      }
    }
    show(start);
    refreshStats();

    var prevBtn = document.querySelector('[data-role="prev"]');
    var nextBtn = document.querySelector('[data-role="next"]');
    if (prevBtn) prevBtn.addEventListener('click', function () { show(idx - 1); });
    if (nextBtn) nextBtn.addEventListener('click', function () { show(idx + 1); });

    if (typeof onChangeCb === 'function') onChangeCb(moduleId);
  }

  root.AIQuestions = {
    initPractice: initPractice,
    stats: stats
  };
})(typeof window !== 'undefined' ? window : globalThis);
