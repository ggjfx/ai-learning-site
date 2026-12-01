/* 阶段六测试：整体验收（全页面无脚本报错 / 单一 h1 / 无 JS 可读 / 降级动效 / 响应式基础）
 * 运行：node tests/phase6.test.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Suite, assert, assertEqual, summarize } from './lib/runner.mjs';
import { Browser, tempProfile } from './lib/cdp.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const suite = new Suite('阶段六 · 整体验收');
const profileDir = tempProfile('phase6');
const browser = new Browser({ profileDir, port: 10100 + Math.floor(Math.random() * 300) });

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

suite.test('全部 12 页打开无脚本报错、唯一 h1、页脚离线说明齐全', async () => {
  await browser.start();
  for (const f of PAGES) {
    const page = await browser.openFile(path.join(ROOT, f));
    await page.waitFor(`document.querySelector('h1') !== null`);
    await page.waitFor(`document.querySelector('.site-footer') !== null`);
    const info = await page.eval(`(function(){
      return {
        h1: document.querySelectorAll('h1').length,
        footer: document.querySelector('.site-footer').textContent,
        nav: document.querySelectorAll('.main-nav a').length
      };
    })()`);
    assertEqual(info.h1, 1, `${f} 应只有一个 h1`);
    assert(info.footer.includes('离线') && info.footer.includes('不联网'), `${f} 页脚缺少离线说明`);
    assertEqual(info.nav, 5, `${f} 导航项数量`);
    assertEqual(page.errors.length, 0, `${f} 页面脚本报错：` + page.errors.join('; '));
    await page.close();
  }
  await browser.close();
});

suite.test('无 JS 场景：正文与题干默认可见（不依赖 js-anim 类）', () => {
  const css = fs.readFileSync(path.join(ROOT, 'css', 'style.css'), 'utf8');
  assert(css.includes('js-anim'), '缺少 js-anim 动画钩子');
  assert(css.includes('prefers-reduced-motion'), '缺少 prefers-reduced-motion 降级');
  /* 无 js-anim 类时 [data-reveal] 内容必须默认可见——由 CSS 保证，这里验证隐藏规则都挂在 .js-anim 下 */
  const hiddenRules = css.match(/\[data-reveal\][^{]*\{[^}]*\}/g) || [];
  for (const rule of hiddenRules) {
    assert(!rule.includes('display: none'), '无 JS 时不得隐藏内容：' + rule.slice(0, 80));
  }
});

suite.test('降级动效：模拟 prefers-reduced-motion 时内容完全可见', async () => {
  await browser.start();
  const page = await browser.openFile(path.join(ROOT, 'index.html'));
  await page.send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: 'reduce' }]
  });
  await page.reload();
  await page.waitFor(`document.querySelectorAll('[data-reveal]').length > 0`);
  const visible = await page.eval(`(function(){
    var els = document.querySelectorAll('[data-reveal]');
    var ok = true;
    for (var i = 0; i < els.length; i += 1) {
      var cs = getComputedStyle(els[i]);
      if (cs.display === 'none' || Number(cs.opacity) === 0) ok = false;
    }
    return { ok: ok, count: els.length };
  })()`);
  assert(visible.ok, '降级动效下内容应可见');
  assert(visible.count >= 4, '首页应有多个 reveal 区块');
  await page.close();
  await browser.close();
});

suite.test('入场动效：js-anim 类注入、滚动后 is-in 生效且区块恢复可见', async () => {
  await browser.start();
  const page = await browser.openFile(path.join(ROOT, 'index.html'));
  await page.waitFor(`document.documentElement.classList.contains('js-anim')`);
  const hasAnim = await page.eval(`document.documentElement.classList.contains('js-anim')`);
  assert(hasAnim, '应注入 js-anim 类');
  /* 视口内的区块滚动显现后必须真的可见（computed opacity 回到 1） */
  await page.eval(`(function(){
    var els = document.querySelectorAll('[data-reveal]');
    if (els.length) els[els.length - 1].scrollIntoView({ block: 'center' });
  })()`);
  await page.waitFor(`(function(){
    var els = document.querySelectorAll('[data-reveal]');
    for (var i = 0; i < els.length; i += 1) {
      if (els[i].classList.contains('is-in') && Number(getComputedStyle(els[i]).opacity) === 1) return true;
    }
    return false;
  })()`, 10000, '等待 is-in 区块过渡到 opacity=1');
  const check = await page.eval(`(function(){
    var els = document.querySelectorAll('[data-reveal]');
    var anyIn = [].some.call(els, function(el){ return el.classList.contains('is-in'); });
    var visibleCount = 0;
    for (var i = 0; i < els.length; i += 1) {
      if (els[i].classList.contains('is-in') && Number(getComputedStyle(els[i]).opacity) === 1) visibleCount += 1;
    }
    return { anyIn: anyIn, visibleCount: visibleCount };
  })()`);
  assert(check.anyIn, '滚动后应有区块进入动画完成态');
  assert(check.visibleCount > 0, 'is-in 区块的 computed opacity 必须为 1（否则类名与 CSS 脱节，内容会消失）');
  await page.close();
  await browser.close();
});

suite.test('响应式基础：窄视口下导航不横向溢出、布局降级不报错', async () => {
  await browser.start();
  const page = await browser.openFile(path.join(ROOT, 'index.html'));
  await page.send('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true
  });
  await page.reload();
  await page.waitFor(`document.querySelector('.main-nav') !== null`);
  const info = await page.eval(`(function(){
    return {
      overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      navVisible: document.querySelector('.main-nav').getBoundingClientRect().height > 0
    };
  })()`);
  assert(!info.overflowX, '窄视口不应出现横向溢出');
  assert(info.navVisible, '窄视口下导航应可见');
  assertEqual(page.errors.length, 0, '页面脚本报错：' + page.errors.join('; '));
  await page.close();
  await browser.close();
});

summarize([await suite.run()]);
