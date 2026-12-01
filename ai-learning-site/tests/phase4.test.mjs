/* 阶段四测试：本地记录、模块状态、首页今日计划联动、刷新与重启持久化
 * 运行：node tests/phase4.test.mjs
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

const suite = new Suite('阶段四 · 本地记录与今日计划');
const profileDir = tempProfile('phase4');
let port = 9400 + Math.floor(Math.random() * 300);
let browser = new Browser({ profileDir, port });

const readStore = `JSON.parse(localStorage.getItem('ai-learn-progress-v1') || '{}')`;

async function homeSnapshot(page) {
  return page.eval(`(function(){
    var cards = [].map.call(document.querySelectorAll('.module-card'), function(c){
      return {
        id: c.getAttribute('data-module-card'),
        status: c.querySelector('[data-role="card-status"]').getAttribute('data-status'),
        label: c.querySelector('[data-role="card-status"]').textContent.trim(),
        progress: c.querySelector('[data-role="card-progress"]').textContent.trim(),
        href: c.getAttribute('href')
      };
    });
    var plan = [].map.call(document.querySelectorAll('.plan-item'), function(p){
      return {
        id: p.getAttribute('data-plan-item'),
        status: p.querySelector('[data-role="plan-status"]').getAttribute('data-status'),
        progress: p.querySelector('[data-role="plan-progress"]').textContent.trim(),
        href: p.querySelector('.plan-link').getAttribute('href'),
        title: p.querySelector('.plan-title').textContent.trim()
      };
    });
    return { cards: cards, plan: plan, stored: ${readStore} };
  })()`);
}

suite.test('首次打开首页：四个模块与今日计划均为「未开始」，进度 0 题', async () => {
  await browser.start();
  const page = await browser.openFile('index.html');
  await page.eval('window.AIStore ? 1 : 0');
  const snap = await homeSnapshot(page);
  assertEqual(snap.cards.length, 4, '模块卡片数量');
  assertEqual(snap.plan.length, 4, '今日计划条数');
  snap.cards.forEach((c) => assertEqual(c.status, 'not_started', `${c.id} 初始状态`));
  snap.plan.forEach((p) => {
    assertEqual(p.status, 'not_started', `${p.id} 计划初始状态`);
    assertEqual(p.progress, `0 / 6 题`.replace('6', String(COURSE.modules.find((m) => m.id === p.id).exercises.length)), `${p.id} 计划进度`);
  });
  assertEqual(snap.stored.version, undefined, '初始不应写入状态（未访问任何模块）');
  await page.close();
});

suite.test('进入模块页后状态变「进行中」，返回首页同步显示', async () => {
  const page = await browser.openFile('section-2.html');
  const header = await page.eval(`(function(){
    return {
      status: document.querySelector('[data-role="module-status"]').getAttribute('data-status'),
      label: document.querySelector('[data-role="module-status"]').textContent.trim(),
      progress: document.querySelector('[data-role="module-progress"]').textContent.trim(),
      stored: ${readStore}
    };
  })()`);
  assertEqual(header.status, 'in_progress', '模块页状态徽标');
  assertEqual(header.label, '进行中', '模块页状态文案');
  assertEqual(header.progress, '已完成 0 / 6 题', '模块页进度文案');
  const meta = header.stored.moduleStatus['section-2'];
  assert(meta && meta.status === 'in_progress', '状态未写入本地');
  assert(meta.firstVisitAt && meta.lastVisitAt, '访问时间未记录');
  await page.close();

  const home = await browser.openFile('index.html');
  const snap = await homeSnapshot(home);
  const card = snap.cards.find((c) => c.id === 'section-2');
  const plan = snap.plan.find((p) => p.id === 'section-2');
  assertEqual(card.status, 'in_progress', '首页模块卡片状态未同步');
  assertEqual(plan.status, 'in_progress', '首页计划状态未同步');
  assertEqual(snap.stored.lastVisit.moduleId, 'section-2', '最近访问模块未记录');
  await home.close();
});

suite.test('答完全部题目后：模块自动「已完成」，首页计划同步，进度显示满分', async () => {
  const page = await browser.openFile('section-1.html');
  const info = await page.eval(`(function(){
    [].forEach.call(document.querySelectorAll('.q-card'), function(card){
      var btn = card.querySelector('.q-reveal');
      if (btn.getAttribute('aria-expanded') === 'false') btn.click();
    });
    document.querySelector('[data-qid="m1-q1"] [data-mark="correct"]').click();
    return {
      status: document.querySelector('[data-role="module-status"]').getAttribute('data-status'),
      progress: document.querySelector('[data-role="module-progress"]').textContent.trim(),
      stored: ${readStore}
    };
  })()`);
  assertEqual(info.status, 'completed', '答完后模块状态应自动变为已完成');
  assertEqual(info.progress, '已完成 6 / 6 题', '模块页进度文案');
  assertEqual(info.stored.moduleStatus['section-1'].status, 'completed', '完成状态未写入本地');
  assert(info.stored.moduleStatus['section-1'].completedAt, '完成时间未记录');
  await page.close();

  const home = await browser.openFile('index.html');
  const snap = await homeSnapshot(home);
  const plan = snap.plan.find((p) => p.id === 'section-1');
  assertEqual(plan.status, 'completed', '今日计划应同步为已完成');
  assertEqual(plan.progress, '6 / 6 题', '首页计划进度');
  const card = snap.cards.find((c) => c.id === 'section-1');
  assertEqual(card.status, 'completed', '首页模块卡片状态');
  await home.close();
});

suite.test('手动标记完成 / 取消：覆盖自动推导，且首页跟随变化', async () => {
  const page = await browser.openFile('section-4.html');
  const before = await page.eval(`document.querySelector('[data-role="module-status"]').getAttribute('data-status')`);
  assertEqual(before, 'in_progress', '未答完时应为进行中');

  const afterMark = await page.eval(`(function(){
    document.querySelector('[data-role="toggle-complete"]').click();
    return {
      status: document.querySelector('[data-role="module-status"]').getAttribute('data-status'),
      btnText: document.querySelector('[data-role="toggle-complete"]').textContent.trim(),
      stored: ${readStore}
    };
  })()`);
  assertEqual(afterMark.status, 'completed', '手动标记后应为已完成');
  assert(afterMark.btnText.includes('取消'), '按钮文案应变为取消标记');
  assertEqual(afterMark.stored.moduleStatus['section-4'].status, 'completed', '手动完成未写入');
  assertEqual(afterMark.stored.moduleStatus['section-4'].manual, true, 'manual 标记未写入');

  const home = await browser.openFile('index.html');
  const snap = await homeSnapshot(home);
  assertEqual(snap.plan.find((p) => p.id === 'section-4').status, 'completed', '首页计划未跟随手动完成');
  await home.close();

  const page2 = await browser.openFile('section-4.html');
  const afterCancel = await page2.eval(`(function(){
    document.querySelector('[data-role="toggle-complete"]').click();
    return {
      status: document.querySelector('[data-role="module-status"]').getAttribute('data-status'),
      stored: ${readStore}
    };
  })()`);
  assertEqual(afterCancel.status, 'in_progress', '取消标记后应回到进行中');
  assertEqual(afterCancel.stored.moduleStatus['section-4'].manual, false, 'manual 应为 false');
  await page2.close();
});

suite.test('刷新后状态、进度、最近访问均保留', async () => {
  const page = await browser.openFile('index.html');
  await page.reload();
  const snap = await homeSnapshot(page);
  assertEqual(snap.cards.find((c) => c.id === 'section-1').status, 'completed', '刷新后完成状态丢失');
  assertEqual(snap.cards.find((c) => c.id === 'section-2').status, 'in_progress', '刷新后进行中状态丢失');
  assertEqual(snap.cards.find((c) => c.id === 'section-4').status, 'in_progress', '刷新后取消标记状态不正确');
  assertEqual(snap.plan.find((p) => p.id === 'section-1').status, 'completed', '刷新后计划状态丢失');
  await page.close();
});

suite.test('关闭浏览器后重新打开（模拟重启），记录仍然保留', async () => {
  const beforeClose = await browser.openFile('index.html');
  const snapshotBefore = await homeSnapshot(beforeClose);
  await beforeClose.close();
  await browser.close();

  port += 7;
  browser = new Browser({ profileDir, port });
  await browser.start();

  const page = await browser.openFile('index.html');
  const after = await page.eval(`(function(){
    var cards = [].map.call(document.querySelectorAll('.module-card'), function(c){
      return c.getAttribute('data-module-card') + ':' + c.querySelector('[data-role="card-status"]').getAttribute('data-status');
    });
    var plan = [].map.call(document.querySelectorAll('.plan-item'), function(p){
      return p.getAttribute('data-plan-item') + ':' + p.querySelector('[data-role="plan-status"]').getAttribute('data-status');
    });
    return { cards: cards, plan: plan, stored: ${readStore} };
  })()`);
  assertEqual(after.cards.join('|'), 'section-1:completed|section-2:in_progress|section-3:not_started|section-4:in_progress', '重启后首页模块状态');
  assertEqual(after.plan.join('|'), 'section-1:completed|section-2:in_progress|section-3:not_started|section-4:in_progress', '重启后首页计划状态');
  assertEqual(after.stored.questions['m1-q1'].selfMark, 'correct', '重启后题目自评记录丢失');
  assertEqual(
    JSON.stringify(Object.keys(snapshotBefore.stored.questions).sort()),
    JSON.stringify(Object.keys(after.stored.questions).sort()),
    '重启前后题目记录数量不一致'
  );
  await page.close();
});

suite.test('模块状态与首页计划状态严格一致（单一数据源）', async () => {
  const page = await browser.openFile('index.html');
  const info = await page.eval(`(function(){
    var pairs = [];
    [].forEach.call(document.querySelectorAll('.plan-item'), function(p){
      var id = p.getAttribute('data-plan-item');
      var card = document.querySelector('[data-module-card="' + id + '"]');
      pairs.push({
        id: id,
        plan: p.querySelector('[data-role="plan-status"]').getAttribute('data-status'),
        card: card.querySelector('[data-role="card-status"]').getAttribute('data-status'),
        stored: (${readStore}).moduleStatus[id] ? (${readStore}).moduleStatus[id].status : 'not_started'
      });
    });
    return pairs;
  })()`);
  info.forEach((p) => {
    assertEqual(p.plan, p.card, `${p.id} 计划与卡片状态不一致`);
    assertEqual(p.plan, p.stored, `${p.id} 页面状态与存储状态不一致`);
  });
  await page.close();
});

suite.test('今日计划的跳转链接指向对应模块页', async () => {
  const page = await browser.openFile('index.html');
  const links = await page.eval(`[].map.call(document.querySelectorAll('.plan-link'), function(a){ return a.getAttribute('href'); })`);
  assertEqual(links.join(','), 'section-1.html,section-2.html,section-3.html,section-4.html', '计划跳转链接');
  await page.close();
});

const result = await suite.run();
await browser.close();
summarize([result]);
