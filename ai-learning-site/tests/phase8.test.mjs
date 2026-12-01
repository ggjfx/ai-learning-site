/* 阶段八测试：Apple 风格视觉改版（验收问题1）
 * 锁定第二版设计系统：配色令牌、字体栈、居中大标题、毛玻璃导航、
 * 药丸按钮、圆角阴影卡片、悬停动效、大留白、金色星级、曲线配色，以及零外链约束。
 * 运行：node tests/phase8.test.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Suite, assert, assertEqual, summarize } from './lib/runner.mjs';
import { Browser, tempProfile } from './lib/cdp.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const suite = new Suite('阶段八 · Apple 风格视觉改版');
const css = fs.readFileSync(path.join(ROOT, 'css', 'style.css'), 'utf8');

/* ---------- 静态检查 ---------- */

suite.test('设计令牌齐备：背景 / 正文 / 品牌蓝 / 金色星级 / 分隔线', () => {
  for (const token of ['#f5f5f7', '#1d1d1f', '#0071e3', '#f5a300', '#d2d2d7', '#e8e8ed']) {
    assert(css.includes(token), `缺少设计令牌 ${token}`);
  }
});

suite.test('系统字体栈与响应式大标题（-apple-system / SF Pro / clamp）', () => {
  assert(css.includes('-apple-system'), '缺少 Apple 系统字体栈');
  assert(css.includes('SF Pro'), '缺少 SF Pro 字体栈');
  assert(css.includes('clamp('), '标题未使用 clamp 响应式字号');
});

