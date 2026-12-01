/* 阶段一测试：新视觉静态骨架（深蓝导航 + 蓝紫渐变 + 纯白卡片、卡通柔和立体）
 * 覆盖：12 个页面文件、导航 5 项、品牌、设计令牌、离线零外链、基础可访问性
 * 运行：node tests/phase1.test.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { Suite, assert, assertEqual, summarize } from './lib/runner.mjs';
import { Browser, tempProfile } from './lib/cdp.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const suite = new Suite('阶段一 · 新视觉静态骨架');
const profileDir = tempProfile('phase1');
const browser = new Browser({ profileDir, port: 9600 + Math.floor(Math.random() * 300) });

const PAGES = [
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

const NAV = ['首页', '课程分类', '我的学习', '学习记录', '数据备份'];

function readHtml(file) {
  return fs.readFileSync(path.join(ROOT, file), 'utf8');
}

suite.test('12 个页面文件齐全，且与 data.js 同步（build --check）', () => {
  for (const f of PAGES) assert(fs.existsSync(path.join(ROOT, f)), `缺少 ${f}`);
  const res = spawnSync(process.execPath, ['tools/build.mjs', '--check'], { cwd: ROOT, encoding: 'utf8' });
  assertEqual(res.status, 0, 'build --check 失败：' + (res.stdout || '') + (res.stderr || ''));
});

suite.test('每个页面：lang=zh-CN、唯一 h1、品牌「启航学习空间」、5 项导航', () => {
  for (const f of PAGES) {
    const html = readHtml(f);
    assert(/<html lang="zh-CN">/.test(html), `${f} 缺少 lang="zh-CN"`);
    const h1 = html.match(/<h1[^>]*>/g) || [];
    assertEqual(h1.length, 1, `${f} 的 h1 数量应为 1`);
    assert(html.includes('启航学习空间'), `${f} 缺少品牌名`);
    for (const label of NAV) assert(html.includes(label), `${f} 导航缺少「${label}」`);
  }
});

suite.test('导航结构与链接正确（首页/课程分类/我的学习/学习记录/数据备份）', () => {
  const html = readHtml('index.html');
  assert(html.includes('href="index.html"'), '缺少首页链接');
  assert(html.includes('href="courses.html"'), '缺少课程分类链接');
  assert(html.includes('href="section-1.html"'), '缺少我的学习链接');
  assert(html.includes('href="data-backup.html#records"'), '缺少学习记录链接');
  assert(html.includes('href="data-backup.html#backup"'), '缺少数据备份链接');
});

suite.test('每个页面 body 带 data-page；练习页带 data-module', () => {
  for (const f of PAGES) {
    const html = readHtml(f);
    assert(/<body[^>]*data-page="[a-z-]+"/.test(html), `${f} 缺少 data-page`);
  }
  for (let i = 1; i <= 4; i += 1) {
    const study = readHtml(`section-${i}.html`);
    const practice = readHtml(`practice-section-${i}.html`);
    assert(study.includes(`data-page="section" data-module="section-${i}"`), `section-${i} 属性缺失`);
    assert(practice.includes(`data-page="practice" data-module="section-${i}"`), `practice-section-${i} 属性缺失`);
  }
});

suite.test('所有按钮 type="button"，所有输入控件有标签或 aria-label', () => {
  for (const f of PAGES) {
    const html = readHtml(f);
    const badBtn = html.match(/<button(?![^>]*type="button")[^>]*>/g);
    assert(!badBtn, `${f} 存在未声明 type="button" 的按钮：${badBtn && badBtn[0]}`);
    const controls = [...html.matchAll(/<(input|select|textarea)([^>]*)>/g)];
    for (const m of controls) {
      const attrs = m[2];
      const hasAria = /aria-label="/.test(attrs);
      const idM = attrs.match(/id="([^"]+)"/);
      const labelledByFor = idM && html.includes(`for="${idM[1]}"`);
      assert(hasAria || labelledByFor, `${f} 的 <${m[1]}> 缺少标签：${attrs.slice(0, 80)}`);
    }
  }
});

suite.test('零外链：HTML / CSS / JS 无 http(s) 链接，CSS 无 @import', () => {
  const htmlAll = PAGES.map(readHtml)
    .join('\n')
    .replace(/xmlns="http:\/\/www\.w3\.org\/2000\/svg"/g, ''); // SVG 命名空间不是外链
  assert(!/https?:\/\//i.test(htmlAll), 'HTML 含外部链接');
  const css = fs.readFileSync(path.join(ROOT, 'css', 'style.css'), 'utf8');
  assert(!/https?:\/\//i.test(css), 'CSS 含外部链接');
  assert(!css.includes('@import'), 'CSS 含 @import');
  for (const f of fs.readdirSync(path.join(ROOT, 'js'))) {
    const src = fs.readFileSync(path.join(ROOT, 'js', f), 'utf8');
    assert(!/\bhttps?:\/\//i.test(src), `${f} 含外链`);
    assert(!src.includes('fetch('), `${f} 含 fetch`);
    assert(!src.includes('XMLHttpRequest'), `${f} 含 XMLHttpRequest`);
  }
});

suite.test('新设计令牌写入 style.css（深蓝 / 蓝紫渐变 / 纯白）', () => {
  const css = fs.readFileSync(path.join(ROOT, 'css', 'style.css'), 'utf8');
  for (const token of ['--navy', '--brand', '--brand-2', '--grad', '--bg', '--panel', '--ink', '--muted', '--ok', '--warn', '--danger', '--star']) {
    assert(css.includes(token), `缺少设计令牌 ${token}`);
  }
  assert(css.includes('#1e2a52'), '缺少深蓝导航色 #1e2a52');
  assert(css.includes('#5b6cff'), '缺少品牌蓝 #5b6cff');
  assert(css.includes('#8b5cf6'), '缺少品牌紫 #8b5cf6');
  assert(css.includes('135deg'), '缺少 135deg 渐变');
});

suite.test('本地字体仍可用，且无网络字体引用', () => {
  const fontPath = path.join(ROOT, 'assets', 'fonts', 'lexend-var.woff2');
  assert(fs.existsSync(fontPath), '缺少本地字体 lexend-var.woff2');
  const css = fs.readFileSync(path.join(ROOT, 'css', 'style.css'), 'utf8');
  assert(css.includes('lexend-var.woff2'), 'CSS 未引用本地字体');
});

suite.test('浏览器打开首页：品牌标题、5 项导航、无脚本报错', async () => {
  await browser.start();
  const page = await browser.openFile(path.join(ROOT, 'index.html'));
  await page.waitFor(`document.querySelector('h1') && document.querySelector('h1').textContent.includes('启航')`);
  const info = await page.eval(`(function(){
    return {
      h1: document.querySelector('h1').textContent.trim(),
      navCount: document.querySelectorAll('.main-nav a').length,
      navText: [].map.call(document.querySelectorAll('.main-nav a'), function(a){ return a.textContent.trim(); }),
      brand: document.querySelector('.brand') ? document.querySelector('.brand').textContent.trim() : ''
    };
  })()`);
  assert(info.h1.includes('启航学习空间'), '首页 h1 不是品牌名');
  assertEqual(info.navCount, 5, '导航项数量');
  assertEqual(info.navText.join('|'), NAV.join('|'), '导航文案');
  assert(info.brand.includes('启航学习空间'), '品牌栏文案');
  assertEqual(page.errors.length, 0, '页面脚本报错：' + page.errors.join('; '));
  await page.close();
  await browser.close();
});

summarize([await suite.run()]);
