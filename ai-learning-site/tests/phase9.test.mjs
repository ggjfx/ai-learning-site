/* 阶段九测试：Sylva 交互与动效（深绿生态世界 + 滚动显现）
 * 覆盖：生态画布动画运行、prefers-reduced-motion 降级、滚动显现、
 * 无 JS 时内容全可见、指针视差不报错、交互回归、全站无报错、移动端无溢出。
 * 运行：node tests/phase9.test.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Suite, assert, assertEqual, summarize } from './lib/runner.mjs';
import { Browser, tempProfile } from './lib/cdp.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const fileUrl = (f) => pathToFileURL(path.join(ROOT, f)).href;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const suite = new Suite('阶段九 · Sylva 交互与动效');
const port = 9900 + Math.floor(Math.random() * 80);
const browser = new Browser({ profileDir: tempProfile('phase9'), port });

/* ---------- 生态世界动画 ---------- */

suite.test('生态画布动画持续运行：帧计数随时间增长', async () => {
  await browser.start();
  const page = await browser.openFile('index.html');
  await page.waitFor(`(function(){
    var c = document.querySelector('[data-role="hero-canvas"]');
    var n = parseInt(c && c.getAttribute('data-frame'), 10);
    return Number.isFinite(n) && n > 0;
  })()`, 8000, '画布开始绘制');
  const frames = await page.eval(`(async function(){
    var c = document.querySelector('[data-role="hero-canvas"]');
    var a = parseInt(c.getAttribute('data-frame'), 10);
    await new Promise(function(r){ setTimeout(r, 500); });
    var b = parseInt(c.getAttribute('data-frame'), 10);
    return { a: a, b: b, visible: c.getBoundingClientRect().height > 0 };
  })()`);
  assert(Number.isFinite(frames.a) && frames.a > 0, '初始帧计数异常');
  assert(frames.b > frames.a, `动画未推进：${frames.a} -> ${frames.b}`);
  assert(frames.visible, '画布不可见');
  assertEqual(await page.eval('(window.__pageErrors || []).length'), 0, '动画运行中出现页面错误');
  await page.close();
});

suite.test('prefers-reduced-motion：动画静止为静态一帧，滚动显现不隐藏内容', async () => {
  const page = await browser.openFile('index.html');
  await page.waitFor(`!!document.querySelector('[data-role="hero-canvas"]')`, 8000, '首页画布加载');
  await page.send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: 'reduce' }]
  });
  await page.reload();
  await page.waitFor(`document.body && document.body.dataset.page === 'index' && !!document.querySelector('[data-role="hero-canvas"]')`, 8000, '减动效重载');
  const info1 = await page.eval(`(function(){
    var c = document.querySelector('[data-role="hero-canvas"]');
    var sec = document.querySelectorAll('[data-reveal]')[0];
    return {
      frame: c.getAttribute('data-frame'),
      reduced: window.AISylva ? window.AISylva.reduced : null,
      htmlAnim: document.documentElement.classList.contains('js-anim'),
      firstOpacity: getComputedStyle(sec).opacity
    };
  })()`);
  assertEqual(info1.frame, 'static', '减动效时画布应静止');
  assertEqual(info1.reduced, true, 'AISylva 应识别减动效偏好');
  assertEqual(info1.htmlAnim, false, '减动效时不应启用 js-anim');
  assertEqual(info1.firstOpacity, '1', '减动效时内容应完全可见');
  await sleep(400);
  const frameAfter = await page.eval(`document.querySelector('[data-role="hero-canvas"]').getAttribute('data-frame')`);
  assertEqual(frameAfter, 'static', '减动效时画布不应开始循环');
  await page.send('Emulation.setEmulatedMedia', { features: [] });
  await page.reload();
  await page.waitFor(`document.body && document.body.dataset.page === 'index' && !!window.AISylva`, 8000, '恢复正常重载');
  const restored = await page.eval(`(function(){
    return {
      frame: document.querySelector('[data-role="hero-canvas"]').getAttribute('data-frame'),
      reduced: window.AISylva ? window.AISylva.reduced : null
    };
  })()`);
  assertEqual(restored.reduced, false, '取消减动效后应恢复正常');
  assert(restored.frame !== 'static', '取消减动效后动画应恢复');
  await page.close();
});

/* ---------- 滚动显现 ---------- */

