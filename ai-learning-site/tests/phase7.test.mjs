/* 阶段七测试：闯关玩法（关卡 / 星级 / 解锁 / 通关提示）与新学习记录页
 * 运行：node tests/phase7.test.mjs
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { Suite, assert, assertEqual, summarize } from './lib/runner.mjs';
import { Browser, tempProfile } from './lib/cdp.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const requireCjs = createRequire(import.meta.url);
const COURSE = requireCjs(path.join(ROOT, 'js', 'data.js'));

const suite = new Suite('阶段七 · 闯关玩法与学习记录页');
const profileDir = tempProfile('phase7');
const browser = new Browser({ profileDir, port: 10200 + Math.floor(Math.random() * 300) });

const KEY = 'ai-learn-progress-v1';

let page = null;

async function open(file) {
  if (page) await page.close();
  page = await browser.openFile(path.join(ROOT, file));
}

async function applyState(state) {
  await page.eval(`localStorage.setItem('${KEY}', ${JSON.stringify(JSON.stringify(state))})`);
  await page.reload();
}

/* 构造一个模块的作答记录：firstN 题 revealed，其中 correct/wrong 用客观判分 */
function fillModule(moduleId, { revealed = 'all', correct = 0, wrong = 0 } = {}) {
  const m = COURSE.modules.find((x) => x.id === moduleId);
  const n = revealed === 'all' ? m.exercises.length : revealed;
  const questions = {};
  m.exercises.forEach((q, i) => {
    if (i >= n) return;
    const rec = { revealed: true };
    if (i < correct) rec.correct = true;
    else if (i < correct + wrong) rec.correct = false;
    questions[q.id] = rec;
  });
  return { version: 1, moduleStatus: {}, questions, notes: [], lastVisit: null, updatedAt: null };
}

suite.test('全新状态：第一关解锁，其余锁；星级全零', async () => {
  await browser.start();
  await open('index.html');
  await page.waitFor(`window.AIStore && window.AILevel`);
  const summary = await page.eval(`AIStore.levelSummary().map(function(s){ return { id: s.id, unlocked: s.unlocked, stars: s.stars }; })`);
  assert(summary[0].unlocked, '第一关应解锁');
  assert(!summary[1].unlocked && !summary[2].unlocked && !summary[3].unlocked, '其余关卡应锁');
  for (const s of summary) assertEqual(s.stars, 0, s.id + ' 初始 0 星');
});

suite.test('全对通关：三星、下一关解锁、首页路线与课程卡联动', async () => {
  const state = fillModule('section-1', { revealed: 'all', correct: 6, wrong: 0 });
  await applyState(state);
  await page.waitFor(`document.querySelectorAll('[data-role="stage"]').length === 4`);
  const summary = await page.eval(`AIStore.levelSummary().map(function(s){ return { id: s.id, stars: s.stars, completed: s.completed, unlocked: s.unlocked }; })`);
  assertEqual(summary[0].stars, 3, '6/6 全对应三星');
  assert(summary[0].completed, '第一关应通关');
  assert(summary[1].unlocked, '第二关应解锁');

  const stage = await page.eval(`(function(){
    var s = document.querySelector('[data-role="stage"][data-module="section-1"]');
    var s2 = document.querySelector('[data-role="stage"][data-module="section-2"]');
    return {
      done: s.classList.contains('is-done'),
      pct: s.querySelector('[data-role="stage-percent"]').textContent.trim(),
      current2: s2.classList.contains('is-current'),
      heroHref: document.querySelector('[data-role="hero-start"]').getAttribute('href')
    };
  })()`);
  assert(stage.done, '第一段应标记完成');
  assertEqual(stage.pct, '100%', '第一段进度 100%');
  assert(stage.current2, '第二段应为当前阶段');
  assertEqual(stage.heroHref, 'section-2.html', '开始按钮指向第二章');

  await open('courses.html');
  await page.waitFor(`document.querySelectorAll('.course-card').length === 4`);
  const cards = await page.eval(`(function(){
    return [].map.call(document.querySelectorAll('.course-card'), function (c) {
      return {
        id: c.getAttribute('data-module-card'),
        stars: c.querySelector('[data-role="card-stars"]').textContent.trim(),
        note: c.querySelector('[data-role="card-stars-note"]').textContent.trim(),
        unlocked: c.getAttribute('data-unlocked'),
        lockVisible: !c.querySelector('[data-role="card-lock"]').hidden,
        cta: c.querySelector('[data-role="card-cta"]').textContent.trim(),
        cleared: c.classList.contains('is-cleared')
      };
    });
  })()`);
  const c1 = cards.find((c) => c.id === 'section-1');
  const c2 = cards.find((c) => c.id === 'section-2');
  assertEqual(c1.stars, '★★★', '第一关三星');
  assertEqual(c1.note, '已通关 · 3 星', '通关说明');
  assert(c1.cleared, '课程卡标记通关');
  assertEqual(c1.cta, '复习这一章 →', '已通关卡片文案');
  assertEqual(c2.unlocked, 'true', '第二关解锁');
  assert(!c2.lockVisible, '第二关锁提示隐藏');
  assertEqual(c2.cta, '开始闯关 →', '第二关文案');
});

suite.test('5 对 1 错：两星（≥70%）；3 对 3 错：一星', async () => {
  await applyState(fillModule('section-1', { revealed: 'all', correct: 5, wrong: 1 }));
  await page.waitFor(`window.AIStore`);
  let stars = await page.eval(`AIStore.moduleStats('section-1').stars`);
  assertEqual(stars, 2, '5/6 ≈ 83% 应为两星');
  await applyState(fillModule('section-1', { revealed: 'all', correct: 3, wrong: 3 }));
  await page.waitFor(`window.AIStore`);
  stars = await page.eval(`AIStore.moduleStats('section-1').stars`);
  assertEqual(stars, 1, '3/6 = 50% 应为一星');
});

