/* 阶段六测试：整体验收（导航全链路 / 无外链 / 响应式 / 无 JS 可读 / 存储禁用兜底 / 端到端闭环）
 * 运行：node tests/phase6.test.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { Suite, assert, assertEqual, summarize } from './lib/runner.mjs';
import { Browser, tempProfile } from './lib/cdp.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const requireCjs = createRequire(import.meta.url);
const COURSE = requireCjs(path.join(ROOT, 'js', 'data.js'));

const suite = new Suite('阶段六 · 整体验收');
const port = 9400 + Math.floor(Math.random() * 300);
const profileDir = tempProfile('phase6');
const downloadDir = tempProfile('phase6-dl');
fs.mkdirSync(downloadDir, { recursive: true });
const browser = new Browser({ profileDir, port });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const readStore = `JSON.parse(localStorage.getItem('ai-learn-progress-v1') || '{}')`;
const fileUrl = (f) => pathToFileURL(path.join(ROOT, f)).href;

async function clickAndWait(page, selector, expectSuffix) {
  await page.eval(`(function(){ var el = document.querySelector(${JSON.stringify(selector)}); el.click(); return 1; })()`);
  await page.waitFor(
    `location.pathname.endsWith(${JSON.stringify(expectSuffix)}) && document.readyState === 'complete'`,
    8000,
    `点击 ${selector} 后跳转 ${expectSuffix}`
  );
  await sleep(200);
}

async function setFileInput(page, filePath) {
  const doc = await page.send('DOM.getDocument', { depth: -1 });
  const node = await page.send('DOM.querySelector', { nodeId: doc.root.nodeId, selector: '[data-role="restore-input"]' });
  if (!node.nodeId) throw new Error('找不到恢复文件输入框');
  await page.send('DOM.setFileInputFiles', { files: [filePath], nodeId: node.nodeId });
}

function pickRecords(recs) {
  return Object.keys(recs || {})
    .sort()
    .map((k) => {
      const r = recs[k] || {};
      return [k, !!r.revealed, JSON.stringify(r.answer === undefined ? null : r.answer), r.selfMark || 'none'].join(':');
    })
    .join('|');
}

suite.test('全链路导航：首页→模块一~四→备份页→首页，逐页高亮正确', async () => {
  await browser.start();
  const page = await browser.openFile('index.html');
  const chain = [
    ['[data-module-card="section-1"]', 'section-1.html'],
    ['.footer-nav a[href="section-2.html"]', 'section-2.html'],
    ['.footer-nav a[href="section-3.html"]', 'section-3.html'],
    ['.footer-nav a[href="section-4.html"]', 'section-4.html'],
    ['.footer-nav a[href="data-backup.html"]', 'data-backup.html'],
    ['.main-nav a[href="index.html"]', 'index.html']
  ];
  for (const [sel, target] of chain) {
    await clickAndWait(page, sel, target);
    const active = await page.eval(`(function(){ var a = document.querySelector('.main-nav a.is-active'); return a ? a.getAttribute('href') : null; })()`);
    assertEqual(active, target, `到达 ${target} 后导航高亮`);
  }
  assertEqual(page.errors.length, 0, '导航过程中出现脚本错误');
  await page.close();
});

suite.test('全站无任何网络请求（纯本地文件加载）', async () => {
  const page = await browser.newPage('about:blank');
  await page.send('Network.enable');
  for (const f of ['index.html', 'section-1.html', 'section-2.html', 'section-3.html', 'section-4.html', 'data-backup.html']) {
    await page.goto(fileUrl(f));
    await sleep(250);
  }
  const urls = page.events.filter((e) => e.method === 'Network.requestWillBeSent').map((e) => e.params.request.url);
  assert(urls.length > 10, '未捕获到页面资源请求，测试无效');
  const external = urls.filter((u) => !/^file:\/\//.test(u) && !/^data:/.test(u) && !/^blob:/.test(u));
  assertEqual(external.length, 0, `存在外部请求：${external.slice(0, 3).join(' / ')}`);
  await page.close();
});

suite.test('响应式：1440 / 1024 / 768 宽度下无横向溢出', async () => {
  const page = await browser.openFile('index.html');
  for (const width of [1440, 1024, 768]) {
    await page.send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
    await sleep(350);
    for (const f of ['index.html', 'section-1.html', 'data-backup.html']) {
      if (!page.info.url.endsWith(f)) await page.goto(fileUrl(f));
      const info = await page.eval(`(function(){
        return {
          scrollW: document.documentElement.scrollWidth,
          innerW: window.innerWidth,
          bodyOverflowX: getComputedStyle(document.body).overflowX
        };
      })()`);
      assert(info.scrollW <= info.innerW + 1, `${width}px 宽度下 ${f} 出现横向溢出（${info.scrollW} > ${info.innerW}）`);
    }
  }
  await page.send('Emulation.clearDeviceMetricsOverride');
  await page.close();
});

suite.test('去除脚本后（相当于关闭 JS），文章与题干仍可完整阅读', async () => {
  const src = fs.readFileSync(path.join(ROOT, 'section-1.html'), 'utf8');
  const noJs = src.replace(/<script[\s\S]*?<\/script>/g, '');
  const tmpFile = path.join(ROOT, '_nojs-check.html');
  fs.writeFileSync(tmpFile, noJs, 'utf8');
  try {
    const page = await browser.openFile('_nojs-check.html');
    const info = await page.eval(`(function(){
      return {
        paragraphs: document.querySelectorAll('.article p').length,
        stems: document.querySelectorAll('.q-stem').length,
        options: document.querySelectorAll('.q-option').length,
        blanks: document.querySelectorAll('.q-input').length,
        matches: document.querySelectorAll('.q-match-select').length,
        answerHidden: Array.prototype.every.call(document.querySelectorAll('.q-answer'), function(a){ return a.hidden; }),
        flowNodes: document.querySelectorAll('.flow-node').length
      };
    })()`);
    assert(info.paragraphs >= 10, '无 JS 时文章段落不足');
    assertEqual(info.stems, 6, '无 JS 时题干数量');
    assertEqual(info.options, 12, '无 JS 时选项数量（2 道单选 ×4 + 2 道判断 ×2）');
    assertEqual(info.blanks, 2, '无 JS 时填空题输入框数量');
    assertEqual(info.matches, 4, '无 JS 时匹配题选择框数量');
    assertEqual(info.answerHidden, true, '无 JS 时答案区应保持收起');
    assertEqual(page.errors.length, 0, '无 JS 页面出现异常');
    await page.close();
  } finally {
    fs.unlinkSync(tmpFile);
  }
});

suite.test('localStorage 被禁用时不白屏，给出提示且交互仍可用（内存兜底）', async () => {
  const page = await browser.newPage('about:blank');
  await page.send('Page.addScriptToEvaluateOnNewDocument', {
    source:
      "Object.defineProperty(window,'localStorage',{configurable:true,get:function(){throw new DOMException('storage disabled','SecurityError');}});"
  });
  await page.goto(fileUrl('section-1.html'));
  const info = await page.eval(`(function(){
    var card = document.querySelector('[data-qid="m1-q1"]');
    card.querySelector('.q-reveal').click();
    var toast = document.getElementById('toast');
    return {
      cards: document.querySelectorAll('.q-card').length,
      toastVisible: toast ? !toast.hidden : false,
      toastText: toast ? toast.textContent : '',
      answerOpened: !card.querySelector('.q-answer').hidden,
      errors: (window.__pageErrors || []).length
    };
  })()`);
  assertEqual(info.cards, 6, '存储禁用时页面内容缺失');
  assertEqual(info.toastVisible, true, '存储禁用时未提示');
  assert(info.toastText.includes('本地存储'), '提示文案未说明本地存储：' + info.toastText);
  assertEqual(info.answerOpened, true, '存储禁用时应仍能查看答案');
  assertEqual(info.errors, 0, '存储禁用时页面报错');
  await page.close();
});

suite.test('结构规范：语言声明、单一 h1、按钮可点击、输入均有标签', async () => {
  for (const f of ['index.html', 'section-1.html', 'section-2.html', 'section-3.html', 'section-4.html', 'data-backup.html']) {
    const page = await browser.openFile(f);
    const info = await page.eval(`(function(){
      var buttons = document.querySelectorAll('button');
      var badType = [].filter.call(buttons, function(b){ return b.getAttribute('type') !== 'button'; }).length;
      var fields = document.querySelectorAll('input[type="text"], select, textarea');
      var unlabeled = [].filter.call(fields, function(el){
        return !(el.getAttribute('aria-label') || (el.labels && el.labels.length));
      }).length;
      return {
        lang: document.documentElement.lang,
        h1: document.querySelectorAll('h1').length,
        badType: badType,
        unlabeled: unlabeled,
        externalImgs: document.querySelectorAll('img').length
      };
    })()`);
    assertEqual(info.lang, 'zh-CN', `${f} 语言声明`);
    assertEqual(info.h1, 1, `${f} 应只有一个 h1`);
    assertEqual(info.badType, 0, `${f} 存在非 button 类型的按钮`);
    assertEqual(info.unlabeled, 0, `${f} 存在无标签的输入控件`);
    await page.close();
  }
});

suite.test('PRD §9.4 核心专题与题库覆盖达标', () => {
  const index = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const all = ['index.html', 'section-1.html', 'section-2.html', 'section-3.html', 'section-4.html']
    .map((f) => fs.readFileSync(path.join(ROOT, f), 'utf8'))
    .join('\n');
  for (const kw of ['LLM', '提示词', 'RAG', 'Agent Loop', '机器学习', '向量']) {
    assert(all.includes(kw), `全站缺少核心专题：${kw}`);
  }
  COURSE.modules.forEach((m) => {
    assert(m.exercises.length >= 5, `${m.no} 题量不足 5 题`);
  });
  assert(index.includes('本地数据说明'), '首页缺少本地数据说明');
  const scripts = ['js/store.js', 'js/questions.js', 'js/backup.js', 'js/main.js']
    .map((f) => fs.readFileSync(path.join(ROOT, f), 'utf8'))
    .join('\n');
  assert(!/fetch\(|XMLHttpRequest/.test(scripts), '脚本中存在网络请求代码');
  assert(!/https?:\/\//.test(scripts), '脚本中存在外链地址');
});

suite.test('端到端闭环：学习→计划完成→导出备份→数据丢失→恢复', async () => {
  const page = await browser.openFile('index.html');
  await clickAndWait(page, '[data-module-card="section-1"]', 'section-1.html');

  // 答完模块一并记录自评
  await page.eval(`(function(){
    [].forEach.call(document.querySelectorAll('.q-card'), function(card){
      var btn = card.querySelector('.q-reveal');
      if (btn.getAttribute('aria-expanded') === 'false') btn.click();
    });
    document.querySelector('[data-qid="m1-q2"] [data-mark="correct"]').click();
  })()`);
  const moduleState = await page.eval(`document.querySelector('[data-role="module-status"]').getAttribute('data-status')`);
  assertEqual(moduleState, 'completed', '答完后模块应已完成');

  // 回首页确认今日计划同步
  await clickAndWait(page, '.footer-nav a[href="index.html"]', 'index.html');
  const planStatus = await page.eval(`document.querySelector('[data-plan-item="section-1"] [data-role="plan-status"]').getAttribute('data-status')`);
  assertEqual(planStatus, 'completed', '首页今日计划未同步');

  // 备份页导出
  await clickAndWait(page, '.main-nav a[href="data-backup.html"]', 'data-backup.html');
  await page.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: downloadDir });
  await page.eval(`document.querySelector('[data-role="export"]').click()`);
  let files = [];
  const deadline = Date.now() + 12000;
  while (Date.now() < deadline) {
    files = fs.readdirSync(downloadDir).filter((f) => f.toLowerCase().endsWith('.json'));
    if (files.length) break;
    await sleep(300);
  }
  assert(files.length > 0, '未生成备份文件');
  const backupPath = path.join(downloadDir, files.sort().pop());
  const exported = JSON.parse(fs.readFileSync(backupPath, 'utf8'));

  // 模拟数据丢失
  await page.eval(`(function(){ AIStore.reset(); AIBackup.render(); })()`);
  const lost = await page.eval(`(${readStore})`);
  assertEqual(Object.keys(lost.questions || {}).length, 0, '重置后仍有记录');

  // 从备份恢复
  await setFileInput(page, backupPath);
  await page.waitFor(`document.querySelector('[data-role="backup-status"]').textContent.indexOf('已从备份恢复') >= 0`, 10000, '恢复完成');

  const restored = await page.eval(`(function(){
    return {
      stored: ${readStore},
      rows: [].map.call(document.querySelectorAll('[data-module-row]'), function(r){
        return r.getAttribute('data-module-row') + ':' + r.querySelector('[data-role="row-status"] .badge').getAttribute('data-status');
      })
    };
  })()`);
  assertEqual(restored.rows[0], 'section-1:completed', '恢复后模块一应已完成');
  assertEqual(pickRecords(restored.stored.questions), pickRecords(exported.data.questions), '恢复后的记录与备份不一致');

  // 再次进入首页，计划应为已完成
  await clickAndWait(page, '.main-nav a[href="index.html"]', 'index.html');
  const plan2 = await page.eval(`document.querySelector('[data-plan-item="section-1"] [data-role="plan-status"]').getAttribute('data-status')`);
  assertEqual(plan2, 'completed', '恢复后首页计划未同步');
  await page.close();
});

const result = await suite.run();
await browser.close();
summarize([result]);
