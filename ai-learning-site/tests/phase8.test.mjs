/* 阶段八测试：Sylva Living Green 视觉重构（第三版设计系统）
 * 锁定第三版设计语言：深绿生态英雄世界、磨砂玻璃、液态金属胶囊按钮、
 * 本地 Lexend 字体、有机圆角、金色星级、品牌绿曲线、深林页脚、零外链约束。
 * 运行：node tests/phase8.test.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Suite, assert, assertEqual, summarize } from './lib/runner.mjs';
import { Browser, tempProfile } from './lib/cdp.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const suite = new Suite('阶段八 · Sylva Living Green 视觉重构');
const css = fs.readFileSync(path.join(ROOT, 'css', 'style.css'), 'utf8');

/* ---------- 静态检查 ---------- */

suite.test('Sylva 设计令牌齐备：苔原底 / 深林墨 / 品牌绿 / 金色星级 / 森林页脚', () => {
  for (const token of ['#eef2ea', '#14281d', '#1c6b45', '#e9a416', '#0e2417', '#16331f', '#f2f7ee', '#dfe8da']) {
    assert(css.includes(token), `缺少设计令牌 ${token}`);
  }
});

suite.test('本地 Lexend 可变字体：@font-face 指向站内 woff2，无网络请求', () => {
  assert(css.includes('@font-face'), '缺少 @font-face');
  assert(/font-family:\s*['"]?Lexend['"]?/.test(css), '字体族不是 Lexend');
  const fontPath = path.join(ROOT, 'assets', 'fonts', 'lexend-var.woff2');
  assert(fs.existsSync(fontPath), '本地字体文件缺失：assets/fonts/lexend-var.woff2');
  assert(fs.statSync(fontPath).size > 10000, '字体文件过小，可能损坏');
  assert(!/url\(\s*['"]?https?:/i.test(css), '字体引用必须为本地相对路径');
});

suite.test('全站样式零外链（无 http / @import）', () => {
  assert(!/\bhttps?:\/\//i.test(css), 'css 含外链');
  assert(!css.includes('@import'), 'css 含 @import');
});

suite.test('滚动显现与减动效降级机制齐备', () => {
  assert(css.includes('js-anim'), '缺少 js-anim 显现类');
  assert(css.includes('[data-reveal]'), '缺少 data-reveal 隐藏样式');
  assert(css.includes('prefers-reduced-motion'), '缺少 prefers-reduced-motion 降级');
});

suite.test('液态金属按钮：渐变胶囊 + 高光层，次按钮无高光', () => {
  assert(/\.btn\s*\{[^}]*linear-gradient/s.test(css), '主按钮缺少金属渐变');
  assert(/border-radius:\s*999px/.test(css), '主按钮应为胶囊形');
  assert(/\.btn::before\s*\{[^}]*content:\s*''/s.test(css), '主按钮缺少高光伪层');
  assert(/\.btn-ghost::before\s*\{[^}]*display:\s*none/s.test(css), '次按钮不应带高光层');
});

/* ---------- 浏览器检查 ---------- */

const port = 9700 + Math.floor(Math.random() * 200);
const browser = new Browser({ profileDir: tempProfile('phase8'), port });

suite.test('body 苔原底 + 深林墨文字，Lexend 字体栈生效', async () => {
  await browser.start();
  const page = await browser.openFile('index.html');
  await page.waitFor(`document.body && document.body.dataset.page === 'index'`, 8000, '首页加载');
  await page.waitFor(`getComputedStyle(document.body).backgroundColor === 'rgb(238, 242, 234)'`, 8000, '样式表生效');
  const info = await page.eval(`(function(){
    var b = getComputedStyle(document.body);
    return { bg: b.backgroundColor, ink: b.color, size: b.fontSize, font: b.fontFamily };
  })()`);
  assertEqual(info.bg, 'rgb(238, 242, 234)', 'body 背景色应为 #eef2ea');
  assertEqual(info.ink, 'rgb(20, 40, 29)', '正文墨色应为 #14281d');
  assertEqual(info.size, '16px', '正文字号');
  assert(info.font.includes('Lexend'), 'Lexend 字体栈未生效：' + info.font);
  await page.close();
});

suite.test('hero 深绿生态世界：渐变底 + 浅色大标题 + 生态画布', async () => {
  const page = await browser.openFile('index.html');
  await page.waitFor(`!!document.querySelector('.hero-canvas')`, 8000, 'hero 画布加载');
  const info = await page.eval(`(function(){
    var hero = document.querySelector('.hero');
    var hs = getComputedStyle(hero);
    var h1 = getComputedStyle(hero.querySelector('h1'));
    var canvas = document.querySelector('[data-role="hero-canvas"]');
    var r = canvas.getBoundingClientRect();
    return {
      bg: hs.backgroundImage, radius: hs.borderRadius, align: hs.textAlign,
      h1Size: parseFloat(h1.fontSize), h1Color: h1.color, h1Weight: h1.fontWeight,
      sub: getComputedStyle(document.querySelector('.hero-sub')).color,
      canvasW: r.width, canvasH: r.height
    };
  })()`);
  assert(info.bg.includes('linear-gradient'), 'hero 应为深绿渐变底');
  assertEqual(info.align, 'center', 'hero 未居中');
  assert(info.h1Size >= 40, 'hero 标题过小：' + info.h1Size + 'px');
  assertEqual(info.h1Weight, '700', 'hero 标题字重');
  assertEqual(info.h1Color, 'rgb(242, 247, 238)', 'hero 标题应为奶油白 #f2f7ee');
  assertEqual(info.sub, 'rgb(185, 212, 189)', '副标题应为浅苔色 #b9d4bd');
  assert(info.canvasW > 100 && info.canvasH > 100, '生态画布尺寸异常');
  await page.close();
});

suite.test('导航与关卡卡片为磨砂玻璃：backdrop-filter + 半透明白', async () => {
  const page = await browser.openFile('index.html');
  await page.waitFor(`!!document.querySelector('.module-card')`, 8000, '关卡卡片加载');
  const info = await page.eval(`(function(){
    var h = getComputedStyle(document.querySelector('.site-header'));
    var mc = getComputedStyle(document.querySelector('.module-card'));
    return {
      hFilter: h.backdropFilter || h.webkitBackdropFilter || '',
      hBg: h.backgroundColor,
      mcBg: mc.backgroundColor, mcRadius: mc.borderRadius,
      mcFilter: mc.backdropFilter || mc.webkitBackdropFilter || '',
      transition: mc.transitionProperty
    };
  })()`);
  assert(info.hFilter.includes('blur'), '导航缺少毛玻璃模糊：' + info.hFilter);
  assert(info.hBg.includes('rgba'), '导航底色未半透明：' + info.hBg);
  assert(info.mcBg.includes('rgba'), '关卡卡片底色未半透明：' + info.mcBg);
  assert(info.mcFilter.includes('blur'), '关卡卡片缺少毛玻璃模糊');
  assertEqual(info.mcRadius, '20px', '关卡卡片圆角应为 20px');
  assert(info.transition.includes('transform'), '悬停过渡缺少 transform');
  await page.close();
});

suite.test('胶囊主按钮为品牌绿金属渐变；次按钮浅玻璃底', async () => {
  const page = await browser.openFile('data-backup.html');
  await page.waitFor(`!!document.querySelector('[data-role="export"]')`, 8000, '导出按钮加载');
  const info = await page.eval(`(function(){
    var ps = getComputedStyle(document.querySelector('[data-role="export"]'));
    var ghost = getComputedStyle(document.querySelector('.btn-ghost'));
    return {
      radius: parseFloat(ps.borderRadius), bg: ps.backgroundImage, color: ps.color,
      ghostBg: ghost.backgroundColor, ghostColor: ghost.color
    };
  })()`);
  assert(info.radius >= 900, '主按钮不是胶囊形：' + info.radius + 'px');
  assert(info.bg.includes('linear-gradient'), '主按钮应为金属渐变');
  assertEqual(info.color, 'rgb(255, 255, 255)', '主按钮文字应为白色');
  assert(info.ghostBg.includes('rgba'), '次按钮应为半透明玻璃底');
  assertEqual(info.ghostColor, 'rgb(20, 40, 29)', '次按钮文字应为深林墨');
  await page.close();
});

suite.test('星级为金色，闯关总览为深绿玻璃板 + 绿色渐变进度条', async () => {
  const page = await browser.openFile('index.html');
  await page.waitFor(`!!document.querySelector('[data-role="level-overview"]')`, 8000, '闯关总览加载');
  const info = await page.eval(`(function(){
    var ov = getComputedStyle(document.querySelector('[data-role="level-overview"]'));
    return {
      star: getComputedStyle(document.querySelector('.level-stars')).color,
      ovBg: ov.backgroundColor, ovFilter: ov.backdropFilter || ov.webkitBackdropFilter || '',
      fill: getComputedStyle(document.querySelector('[data-role="overview-bar"]')).backgroundImage,
      barBg: getComputedStyle(document.querySelector('.level-bar')).backgroundColor
    };
  })()`);
  assertEqual(info.star, 'rgb(233, 164, 22)', '星级应为金色 #e9a416');
  assert(info.ovBg.includes('rgba'), '闯关总览应为半透明玻璃板');
  assert(info.ovFilter.includes('blur'), '闯关总览缺少磨砂模糊');
  assert(info.fill.includes('linear-gradient'), '进度条缺少绿色渐变');
  assert(info.barBg.includes('rgba'), '进度条底色应为半透明白');
  await page.close();
});

suite.test('模块页关卡徽标为绿色金属渐变，学习曲线用品牌绿', async () => {
  const mod = await browser.openFile('section-1.html');
  await mod.waitFor(`!!document.querySelector('.lvl-badge')`, 8000, '关卡徽标加载');
  const head = await mod.eval(`(function(){
    var h1 = getComputedStyle(document.querySelector('.module-hero h1'));
    return {
      badge: getComputedStyle(document.querySelector('.lvl-badge')).backgroundImage,
      heroBg: getComputedStyle(document.querySelector('.module-hero')).backgroundColor,
      h1Size: parseFloat(h1.fontSize)
    };
  })()`);
  assert(head.badge.includes('linear-gradient'), '关卡徽标缺少渐变');
  assertEqual(head.heroBg, 'rgb(255, 255, 255)', '模块 hero 应为白面板');
  assert(head.h1Size >= 32, '模块 hero 标题过小');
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
  assertEqual(chart.line, 'rgb(28, 107, 69)', '曲线应为品牌绿 #1c6b45');
  assertEqual(chart.grid, 'rgb(219, 230, 213)', '网格线应为浅苔绿 #dbe6d5');
  await page.close();
});

suite.test('页脚为深林绿底 + 浅苔文字', async () => {
  const page = await browser.openFile('index.html');
  await page.waitFor(`!!document.querySelector('.site-footer p')`, 8000, '页脚加载');
  const info = await page.eval(`(function(){
    var el = document.querySelector('.site-footer');
    var f = getComputedStyle(el);
    return { bg: f.backgroundColor, color: getComputedStyle(el.querySelector('p')).color };
  })()`);
  assertEqual(info.bg, 'rgb(14, 36, 23)', '页脚应为深林绿 #0e2417');
  assertEqual(info.color, 'rgb(169, 196, 174)', '页脚文字应为浅苔色 #a9c4ae');
  await page.close();
});

suite.test('重构后全站 6 页结构齐全且无 JS 报错', async () => {
  const checks = [
    ['index.html', `(function(){
      return {
        hero: document.querySelectorAll('.hero').length,
        canvas: document.querySelectorAll('[data-role="hero-canvas"]').length,
        cards: document.querySelectorAll('.module-card').length,
        overview: document.querySelectorAll('[data-role="level-overview"]').length,
        chart: document.querySelectorAll('[data-role="chart-canvas"]').length,
        reveal: document.querySelectorAll('[data-reveal]').length,
        errors: (window.__pageErrors || []).length
      };
    })()`],
    ['section-1.html', `(function(){
      return {
        lvl: document.querySelectorAll('.lvl-badge').length,
        reveal: document.querySelectorAll('[data-reveal]').length,
        errors: (window.__pageErrors || []).length
      };
    })()`],
    ['data-backup.html', `(function(){
      return {
        rows: document.querySelectorAll('[data-module-row]').length,
        reveal: document.querySelectorAll('[data-reveal]').length,
        errors: (window.__pageErrors || []).length
      };
    })()`]
  ];
  for (const [file, expr] of checks) {
    const page = await browser.openFile(file);
    await page.waitFor(`document.body && document.body.dataset.page !== '' && !!document.querySelector('[data-reveal]')`, 8000, `${file} 加载`);
    const info = await page.eval(expr);
    if (file === 'index.html') {
      assertEqual(info.hero, 1, '首页 hero 区数量');
      assertEqual(info.canvas, 1, '首页生态画布数量');
      assertEqual(info.cards, 4, '首页关卡卡片数量');
      assertEqual(info.overview, 1, '闯关总览数量');
      assertEqual(info.chart, 1, '学习曲线画布数量');
      assert(info.reveal >= 5, '首页滚动显现区块过少');
    } else if (file === 'section-1.html') {
      assertEqual(info.lvl, 1, '模块页关卡徽标数量');
      assert(info.reveal >= 4, '模块页滚动显现区块过少');
    } else {
      assertEqual(info.rows, 4, '备份页模块行数');
      assert(info.reveal >= 3, '备份页滚动显现区块过少');
    }
    assertEqual(info.errors, 0, `${file} 存在 JS 报错`);
    await page.close();
  }
  await browser.openFile('section-2.html');
  await browser.openFile('section-3.html');
  await browser.openFile('section-4.html');
  const last = await browser.openFile('section-4.html');
  await last.waitFor(`!!document.querySelector('[data-reveal]')`, 8000, 'section-4 加载');
  const lastInfo = await last.eval(`(function(){
    return { errors: (window.__pageErrors || []).length, reveal: document.querySelectorAll('[data-reveal]').length };
  })()`);
  assertEqual(lastInfo.errors, 0, 'section-4.html 存在 JS 报错');
  assert(lastInfo.reveal >= 4, 'section-4 滚动显现区块过少');
  await last.close();
});

const result = await suite.run();
await browser.close();
summarize([result]);