suite.test('滚动显现：首屏以下区块先隐藏，滚动进入视口后显现', async () => {
  const page = await browser.openFile('index.html');
  await page.waitFor(`document.documentElement.classList.contains('js-anim')`, 8000, '滚动显现机制启用');
  const before = await page.eval(`(function(){
    var els = Array.prototype.slice.call(document.querySelectorAll('[data-reveal]'));
    var last = els[els.length - 1];
    return {
      jsAnim: document.documentElement.classList.contains('js-anim'),
      total: els.length,
      lastVisible: last.classList.contains('is-visible'),
      lastInView: last.getBoundingClientRect().top < window.innerHeight
    };
  })()`);
  assertEqual(before.jsAnim, true, 'JS 可用时应启用 js-anim');
  assert(before.total >= 5, '滚动显现区块过少');
  assert(!before.lastInView, '测试前提失效：最后一个区块应位于首屏之外');
  assertEqual(before.lastVisible, false, '首屏外的区块不应提前显现');

  await page.eval('window.scrollTo(0, document.body.scrollHeight)');
  await page.waitFor(`(function(){
    var els = Array.prototype.slice.call(document.querySelectorAll('[data-reveal]'));
    return els.every(function(el){ return el.classList.contains('is-visible'); });
  })()`, 8000, '滚动后全部区块显现');

  const after = await page.eval(`(function(){
    var els = Array.prototype.slice.call(document.querySelectorAll('[data-reveal]'));
    var visible = els.filter(function(el){ return el.classList.contains('is-visible'); }).length;
    var opacity = els[els.length - 1].classList.contains('is-visible') ? 'shown' : 'hidden';
    return { visible: visible, total: els.length, last: opacity };
  })()`);
  assertEqual(after.visible, after.total, '滚动后仍有区块未显现');
  await page.close();
});

suite.test('模块页与备份页同样具备滚动显现（无 JS 报错）', async () => {
  for (const f of ['section-2.html', 'data-backup.html']) {
    const page = await browser.openFile(f);
    await page.waitFor(`document.documentElement.classList.contains('js-anim')`, 8000, `${f} 滚动显现启用`);
    const info = await page.eval(`(function(){
      return {
        jsAnim: document.documentElement.classList.contains('js-anim'),
        reveal: document.querySelectorAll('[data-reveal]').length,
        errors: (window.__pageErrors || []).length
      };
    })()`);
    assertEqual(info.jsAnim, true, `${f} 未启用滚动显现`);
    assert(info.reveal >= 3, `${f} 滚动显现区块过少`);
    assertEqual(info.errors, 0, `${f} 存在 JS 报错`);
    await page.close();
  }
});

/* ---------- 无 JS 兜底 ---------- */

suite.test('关闭 JS 后内容全部直接可见（无 js-anim 类、区块不透明）', async () => {
  const src = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const noJs = src.replace(/<script[\s\S]*?<\/script>/g, '');
  const tmpFile = path.join(ROOT, '_nojs-sylva-check.html');
  fs.writeFileSync(tmpFile, noJs, 'utf8');
  try {
    const page = await browser.openFile('_nojs-sylva-check.html');
    await page.waitFor(`!!document.querySelector('.hero h1') && document.body.dataset.page === 'index'`, 8000, '无 JS 页面加载');
    const info = await page.eval(`(function(){
      var els = Array.prototype.slice.call(document.querySelectorAll('[data-reveal]'));
      return {
        jsAnim: document.documentElement.classList.contains('js-anim'),
        total: els.length,
        hiddenCount: els.filter(function(el){ return getComputedStyle(el).opacity !== '1'; }).length,
        h1: !!document.querySelector('.hero h1')
      };
    })()`);
    assertEqual(info.jsAnim, false, '无 JS 时不应有 js-anim 类');
    assertEqual(info.h1, true, '无 JS 时 hero 标题应存在');
    assertEqual(info.hiddenCount, 0, `无 JS 时有 ${info.hiddenCount} 个区块被隐藏`);
    await page.close();
  } finally {
    fs.unlinkSync(tmpFile);
  }
});

/* ---------- 指针视差 ---------- */