suite.test('全站样式零外链（无 http / @import / 外部字体）', () => {
  assert(!/\bhttps?:\/\//i.test(css), 'css 含外链');
  assert(!css.includes('@import'), 'css 含 @import');
  assert(!css.includes('@font-face'), 'css 引用了外部字体');
});

/* ---------- 浏览器检查 ---------- */

const port = 9700 + Math.floor(Math.random() * 200);
const browser = new Browser({ profileDir: tempProfile('phase8'), port });

suite.test('body 背景与正文符合设计规格，字体栈生效', async () => {
  await browser.start();
  const page = await browser.openFile('index.html');
  const info = await page.eval(`(function(){
    var b = getComputedStyle(document.body);
    return { bg: b.backgroundColor, ink: b.color, size: b.fontSize, font: b.fontFamily };
  })()`);
  assertEqual(info.bg, 'rgb(245, 245, 247)', 'body 背景色应为 #f5f5f7');
  assertEqual(info.ink, 'rgb(29, 29, 31)', '正文墨色应为 #1d1d1f');
  assertEqual(info.size, '16px', '正文字号');
  assert(info.font.includes('-apple-system'), '字体栈未生效：' + info.font);
  await page.close();
});

suite.test('hero 居中大标题：居中、字号 ≥ 40px、字重 700、副标题次要色', async () => {
  const page = await browser.openFile('index.html');
  const info = await page.eval(`(function(){
    var hero = document.querySelector('.hero');
    var h1 = hero.querySelector('h1');
    var hs = getComputedStyle(h1);
    return {
      align: getComputedStyle(hero).textAlign,
      size: parseFloat(hs.fontSize),
      weight: hs.fontWeight,
      color: hs.color,
      sub: getComputedStyle(document.querySelector('.hero-sub')).color
    };
  })()`);
  assertEqual(info.align, 'center', 'hero 未居中');
  assert(info.size >= 40, 'hero 标题过小：' + info.size + 'px');
  assertEqual(info.weight, '700', 'hero 标题字重');
  assertEqual(info.color, 'rgb(29, 29, 31)', 'hero 标题颜色');
  assertEqual(info.sub, 'rgb(110, 110, 115)', '副标题应为次要灰 #6e6e73');
  await page.close();
});

suite.test('主按钮药丸形品牌蓝，次按钮浅灰', async () => {
  const page = await browser.openFile('data-backup.html');
  const info = await page.eval(`(function(){
    var ps = getComputedStyle(document.querySelector('[data-role="export"]'));
    var ghost = getComputedStyle(document.querySelector('.btn-ghost'));
    return {
      radius: parseFloat(ps.borderRadius), bg: ps.backgroundColor, color: ps.color,
      ghostBg: ghost.backgroundColor, ghostColor: ghost.color
    };
  })()`);
  assert(info.radius >= 900, '主按钮不是药丸形：' + info.radius + 'px');
  assertEqual(info.bg, 'rgb(0, 113, 227)', '主按钮背景应为品牌蓝 #0071e3');
  assertEqual(info.color, 'rgb(255, 255, 255)', '主按钮文字应为白色');
  assertEqual(info.ghostBg, 'rgb(245, 245, 247)', '次按钮背景应为浅灰');
  assertEqual(info.ghostColor, 'rgb(29, 29, 31)', '次按钮文字应为墨色');
  await page.close();
});

suite.test('卡片 18px 圆角 + 柔和阴影；模块卡片带 0.3s 悬停上浮动效', async () => {
  const page = await browser.openFile('index.html');
  const info = await page.eval(`(function(){
    var card = getComputedStyle(document.querySelector('.card'));
    var mc = getComputedStyle(document.querySelector('.module-card'));
    return {
      radius: card.borderRadius, shadow: card.boxShadow,
      mcRadius: mc.borderRadius, transition: mc.transitionProperty,
      duration: mc.transitionDuration, easing: mc.transitionTimingFunction
    };
  })()`);
  assertEqual(info.radius, '18px', '卡片圆角应为 18px');
  assert(info.shadow !== 'none', '卡片缺少柔和阴影');
  assertEqual(info.mcRadius, '18px', '模块卡片圆角应为 18px');
  assert(info.transition.includes('transform'), '悬停过渡缺少 transform');
  assert(info.duration.includes('0.3s'), '过渡时长应为 0.3s：' + info.duration);
  assert(info.easing.includes('cubic-bezier'), '过渡缓动应为 cubic-bezier：' + info.easing);
  await page.close();
});

suite.test('导航为半透明毛玻璃（backdrop-filter blur + 半透明白底）', async () => {
  const page = await browser.openFile('index.html');
  const info = await page.eval(`(function(){
    var h = getComputedStyle(document.querySelector('.site-header'));
    return { filter: h.backdropFilter || h.webkitBackdropFilter || '', bg: h.backgroundColor };
  })()`);
  assert(info.filter.includes('blur'), '导航缺少毛玻璃模糊：' + info.filter);
  assert(info.bg.includes('rgba'), '导航底色未半透明：' + info.bg);
  await page.close();
});

suite.test('章节间距 ≥ 32px，体现大留白', async () => {
  const page = await browser.openFile('index.html');
  const gap = await page.eval(`parseFloat(getComputedStyle(document.querySelectorAll('main section')[1]).marginTop)`);
  assert(gap >= 32, '章节间距过小：' + gap + 'px');
  await page.close();
});

suite.test('星级为金色，闯关总览进度条为品牌蓝渐变', async () => {
  const page = await browser.openFile('index.html');
  const info = await page.eval(`(function(){
    return {
      star: getComputedStyle(document.querySelector('.level-stars')).color,
      fill: getComputedStyle(document.querySelector('[data-role="overview-bar"]')).backgroundImage
    };
  })()`);
  assertEqual(info.star, 'rgb(245, 163, 0)', '星级应为金色 #f5a300');
  assert(info.fill.includes('linear-gradient'), '总览进度条缺少品牌蓝渐变');
  await page.close();
});

suite.test('模块页关卡徽标与学习曲线配色对齐新设计', async () => {
  const mod = await browser.openFile('section-1.html');
  const head = await mod.eval(`(function(){
    return {
      badge: getComputedStyle(document.querySelector('.lvl-badge')).backgroundImage,
      cond: getComputedStyle(document.querySelector('.level-cond')).color
    };
  })()`);
  assert(head.badge.includes('linear-gradient'), '关卡徽标缺少渐变');
  assertEqual(head.cond, 'rgb(110, 110, 115)', '通关条件应为次要灰');
  await mod.close();

  const page = await browser.openFile('index.html');
  const chart = await page.eval(`(function(){
    var el = document.createElement('i');
    el.className = 'chart-line';
    document.body.appendChild(el);
    var line = getComputedStyle(el).stroke;
    el.className = 'chart-grid';
    var grid = getComputedStyle(el).stroke;
    el.remove();
    return { line: line, grid: grid };
  })()`);
  assertEqual(chart.line, 'rgb(0, 113, 227)', '曲线应为品牌蓝 #0071e3');
  assertEqual(chart.grid, 'rgb(232, 232, 237)', '网格线应为浅灰 #e8e8ed');
  await page.close();
});

suite.test('改版后首页关键区块齐全且无 JS 报错', async () => {
  const page = await browser.openFile('index.html');
  const info = await page.eval(`(function(){
    return {
      hero: document.querySelectorAll('.hero').length,
      cards: document.querySelectorAll('.module-card').length,
      roadmap: document.querySelectorAll('.roadmap').length,
      plan: document.querySelectorAll('.plan-item').length,
      chart: document.querySelectorAll('[data-role="chart-canvas"]').length,
      overview: document.querySelectorAll('[data-role="level-overview"]').length,
      errors: (window.__pageErrors || []).length
    };
  })()`);
  assertEqual(info.hero, 1, 'hero 区数量');
  assertEqual(info.cards, 4, '模块卡片数量');
  assertEqual(info.roadmap, 1, '学习路线区数量');
  assertEqual(info.plan, 4, '今日计划条目数量');
  assertEqual(info.chart, 1, '学习曲线画布数量');
  assertEqual(info.overview, 1, '闯关总览数量');
  assertEqual(info.errors, 0, '页面存在 JS 报错');
  await page.close();
});

const result = await suite.run();
await browser.close();
summarize([result]);
