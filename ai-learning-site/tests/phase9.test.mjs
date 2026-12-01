/* 阶段九测试：新交互与动效（排序题 / 匹配题判分细节 / 导航高亮与锚点 / 全站回归）
 * 运行：node tests/phase9.test.mjs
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

const suite = new Suite('阶段九 · 新交互与动效');
const profileDir = tempProfile('phase9');
const browser = new Browser({ profileDir, port: 10400 + Math.floor(Math.random() * 300) });

let page = null;

async function open(file) {
  if (page) await page.close();
  page = await browser.openFile(path.join(ROOT, file));
}

function navActive() {
  return page.eval(`(function(){
    var a = document.querySelector('.main-nav a.is-active');
    return a ? { href: a.getAttribute('href'), text: a.textContent.trim(), aria: a.getAttribute('aria-current') } : null;
  })()`);
}

suite.test('排序题：按序号点选、提交正确顺序判对', async () => {
  await browser.start();
  await open('practice-section-3.html'); // m3-q6 是流程排序题
  await page.waitFor(`document.querySelectorAll('.q-card').length === 7`);
  /* 直接跳到第 6 题 */
  await page.eval(`(function(){
    var cards = document.querySelectorAll('.q-card');
    for (var i = 0; i < cards.length; i += 1) {
      if (cards[i].getAttribute('data-qid') === 'm3-q6') {
        for (var k = 0; k < i; k += 1) document.querySelector('[data-role="next"]').click();
      }
    }
  })()`);
  await page.waitFor(`document.querySelector('.q-card:not([hidden])').getAttribute('data-qid') === 'm3-q6'`);

  /* 按正确顺序点选步骤 0→4（data-key 对应 steps 下标） */
  await page.eval(`(function(){
    var card = document.querySelector('.q-card[data-qid="m3-q6"]');
    var chips = card.querySelectorAll('.q-sort-item');
    [].forEach.call(chips, function(c){ c.click(); });
  })()`);
  const numbers = await page.eval(`(function(){
    var card = document.querySelector('.q-card[data-qid="m3-q6"]');
    return [].map.call(card.querySelectorAll('.q-sort-num'), function(n){ return n.textContent; }).join('');
  })()`);
  /* 展示顺序被生成器打乱，但点击顺序=展示顺序 → 序号应为 1..5 按展示顺序排列 */
  assert(/^12345$/.test(numbers), '点击顺序应显示 ①~⑤：' + numbers);

  await page.eval(`document.querySelector('.q-card[data-qid="m3-q6"] [data-role="submit"]').click()`);
  await page.waitFor(`document.querySelector('.q-card[data-qid="m3-q6"] [data-role="result"]').textContent.includes('回答错误')`);
  const state = await page.eval(`AIStore.getQuestion('m3-q6')`);
  assert(Array.isArray(state.answer) && state.answer.length === 5, '应保存点击顺序');
  assertEqual(state.correct, false, '按展示乱序点选应判错（正确顺序需按 steps 原始序号）');

  /* 重新按正确顺序作答：先清掉该题记录，再从第一道未作答题导航过去 */
  await page.eval(`AIStore.clearQuestion('m3-q6')`);
  await page.reload();
  await page.waitFor(`document.querySelectorAll('.q-card').length === 7`);
  await page.eval(`(function(){
    while (document.querySelector('.q-card:not([hidden])').getAttribute('data-qid') !== 'm3-q6') {
      document.querySelector('[data-role="next"]').click();
    }
  })()`);
  await page.waitFor(`document.querySelector('.q-card:not([hidden])').getAttribute('data-qid') === 'm3-q6'`);
  const order = await page.eval(`(function(){
    var card = document.querySelector('.q-card[data-qid="m3-q6"]');
    var chips = card.querySelectorAll('.q-sort-item');
    var correct = AI_COURSE.modules[2].exercises[5].answer; // [0,1,2,3,4]
    var byKey = {};
    [].forEach.call(chips, function(c){ byKey[c.getAttribute('data-key')] = c; });
    correct.forEach(function(key){ byKey[key].click(); });
    return correct.length;
  })()`);
  assertEqual(order, 5, '正确顺序点选完成');
  await page.eval(`document.querySelector('.q-card[data-qid="m3-q6"] [data-role="submit"]').click()`);
  await page.waitFor(`document.querySelector('.q-card[data-qid="m3-q6"] [data-role="result"]').textContent.includes('回答正确')`);
  const locked = await page.eval(`(function(){
    var card = document.querySelector('.q-card[data-qid="m3-q6"]');
    return [].every.call(card.querySelectorAll('.q-sort-item'), function(c){ return c.disabled; });
  })()`);
  assert(locked, '提交后排序按钮应锁定');
});