suite.test('指针视差：指针移动不报错，动画继续推进', async () => {
  const page = await browser.openFile('index.html');
  await page.waitFor(`(function(){
    var c = document.querySelector('[data-role="hero-canvas"]');
    var n = parseInt(c && c.getAttribute('data-frame'), 10);
    return Number.isFinite(n) && n > 0;
  })()`, 8000, '画布开始绘制');
  await page.eval(`(function(){
    var hero = document.querySelector('.hero');
    var i;
    for (i = 0; i < 5; i += 1) {
      hero.dispatchEvent(new PointerEvent('pointermove', {
        clientX: 100 + i * 40, clientY: 50 + i * 20, bubbles: true
      }));
    }
    return true;
  })()`);
  const info = await page.eval(`(async function(){
    var c = document.querySelector('[data-role="hero-canvas"]');
    var a = parseInt(c.getAttribute('data-frame'), 10);
    await new Promise(function(r){ setTimeout(r, 300); });
    var b = parseInt(c.getAttribute('data-frame'), 10);
    return { a: a, b: b, errors: (window.__pageErrors || []).length };
  })()`);
  assert(info.b > info.a, '视差触发后动画停止');
  assertEqual(info.errors, 0, '视差触发产生页面错误');
  await page.close();
});

/* ---------- 交互回归 ---------- */

suite.test('闯关与答题在新结构下仍可用：首页进第一关，展开答案正常', async () => {
  const page = await browser.openFile('index.html');
  await page.waitFor(`document.body && document.body.dataset.page === 'index' && !!document.querySelector('[data-module-card="section-1"]')`, 8000, '首页加载');
  await page.eval(`document.querySelector('[data-module-card="section-1"]').click(); true`);
  await page.waitFor(`document.readyState === 'complete' && !!window.AIApp && document.body.dataset.module === 'section-1' && document.querySelectorAll('.q-card').length === 6`, 8000, '进入第一关且交互就绪');
  const info = await page.eval(`(function(){
    var card = document.querySelector('[data-qid="m1-q1"]');
    card.querySelector('[data-role="reveal"]').click();
    var answer = card.querySelector('[data-role="answer"]');
    return {
      cards: document.querySelectorAll('.q-card').length,
      answerVisible: !answer.hidden,
      level: !!document.querySelector('.lvl-badge'),
      errors: (window.__pageErrors || []).length
    };
  })()`);
  assertEqual(info.cards, 6, '第一关题目数量');
  assertEqual(info.answerVisible, true, '点击后答案区应显示');
  assertEqual(info.level, true, '关卡徽标缺失');
  assertEqual(info.errors, 0, '交互过程中出现 JS 报错');
  await page.close();
});

/* ---------- 全站与响应式 ---------- */

suite.test('全站 6 页（含 sylva.js）无 JS 报错', async () => {
  for (const f of ['index.html', 'section-1.html', 'section-2.html', 'section-3.html', 'section-4.html', 'data-backup.html']) {
    const page = await browser.openFile(f);
    await page.waitFor(`document.body && document.body.dataset.page !== '' && (document.readyState === 'complete')`, 8000, `${f} 加载`);
    const info = await page.eval(`(function(){
      return {
        errors: (window.__pageErrors || []).length,
        sylvaLoaded: typeof window.AISylva !== 'undefined' || document.querySelector('[data-role="hero-canvas"]') === null
      };
    })()`);
    assertEqual(info.errors, 0, `${f} 存在 JS 报错`);
    assertEqual(info.sylvaLoaded, true, `${f} sylva.js 未正常执行`);
    await page.close();
  }
});

suite.test('移动端 390px：hero 生态画布不撑破布局，无横向溢出', async () => {
  const page = await browser.openFile('index.html');
  await page.waitFor(`!!document.querySelector('.hero-canvas')`, 8000, '首页画布加载');
  await page.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await sleep(350);
  const info = await page.eval(`(function(){
    var hero = document.querySelector('.hero');
    var canvas = document.querySelector('[data-role="hero-canvas"]');
    return {
      scrollW: document.documentElement.scrollWidth,
      innerW: window.innerWidth,
      heroW: hero.getBoundingClientRect().width,
      canvasW: canvas.getBoundingClientRect().width,
      errors: (window.__pageErrors || []).length
    };
  })()`);
  assert(info.scrollW <= info.innerW + 1, `390px 下出现横向溢出（${info.scrollW} > ${info.innerW}）`);
  assert(info.canvasW <= info.heroW + 1, '画布宽于 hero 容器');
  assertEqual(info.errors, 0, '移动端存在 JS 报错');
  await page.send('Emulation.clearDeviceMetricsOverride');
  await page.close();
});

const result = await suite.run();
await browser.close();
summarize([result]);
