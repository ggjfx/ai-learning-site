/* 阶段四测试：本地记录 store.js 与首页 / 课程分类 / 章节页状态联动
 * 运行：node tests/phase4.test.mjs
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Suite, assert, assertEqual, summarize } from './lib/runner.mjs';
import { Browser, tempProfile } from './lib/cdp.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const suite = new Suite('阶段四 · 本地记录与状态联动');
const profileDir = tempProfile('phase4');
const browser = new Browser({ profileDir, port: 9900 + Math.floor(Math.random() * 300) });

let page = null;

async function open(file) {
  if (page) await page.close();
  page = await browser.openFile(path.join(ROOT, file));
}

async function planInfo() {
  return page.eval(`(function(){
    return [].map.call(document.querySelectorAll('.plan-item'), function (it) {
      return {
        id: it.getAttribute('data-plan-item'),
        status: it.querySelector('[data-role="plan-status"]').getAttribute('data-status'),
        label: it.querySelector('[data-role="plan-status"]').textContent.trim()
      };
    });
  })()`);
}

async function stageInfo() {
  return page.eval(`(function(){
    return [].map.call(document.querySelectorAll('[data-role="stage"]'), function (s) {
      return {
        id: s.getAttribute('data-module'),
        pct: s.querySelector('[data-role="stage-percent"]').textContent.trim(),
        done: s.classList.contains('is-done'),
        current: s.classList.contains('is-current')
      };
    });
  })()`);
}

async function cardInfo() {
  return page.eval(`(function(){
    return [].map.call(document.querySelectorAll('.course-card'), function (c) {
      return {
        id: c.getAttribute('data-module-card'),
        unlocked: c.getAttribute('data-unlocked'),
        stars: c.querySelector('[data-role="card-stars"]').textContent.trim(),
        note: c.querySelector('[data-role="card-stars-note"]').textContent.trim(),
        cta: c.querySelector('[data-role="card-cta"]').textContent.trim(),
        lockVisible: !c.querySelector('[data-role="card-lock"]').hidden,
        cleared: c.classList.contains('is-cleared')
      };
    });
  })()`);
}

suite.test('全新状态：首页计划全未开始、路线 0%、功能卡汇总、开始按钮指向第一章', async () => {
  await browser.start();
  await open('index.html');
  await page.waitFor(`document.querySelectorAll('.plan-item').length === 4`);
  const plans = await planInfo();
  for (const p of plans) assertEqual(p.status, 'not_started', p.id + ' 初始应为未开始');
  const stages = await stageInfo();
  for (const s of stages) assertEqual(s.pct, '0%', s.id + ' 初始进度应为 0%');
  const feature = await page.eval(`document.querySelector('[data-feature="course"] [data-role="feature-status"]').textContent.trim()`);
  assertEqual(feature, '已学 0 / 25 题', '功能卡汇总');
  const heroHref = await page.eval(`document.querySelector('[data-role="hero-start"]').getAttribute('href')`);
  assertEqual(heroHref, 'section-1.html', '开始按钮应指向第一章');
});

suite.test('访问章节页：模块状态变进行中、写 firstVisitAt / lastVisit', async () => {
  await open('section-1.html');
  await page.waitFor(`document.querySelector('[data-role="module-status"]')`);
  const status = await page.eval(`document.querySelector('[data-role="module-status"]').getAttribute('data-status')`);
  assertEqual(status, 'in_progress', '访问后应为进行中');
  const prog = await page.eval(`document.querySelector('[data-role="module-progress"]').textContent.trim()`);
  assertEqual(prog, '已完成 0 / 6 题', '章节进度文案');
  const state = await page.eval(`JSON.parse(localStorage.getItem('ai-learn-progress-v1'))`);
  assert(state.moduleStatus['section-1'] && state.moduleStatus['section-1'].firstVisitAt, '应记录 firstVisitAt');
  assertEqual(state.lastVisit.moduleId, 'section-1', '应记录 lastVisit');
});

suite.test('首页与课程分类联动：计划状态同步、第一章未锁第二章锁', async () => {
  await open('index.html');
  await page.waitFor(`document.querySelectorAll('.plan-item').length === 4`);
  const plans = await planInfo();
  const p1 = plans.find((p) => p.id === 'section-1');
  assertEqual(p1.status, 'in_progress', '计划项应联动为进行中');
  const p2 = plans.find((p) => p.id === 'section-2');
  assertEqual(p2.status, 'not_started', '未访问章节仍为未开始');

  await open('courses.html');
  await page.waitFor(`document.querySelectorAll('.course-card').length === 4`);
  const cards = await cardInfo();
  const c1 = cards.find((c) => c.id === 'section-1');
  const c2 = cards.find((c) => c.id === 'section-2');
  assertEqual(c1.unlocked, 'true', '第一关应解锁');
  assert(!c1.lockVisible, '第一关不应显示锁提示');
  assertEqual(c1.cta, '开始闯关 →', '第一关行动文案');
  assertEqual(c1.stars, '☆☆☆', '未通关应为零星');
  assertEqual(c2.unlocked, 'false', '第二关应未解锁');
  assert(c2.lockVisible, '第二关应显示锁提示');
  assertEqual(c2.cta, '先看一遍 →', '未解锁关卡文案');
});

suite.test('手动标记完成：状态完成、保底一星、下一关解锁、提示通关', async () => {
  await open('section-1.html');
  await page.waitFor(`document.querySelector('[data-role="toggle-complete"]')`);
  await page.eval(`document.querySelector('[data-role="toggle-complete"]').click()`);
  await page.waitFor(`document.querySelector('[data-role="module-status"]').getAttribute('data-status') === 'completed'`);
  await page.waitFor(`!document.getElementById('toast').hidden`);
  const toast = await page.eval(`document.getElementById('toast').textContent`);
  assert(toast.includes('通关'), '应提示通关：' + toast);
  const stars = await page.eval(`document.querySelector('[data-role="module-stars"]').textContent.trim()`);
  assertEqual(stars, '★☆☆', '通关保底一星');

  await open('courses.html');
  await page.waitFor(`document.querySelectorAll('.course-card').length === 4`);
  const cards = await cardInfo();
  const c1 = cards.find((c) => c.id === 'section-1');
  const c2 = cards.find((c) => c.id === 'section-2');
  assert(c1.cleared, '第一关应显示已通关');
  assertEqual(c1.note, '已通关 · 1 星', '通关说明');
  assertEqual(c2.unlocked, 'true', '通关后第二关解锁');
  assert(!c2.lockVisible, '第二关锁提示应隐藏');
});

suite.test('首页路线：完成章节 100%、未完成章节保持 0%、开始按钮跳到第二章', async () => {
  await open('index.html');
  await page.waitFor(`document.querySelectorAll('[data-role="stage"]').length === 4`);
  const stages = await stageInfo();
  const s1 = stages.find((s) => s.id === 'section-1');
  const s2 = stages.find((s) => s.id === 'section-2');
  assert(s1.done, '第一段应标记完成');
  assertEqual(s1.pct, '0%', '只标记完成但未看答案时进度仍 0%');
  assert(s2.current, '第二段应为当前阶段');
  const heroHref = await page.eval(`document.querySelector('[data-role="hero-start"]').getAttribute('href')`);
  assertEqual(heroHref, 'section-2.html', '开始按钮应指向第二章');
  const heroText = await page.eval(`document.querySelector('[data-role="hero-start"]').textContent.trim()`);
  assertEqual(heroText, '开始学习', '按钮文案');
});

suite.test('取消标记：回到进行中、星级清零、下一关重新锁定', async () => {
  await open('section-1.html');
  await page.waitFor(`document.querySelector('[data-role="toggle-complete"]')`);
  await page.eval(`document.querySelector('[data-role="toggle-complete"]').click()`);
  await page.waitFor(`document.querySelector('[data-role="module-status"]').getAttribute('data-status') === 'in_progress'`);
  const stars = await page.eval(`document.querySelector('[data-role="module-stars"]').textContent.trim()`);
  assertEqual(stars, '☆☆☆', '取消标记后星级清零');
  await open('courses.html');
  await page.waitFor(`document.querySelectorAll('.course-card').length === 4`);
  const cards = await cardInfo();
  assertEqual(cards.find((c) => c.id === 'section-2').unlocked, 'false', '第二关应重新锁定');
});

suite.test('AIStore API 冒烟：状态标签 / 模块统计 / 记录键名', async () => {
  const api = await page.eval(`(function(){
    return {
      label: AIStore.statusLabel('in_progress'),
      stats: AIStore.moduleStats('section-1'),
      summary: AIStore.levelSummary().map(function(s){ return { id: s.id, unlocked: s.unlocked, stars: s.stars }; }),
      key: AIStore.KEY,
      available: AIStore.available()
    };
  })()`);
  assertEqual(api.label, '进行中', '状态标签');
  assertEqual(api.stats.total, 6, '模块总题数');
  assertEqual(api.key, 'ai-learn-progress-v1', '存储键名');
  assert(api.available, '本地存储应可用');
  assert(api.summary[0].unlocked, '第一关解锁');
  assert(!api.summary[1].unlocked, '第二关未解锁');
  assertEqual(page.errors.length, 0, '页面脚本报错：' + page.errors.join('; '));
  await page.close();
  await browser.close();
});

summarize([await suite.run()]);
