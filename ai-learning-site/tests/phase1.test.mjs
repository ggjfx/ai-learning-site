/* 阶段一测试：静态骨架（文件 / 导航 / 样式 / 页面区块）
 * 运行：node tests/phase1.test.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { Suite, assert, assertEqual, summarize } from './lib/runner.mjs';
import { Browser, tempProfile } from './lib/cdp.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const requireCjs = createRequire(import.meta.url);
const COURSE = requireCjs(path.join(ROOT, 'js', 'data.js'));

const PAGE_FILES = [
  'index.html',
  'section-1.html',
  'section-2.html',
  'section-3.html',
  'section-4.html',
  'data-backup.html'
];

const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

const suite = new Suite('阶段一 · 静态骨架');

/* ---------- 静态检查 ---------- */

suite.test('六个页面文件都存在且非空', () => {
  for (const f of PAGE_FILES) {
    assert(fs.existsSync(path.join(ROOT, f)), `缺少页面 ${f}`);
    assert(fs.statSync(path.join(ROOT, f)).size > 2000, `${f} 内容过少`);
  }
});

suite.test('样式与脚本文件存在', () => {
  for (const f of ['css/style.css', 'js/data.js', 'js/store.js', 'js/questions.js', 'js/backup.js', 'js/main.js']) {
    assert(fs.existsSync(path.join(ROOT, f)), `缺少 ${f}`);
  }
});

suite.test('每页都有 UTF-8、viewport、样式表引用', () => {
  for (const f of PAGE_FILES) {
    const html = read(f);
    assert(html.includes('<meta charset="UTF-8">'), `${f} 缺少 UTF-8 声明`);
    assert(html.includes('name="viewport"'), `${f} 缺少 viewport`);
    assert(html.includes('href="css/style.css"'), `${f} 未引用样式表`);
  }
});

suite.test('顶部导航固定 6 项，且与 PRD 一致', () => {
  const labels = ['首页', '生活 AI 认知', '提示词写作', '核心流程理解', '技术栈与项目方向', '本地记录与备份'];
  for (const f of PAGE_FILES) {
    const html = read(f);
    const navBlock = html.match(/<nav class="main-nav"[\s\S]*?<\/nav>/);
    assert(navBlock, `${f} 缺少主导航`);
    const links = [...navBlock[0].matchAll(/<a href="([^"]+)"/g)].map((m) => m[1]);
    assertEqual(links.length, 6, `${f} 导航项数量`);
    const texts = [...navBlock[0].matchAll(/<a[^>]*>([^<]+)</g)].map((m) => m[1]);
    labels.forEach((label, i) => assertEqual(texts[i], label, `${f} 第 ${i + 1} 个导航项文案`));
    links.forEach((href, i) =>
      assertEqual(href, PAGE_FILES[i], `${f} 第 ${i + 1} 个导航链接`)
    );
  }
});

suite.test('每页只有一个当前页高亮，且指向自身', () => {
  for (const f of PAGE_FILES) {
    const html = read(f);
    const actives = [...html.matchAll(/<a href="([^"]+)" class="is-active" aria-current="page">/g)].map((m) => m[1]);
    assertEqual(actives.length, 1, `${f} 高亮项数量`);
    assertEqual(actives[0], f, `${f} 高亮项指向`);
  }
});

