/* 阶段八测试：新视觉设计系统（深蓝导航 + 蓝紫渐变 + 纯白卡片、卡通柔和立体）
 * 锁定新设计语言：--navy 深蓝导航、--brand 蓝紫渐变、纯白面板、柔和阴影无发光、
 * 大圆角、2.5D 扁平插画、内联 SVG 图标、本地 Lexend 字体、零外链。
 * 运行：node tests/phase8.test.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Suite, assert, assertEqual, summarize } from './lib/runner.mjs';
import { Browser, tempProfile } from './lib/cdp.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const suite = new Suite('阶段八 · 新视觉设计系统');
const profileDir = tempProfile('phase8');
const browser = new Browser({ profileDir, port: 10300 + Math.floor(Math.random() * 300) });

const rgb = (hex) => {
  const h = hex.replace('#', '');
  const n = parseInt(h, 16);
  return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
};

suite.test('设计令牌与色彩常量齐备', () => {
  const css = fs.readFileSync(path.join(ROOT, 'css', 'style.css'), 'utf8');
  const tokens = {
    '--navy': '#1e2a52',
    '--brand': '#5b6cff',
    '--brand-2': '#8b5cf6',
    '--bg': '#f6f7fb',
    '--panel': '#ffffff',
    '--ink': '#1f2437',
    '--muted': '#7a8194',
    '--ok': '#22a06b',
    '--warn': '#e8960c',
    '--danger': '#e5484d',
    '--star': '#f6b93b'
  };
  for (const [name, value] of Object.entries(tokens)) {
    assert(css.includes(`${name}:${value}`) || css.includes(`${name}: ${value}`), `缺少令牌 ${name}=${value}`);
  }
  assert(/--grad\s*:[^;]*linear-gradient\(135deg\s*,\s*#5b6cff/.test(css), '缺少蓝紫 135deg 渐变');
});

suite.test('深蓝导航：背景 #1e2a52、白色文字、右上搜索图标 + 头像', async () => {
  await browser.start();
  const page = await browser.openFile(path.join(ROOT, 'index.html'));
  await page.waitFor(`document.querySelector('.site-header') !== null`);
  const info = await page.eval(`(function(){
    var header = document.querySelector('.site-header');
    var brand = document.querySelector('.brand');
    var link = document.querySelector('.main-nav a');
    return {
      headerBg: getComputedStyle(header).backgroundColor,
      brandColor: getComputedStyle(brand).color,
      linkColor: getComputedStyle(link).color,
      searchIcon: !!document.querySelector('.nav-icon svg'),
      avatar: (document.querySelector('.avatar') || {}).textContent
    };
  })()`);
  assertEqual(info.headerBg, rgb('#1e2a52'), '导航背景色');
  assert(info.brandColor === rgb('#ffffff') || info.brandColor === 'rgb(255, 255, 255)', '品牌文字应为白色：' + info.brandColor);
  assert(info.linkColor === rgb('#ffffff') || info.linkColor === 'rgb(255, 255, 255)', '导航文字应为白色：' + info.linkColor);
  assert(info.searchIcon, '右上应有搜索图标');
  assertEqual(info.avatar, '启', '右上应有头像');
  await page.close();
});

suite.test('首页横幅：蓝紫渐变背景 + 白色标题 + 2.5D 插画 + 双按钮', async () => {
  const page = await browser.openFile(path.join(ROOT, 'index.html'));
  await page.waitFor(`document.querySelector('.hero') !== null`);
  const info = await page.eval(`(function(){
    var hero = document.querySelector('.hero');
    var h1 = hero.querySelector('h1');
    return {
      bg: getComputedStyle(hero).backgroundImage,
      h1Color: getComputedStyle(h1).color,
      artRect: hero.querySelectorAll('.hero-art svg rect, .hero-art svg path, .hero-art svg circle').length,
      cta: [].map.call(hero.querySelectorAll('.hero-cta a'), function(a){ return a.textContent.trim(); })
    };
  })()`);
  assert(info.bg.includes('linear-gradient'), '横幅应为渐变：' + info.bg);
  assert(info.h1Color === rgb('#ffffff') || info.h1Color === 'rgb(255, 255, 255)', '横幅标题应为白色');
  assert(info.artRect >= 10, '2.5D 插画元素不足');
  assertEqual(info.cta.join('|'), '开始学习|查看课程', '横幅双按钮');
  await page.close();
});

suite.test('柔和立体：卡片大圆角 + 低饱和阴影 + 无发光', async () => {
  const page = await browser.openFile(path.join(ROOT, 'index.html'));
  await page.waitFor(`document.querySelector('.feature-card') !== null`);
  const info = await page.eval(`(function(){
    var card = document.querySelector('.feature-card');
    var btn = document.querySelector('.hero-cta .btn');
    var cs = getComputedStyle(card);
    var bcs = getComputedStyle(btn);
    return {
      cardRadius: cs.borderRadius,
      cardShadow: cs.boxShadow,
      btnRadius: bcs.borderRadius,
      cardBg: cs.backgroundColor
    };
  })()`);
  const cardRadius = parseFloat(info.cardRadius);
  assert(cardRadius >= 18, '功能卡圆角应 ≥ 18px：' + info.cardRadius);
  assertEqual(info.cardBg, 'rgb(255, 255, 255)', '功能卡应为纯白');
  const shadow = info.cardShadow;
  assert(shadow && shadow !== 'none', '应有柔和阴影');
  const blur = parseFloat((shadow.match(/([\d.]+)px/g) || []).pop());
  assert(blur <= 48, '阴影应柔和（模糊半径 ≤ 48px）：' + shadow);
  assert(!/0 0 2[0-9]px|0 0 3[0-9]px/.test(shadow) || blur <= 24, '不应有大范围发光');
  assert(parseFloat(info.btnRadius) >= 12, '按钮圆角应 ≥ 12px');
  await page.close();
});

suite.test('内联 SVG 图标：全站无 <img> 标签，图标与环形图均为本地 SVG', () => {
  for (const f of ['index.html', 'courses.html', 'notes.html', 'data-backup.html', 'section-1.html', 'practice-section-1.html']) {
    const html = fs.readFileSync(path.join(ROOT, f), 'utf8');
    assert(!html.includes('<img'), `${f} 不应使用 <img> 标签`);
  }
  const backup = fs.readFileSync(path.join(ROOT, 'data-backup.html'), 'utf8');
  assert(backup.includes('class="ring"') && backup.includes('<svg'), '环形进度图应为内联 SVG');
  const index = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert(index.includes('feature-icon'), '功能卡图标容器存在');
});

suite.test('字体：本地 Lexend 可变字体生效，无网络字体', async () => {
  const page = await browser.openFile(path.join(ROOT, 'index.html'));
  await page.waitFor(`document.querySelector('.brand') !== null`);
  const font = await page.eval(`getComputedStyle(document.body).fontFamily`);
  assert(font.toLowerCase().includes('lexend'), '正文应使用 Lexend 字体：' + font);
  const css = fs.readFileSync(path.join(ROOT, 'css', 'style.css'), 'utf8');
  assert(css.includes('@font-face'), '缺少 @font-face');
  assert(css.includes('lexend-var.woff2'), '应引用本地字体文件');
  assert(!/url\(\s*['"]?https?:/i.test(css), '不得引用网络字体');
  await page.close();
  await browser.close();
});

summarize([await suite.run()]);