suite.test('星文本与客观判分+自评混合统计', async () => {
  const state = fillModule('section-1', { revealed: 'all', correct: 4, wrong: 0 });
  state.questions['m1-q5'] = { revealed: true, selfMark: 'wrong' };
  state.questions['m1-q6'] = { revealed: true, selfMark: 'correct' };
  await applyState(state);
  await page.waitFor(`window.AIStore`);
  const st = await page.eval(`AIStore.moduleStats('section-1')`);
  assertEqual(st.correct, 5, '4 客观对 + 1 自评对');
  assertEqual(st.wrong, 1, '1 自评错');
  assertEqual(st.stars, 2, '5/6 ≈ 83% 应为两星');
});

suite.test('练习页提交最后一题触发通关提示（仅一次）', async () => {
  /* 前 5 题已答，剩 m1-q6 未答 */
  const state = fillModule('section-1', { revealed: 5, correct: 5, wrong: 0 });
  await open('practice-section-1.html');
  await page.eval(`localStorage.setItem('${KEY}', ${JSON.stringify(JSON.stringify(state))})`);
  await page.reload();
  await page.waitFor(`document.querySelectorAll('.q-card').length === 6`);
  await page.waitFor(`document.querySelector('[data-role="pr-done"]').textContent.includes('5 / 6')`);

  /* 答最后一题（匹配题 m1-q6，全部选对） */
  await page.eval(`(function(){
    var card = document.querySelector('.q-card[data-qid="m1-q6"]');
    var selects = card.querySelectorAll('.q-match-select');
    for (var i = 0; i < selects.length; i += 1) selects[i].value = String(i);
    card.querySelector('[data-role="submit"]').click();
  })()`);
  await page.waitFor(`document.querySelector('[data-role="pr-done"]').textContent.includes('6 / 6')`);
  await page.waitFor(`!document.getElementById('toast').hidden`);
  const toast = await page.eval(`document.getElementById('toast').textContent`);
  assert(toast.includes('通关') && toast.includes('★★★'), '通关提示与星级：' + toast);
  const st = await page.eval(`AIStore.moduleStats('section-1')`);
  assert(st.completed, '应已通关');
  assertEqual(st.stars, 3, '全对三星');

  /* 再提交一次不应重复提示（toast 不再次变成通关文案） */
  await page.eval(`(function(){ var t = document.getElementById('toast'); t.textContent = ''; t.hidden = true; })()`);
  await page.eval(`document.querySelector('[data-role="prev"]').click()`);
  await page.eval(`(function(){
    var card = document.querySelector('.q-card[data-qid="m1-q6"]');
    card.querySelector('[data-role="submit"]').click();
  })()`);
  await new Promise((r) => setTimeout(r, 400));
  const toast2 = await page.eval(`document.getElementById('toast').textContent`);
  assertEqual(toast2, '', '重复提交不应重复通关提示：' + toast2);
});

suite.test('学习记录页：环形图、统计卡、模块表格、学习曲线联动', async () => {
  const state = fillModule('section-1', { revealed: 'all', correct: 6, wrong: 0 });
  state.questions['m1-q1'].revealedAt = '2026-11-30T09:00:00';
  state.questions['m1-q2'].revealedAt = '2026-11-30T10:00:00';
  state.questions['m1-q3'].revealedAt = '2026-12-01T08:00:00';
  state.questions['m1-q4'].revealedAt = '2026-12-01T08:10:00';
  state.questions['m1-q5'].revealedAt = '2026-12-01T08:20:00';
  state.questions['m1-q6'].revealedAt = '2026-12-01T08:30:00';
  await open('data-backup.html');
  await page.eval(`localStorage.setItem('${KEY}', ${JSON.stringify(JSON.stringify(state))})`);
  await page.reload();
  await page.waitFor(`document.querySelector('[data-role="ring-num"]') !== null`);
  await page.waitFor(`document.querySelector('[data-role="ring-num"]').textContent.trim() !== '0'`);

  const info = await page.eval(`(function(){
    return {
      ring: document.querySelector('[data-role="ring-num"]').textContent.trim(),
      days: document.querySelector('[data-role="stat-days2"]').textContent.trim(),
      total: document.querySelector('[data-role="stat-total2"]').textContent.trim(),
      stars: document.querySelector('[data-role="stat-stars"]').textContent.trim(),
      courses: document.querySelector('[data-role="stat-courses"]').textContent.trim(),
      row: document.querySelector('[data-module-row="section-1"] [data-role="row-status"] .badge').getAttribute('data-status'),
      chartSvg: !!document.querySelector('[data-role="chart-canvas"] svg'),
      chartEmptyHidden: document.querySelector('[data-role="chart-empty"]').hidden
    };
  })()`);
  assertEqual(info.ring, '24', '环形图百分比应为 6/25=24%');
  assertEqual(info.days, '2', '学习天数（两天有记录）');
  assertEqual(info.total, '6', '累计完成题数');
  assertEqual(info.stars, '3 / 12', '已获星级');
  assertEqual(info.courses, '1 / 4', '已完成课程');
  assertEqual(info.row, 'completed', '表格行状态');
  assert(info.chartSvg, '学习曲线应画出 SVG');
  assert(info.chartEmptyHidden, '曲线空状态应隐藏');
  assertEqual(page.errors.length, 0, '页面脚本报错：' + page.errors.join('; '));
  await page.close();
  await browser.close();
});

summarize([await suite.run()]);