suite.test('全站无任何外链资源（离线可用）', () => {
  for (const f of PAGE_FILES) {
    const html = read(f);
    assert(!/\bhttps?:\/\//i.test(html), `${f} 含 http(s) 外链`);
    assert(!html.includes('//cdn'), `${f} 含 CDN 引用`);
    assert(!html.includes('@import'), `${f} 含 CSS @import`);
  }
  const css = read('css/style.css');
  assert(!/\bhttps?:\/\//i.test(css), 'style.css 含外链');
  assert(!css.includes('@import'), 'style.css 含 @import');
  const jsFiles = ['js/data.js', 'js/store.js', 'js/questions.js', 'js/backup.js', 'js/main.js'];
  for (const f of jsFiles) {
    const src = read(f);
    assert(!/\bhttps?:\/\//i.test(src), `${f} 含外链`);
    assert(!src.includes('fetch('), `${f} 含网络请求`);
  }
});

suite.test('页面内所有本地 href / src 目标都存在', () => {
  for (const f of PAGE_FILES) {
    const html = read(f);
    const refs = [...html.matchAll(/(?:href|src)="([^"]+)"/g)].map((m) => m[1]);
    for (const ref of refs) {
      if (ref.startsWith('#') || ref.startsWith('http')) continue;
      const target = path.join(ROOT, ref.split('#')[0]);
      assert(fs.existsSync(target), `${f} 引用的 ${ref} 不存在`);
    }
  }
});

suite.test('生成页面与 data.js 保持同步', () => {
  const { execFileSync } = requireCjs('node:child_process');
  try {
    execFileSync(process.execPath, ['tools/build.mjs', '--check'], { cwd: ROOT, stdio: 'pipe' });
  } catch (err) {
    throw new Error('页面与 data.js 不同步或生成失败：' + (err.stdout ? err.stdout.toString() : '') + (err.stderr ? err.stderr.toString() : ''));
  }
});

suite.test('首页具备五个区块（主介绍/模块卡片/路线/计划/本地数据）', () => {
  const html = read('index.html');
  assert(html.includes('class="hero"'), '缺少主介绍区');
  assertEqual((html.match(/class="module-card"/g) || []).length, 4, '模块卡片数量');
  assert(html.includes('class="roadmap"'), '缺少学习路线区');
  assert(html.includes('id="plan"') || html.includes('class="plan-list"'), '缺少今日计划区');
  assert(html.includes('本地数据说明'), '缺少本地数据说明区');
  assertEqual((html.match(/class="plan-item"/g) || []).length, 4, '今日计划条目数量');
});

suite.test('每个模块页具备七个区块（标题/目标/讲解/案例/练习/小结/底部导航）', () => {
  for (const m of COURSE.modules) {
    const html = read(`${m.id}.html`);
    assert(html.includes('class="module-hero"'), `${m.id} 缺少标题区`);
    assert(html.includes('学习目标'), `${m.id} 缺少学习目标`);
    assert(/class="[^"]*\barticle\b/.test(html), `${m.id} 缺少讲解区`);
    assert(html.includes('<h2>案例</h2>'), `${m.id} 缺少案例区`);
    assert(html.includes('class="exercises"'), `${m.id} 缺少练习区`);
    assert(html.includes('模块小结'), `${m.id} 缺少小结`);
    assert(html.includes('class="footer-nav"'), `${m.id} 缺少底部导航`);
    assertEqual(
      (html.match(/class="q-card"/g) || []).length,
      m.exercises.length,
      `${m.id} 题目卡片数量`
    );
  }
});

/* ---------- 浏览器检查 ---------- */

const port = 9400 + Math.floor(Math.random() * 300);
const browser = new Browser({ profileDir: tempProfile('phase1'), port });

suite.test('浏览器可打开首页，数据与样式正常加载', async () => {
  await browser.start();
  const page = await browser.openFile('index.html');
  const info = await page.eval(`(function(){
    return {
      title: document.title,
      modules: window.AI_COURSE ? window.AI_COURSE.modules.length : 0,
      navCount: document.querySelectorAll('.main-nav a').length,
      cards: document.querySelectorAll('.module-card').length,
      bg: getComputedStyle(document.body).backgroundColor,
      chipBg: getComputedStyle(document.querySelector('.roadmap-step')).backgroundColor,
      cardRadius: getComputedStyle(document.querySelector('.module-card')).borderRadius,
      errors: (window.__pageErrors || []).length
    };
  })()`);
  assert(info.title.includes('AI 启航'), '首页标题不正确');
  assertEqual(info.modules, 4, 'AI_COURSE 模块数量');
  assertEqual(info.navCount, 6, '导航项数量');
  assertEqual(info.cards, 4, '首页模块卡片数量');
  assertEqual(info.bg, 'rgb(238, 242, 234)', '样式表未生效（body 背景色不是设计值 #eef2ea）');
  assertEqual(info.chipBg, 'rgb(230, 239, 227)', '样式表未生效（学习路线节点背景色不是设计值）');
  assertEqual(info.cardRadius, '20px', '样式表未生效（卡片圆角未应用 20px）');
  assertEqual(info.errors, 0, '页面存在 JS 报错');
  await page.close();
});

suite.test('四个模块页与备份页均可正常打开，导航高亮正确', async () => {
  for (const f of PAGE_FILES) {
    const page = await browser.openFile(f);
    const info = await page.eval(`(function(){
      var active = document.querySelector('.main-nav a.is-active');
      return {
        active: active ? active.getAttribute('href') : null,
        h1: document.querySelector('h1') ? document.querySelector('h1').textContent.trim() : '',
        errors: (window.__pageErrors || []).length
      };
    })()`);
    assertEqual(info.active, f, `${f} 当前页高亮`);
    assert(info.h1.length > 0, `${f} 缺少 h1 标题`);
    assertEqual(info.errors, 0, `${f} 页面存在 JS 报错`);
    await page.close();
  }
});

suite.test('模块页题目卡片与数据一一对应', async () => {
  for (const m of COURSE.modules) {
    const page = await browser.openFile(`${m.id}.html`);
    const ids = await page.eval(`Array.prototype.map.call(document.querySelectorAll('.q-card'), function(c){ return c.getAttribute('data-qid'); })`);
    const expected = m.exercises.map((q) => q.id);
    if (JSON.stringify(ids) !== JSON.stringify(expected)) {
      throw new Error(`${m.id} 题目 ID 与数据不一致：${JSON.stringify(ids)} vs ${JSON.stringify(expected)}`);
    }
    await page.close();
  }
});

suite.test('备份页展示四个模块行与全部题目记录位', async () => {
  const page = await browser.openFile('data-backup.html');
  const info = await page.eval(`(function(){
    return {
      rows: document.querySelectorAll('tbody tr[data-module-row]').length,
      chips: document.querySelectorAll('.qlog-chip').length,
      exportBtn: document.querySelector('[data-role="export"]') ? 1 : 0,
      restoreInput: document.querySelector('[data-role="restore-input"]') ? 1 : 0,
      noticeHidden: document.getElementById('storage-notice').hidden
    };
  })()`);
  assertEqual(info.rows, 4, '模块行数量');
  const total = COURSE.modules.reduce((n, m) => n + m.exercises.length, 0);
  assertEqual(info.chips, total, '题记录条数量');
  assertEqual(info.exportBtn, 1, '缺少导出按钮');
  assertEqual(info.restoreInput, 1, '缺少恢复文件输入');
  assertEqual(info.noticeHidden, true, '存储可用时不应显示提示条');
  await page.close();
});

const result = await suite.run();
await browser.close();
summarize([result]);