suite.test('匹配题：全错提交 → 回答错误、错误下拉标红、正确对应展开', async () => {
  await open('practice-section-4.html'); // m4-q6 匹配题
  await page.waitFor(`document.querySelectorAll('.q-card').length === 6`);
  await page.eval(`(function(){
    var cards = document.querySelectorAll('.q-card');
    var i = 0;
    while (cards[i].getAttribute('data-qid') !== 'm4-q6') { document.querySelector('[data-role="next"]').click(); i += 1; }
  })()`);
  await page.waitFor(`document.querySelector('.q-card:not([hidden])').getAttribute('data-qid') === 'm4-q6'`);
  /* 全部选错：右项 3 个时轮换选 (i+1) % 4，最后一对错位 */
  await page.eval(`(function(){
    var card = document.querySelector('.q-card[data-qid="m4-q6"]');
    var selects = card.querySelectorAll('.q-match-select');
    for (var i = 0; i < selects.length; i += 1) {
      var wrong = (i + 1) % selects.length;
      selects[i].value = String(wrong);
    }
    card.querySelector('[data-role="submit"]').click();
  })()`);
  await page.waitFor(`document.querySelector('.q-card[data-qid="m4-q6"] [data-role="result"]').textContent.includes('回答错误')`);
  const detail = await page.eval(`(function(){
    var card = document.querySelector('.q-card[data-qid="m4-q6"]');
    return {
      wrongCount: card.querySelectorAll('.q-match-select.is-wrong').length,
      answerVisible: !card.querySelector('[data-role="answer"]').hidden,
      prWrong: document.querySelector('[data-role="pr-wrong"]').textContent.trim()
    };
  })()`);
  assertEqual(detail.wrongCount, 4, '四个下拉都应标红');
  assert(detail.answerVisible, '答案解析应展开');
  assertEqual(detail.prWrong, '1', '错误统计 +1');
});

suite.test('导航高亮：按页面类型与 hash 正确切换', async () => {
  await open('index.html');
  await page.waitFor(`document.querySelector('.main-nav a.is-active') !== null`);
  let active = await navActive();
  assertEqual(active.text, '首页', '首页导航高亮');

  await open('courses.html');
  await page.waitFor(`document.querySelector('.main-nav a.is-active') !== null`);
  active = await navActive();
  assertEqual(active.text, '课程分类', '课程分类导航高亮');

  await open('notes.html');
  await page.waitFor(`document.querySelector('.main-nav a.is-active') !== null`);
  active = await navActive();
  assertEqual(active.text, '我的学习', '阅读笔记归属我的学习');

  await open('practice-section-2.html');
  await page.waitFor(`document.querySelector('.main-nav a.is-active') !== null`);
  active = await navActive();
  assertEqual(active.text, '我的学习', '章节练习归属我的学习');

  await page.goto(new URL('data-backup.html#backup', new URL('file://' + path.join(ROOT, 'data-backup.html'))).href);
  await page.waitFor(`document.querySelector('.main-nav a.is-active') !== null`);
  active = await navActive();
  assertEqual(active.text, '数据备份', 'hash=backup 高亮数据备份');

  await page.eval(`location.hash = '#records'`);
  await page.waitFor(`document.querySelector('.main-nav a.is-active').textContent.trim() === '学习记录'`);
  active = await navActive();
  assertEqual(active.text, '学习记录', 'hash=records 高亮学习记录');
});

suite.test('aria-current 与 toast 组件行为', async () => {
  await open('index.html');
  await page.waitFor(`document.querySelector('.main-nav a.is-active') !== null`);
  const aria = await page.eval(`document.querySelector('.main-nav a.is-active').getAttribute('aria-current')`);
  assertEqual(aria, 'page', '当前导航项应有 aria-current="page"');
  await page.eval(`AIApp.toast('测试提示')`);
  await page.waitFor(`!document.getElementById('toast').hidden`);
  const text = await page.eval(`document.getElementById('toast').textContent`);
  assertEqual(text, '测试提示', 'toast 文案');
  await page.waitFor(`document.getElementById('toast').hidden`, 6000, 'toast 自动隐藏');
});

suite.test('全站回归：12 页无脚本报错、每页一个 h1', async () => {
  const files = [
    'index.html',
    'courses.html',
    'notes.html',
    'data-backup.html',
    'section-1.html',
    'section-2.html',
    'section-3.html',
    'section-4.html',
    'practice-section-1.html',
    'practice-section-2.html',
    'practice-section-3.html',
    'practice-section-4.html'
  ];
  for (const f of files) {
    await open(f);
    await page.waitFor(`document.querySelector('h1') !== null`);
    const h1 = await page.eval(`document.querySelectorAll('h1').length`);
    assertEqual(h1, 1, `${f} h1 数量`);
    assertEqual(page.errors.length, 0, `${f} 页面脚本报错：` + page.errors.join('; '));
  }
  await page.close();
  await browser.close();
});

summarize([await suite.run()]);
