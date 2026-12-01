/* 阶段五测试：阅读笔记 + 学习记录展示 + 备份导出 / 导入恢复（含笔记与客观判分）
 * 运行：node tests/phase5.test.mjs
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

const suite = new Suite('阶段五 · 阅读笔记与本地备份恢复');
const port = 10000 + Math.floor(Math.random() * 300);
const profileDir = tempProfile('phase5');
const downloadDir = tempProfile('phase5-dl');
fs.mkdirSync(downloadDir, { recursive: true });
const browser = new Browser({ profileDir, port });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function setFileInput(page, filePath) {
  const doc = await page.send('DOM.getDocument', { depth: -1 });
  const node = await page.send('DOM.querySelector', { nodeId: doc.root.nodeId, selector: '[data-role="restore-input"]' });
  if (!node.nodeId) throw new Error('找不到恢复文件输入框');
  await page.send('DOM.setFileInputFiles', { files: [filePath], nodeId: node.nodeId });
}

async function noteList(page) {
  return page.eval(`(function(){
    var items = [].map.call(document.querySelectorAll('[data-role="note-list"] .note-item'), function (li) {
      return {
        tag: li.querySelector('.note-tag').textContent.trim(),
        text: li.querySelector('.note-text').textContent.trim()
      };
    });
    return {
      items: items,
      count: document.querySelector('[data-role="note-count"]').textContent.trim(),
      empty: !!document.querySelector('[data-role="note-list"] .note-empty')
    };
  })()`);
}

suite.test('笔记页初始为空列表', async () => {
  await browser.start();
  const page = await browser.openFile(path.join(ROOT, 'notes.html'));
  await page.waitFor(`document.querySelector('[data-role="note-list"]') !== null`);
  const info = await noteList(page);
  assertEqual(info.items.length, 0, '初始笔记数');
  assert(info.empty, '应显示空状态提示');
  assertEqual(page.errors.length, 0, '页面脚本报错：' + page.errors.join('; '));
  await page.close();
});

suite.test('新增笔记：列表、数量、本地存储同步更新', async () => {
  const page = await browser.openFile(path.join(ROOT, 'notes.html'));
  await page.waitFor(`document.querySelector('[data-role="note-list"]') !== null`);
  await page.eval(`(function(){
    document.getElementById('note-module').value = 'section-1';
    document.getElementById('note-text').value = '第一课：隐私资料先脱敏再交给 AI。';
    document.querySelector('[data-role="note-add"]').click();
  })()`);
  await page.waitFor(`document.querySelectorAll('[data-role="note-list"] .note-item').length === 1`);
  const info = await noteList(page);
  assertEqual(info.items.length, 1, '笔记数');
  assertEqual(info.items[0].tag, '生活 AI 认知', '笔记关联章节标签');
  assert(info.items[0].text.includes('脱敏'), '笔记正文');
  assertEqual(info.count, '(1 条)', '笔记数量文案');
  const stored = await page.eval(`JSON.parse(localStorage.getItem('ai-learn-progress-v1')).notes`);
  assertEqual(stored.length, 1, 'localStorage 笔记数');
  assertEqual(stored[0].moduleId, 'section-1', 'localStorage 笔记关联章节');
  await page.close();
});

suite.test('空内容不保存并提示；删除笔记后回到空状态', async () => {
  const page = await browser.openFile(path.join(ROOT, 'notes.html'));
  await page.waitFor(`document.querySelector('[data-role="note-list"]') !== null`);
  await page.eval(`(function(){
    document.getElementById('note-text').value = '   ';
    document.querySelector('[data-role="note-add"]').click();
  })()`);
  await page.waitFor(`!document.getElementById('toast').hidden`);
  const toast = await page.eval(`document.getElementById('toast').textContent`);
  assert(toast.includes('先写下'), '空内容应提示');
  let info = await noteList(page);
  assertEqual(info.items.length, 1, '空内容不应新增笔记');

  await page.eval(`document.querySelector('[data-role="note-list"] .note-delete').click()`);
  await page.waitFor(`document.querySelectorAll('[data-role="note-list"] .note-item').length === 0`);
  info = await noteList(page);
  assertEqual(info.items.length, 0, '删除后应为 0');
  assert(info.empty, '删除后应显示空状态');
  const stored = await page.eval(`JSON.parse(localStorage.getItem('ai-learn-progress-v1')).notes.length`);
  assertEqual(stored, 0, 'localStorage 应同步删除');
  await page.close();
});

suite.test('导出备份：下载 JSON 文件，含笔记、客观判分与自评', async () => {
  const page = await browser.openFile(path.join(ROOT, 'data-backup.html'));
  await page.waitFor(`document.querySelector('[data-role="export"]') !== null`);
  await page.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: downloadDir });
  await page.eval(`(function(){
    AIStore.addNote('section-2', '提示词五要素：任务、对象背景、输入资料、输出格式、限制要求。');
    AIStore.visitModule('section-1');
    AIStore.setAnswer('m1-q1', 1);
    AIStore.markRevealed('m1-q1', true);
    AIStore.markObjective('m1-q1', true);
    AIStore.setAnswer('m1-q5', ['脱敏', '版权']);
    AIStore.markRevealed('m1-q5', true);
    AIStore.setSelfMark('m1-q5', 'wrong');
    AIBackup.render();
  })()`);
  await page.eval(`document.querySelector('[data-role="export"]').click()`);

  let backup = null;
  const deadline = Date.now() + 8000;
  while (Date.now() < deadline) {
    const files = fs.readdirSync(downloadDir).filter((f) => f.endsWith('.json'));
    if (files.length) {
      backup = JSON.parse(fs.readFileSync(path.join(downloadDir, files[0]), 'utf8'));
      break;
    }
    await sleep(250);
  }
  assert(backup, '未下载到备份文件');
  assertEqual(backup.schema, 'ai-learn-backup', '备份 schema');
  assertEqual(backup.version, 1, '备份版本');
  assertEqual(backup.app, 'AI 启航', '备份 app 标识');
  assertEqual(backup.data.notes.length, 1, '备份应含 1 条笔记');
  assertEqual(backup.data.notes[0].moduleId, 'section-2', '备份笔记关联章节');
  assert(backup.data.questions['m1-q1'] && backup.data.questions['m1-q1'].correct === true, '备份应含客观判分');
  assertEqual(backup.data.questions['m1-q5'].selfMark, 'wrong', '备份应含自评');
  const status = await page.eval(`document.querySelector('[data-role="backup-status"]').textContent`);
  assert(status.includes('已导出') && status.includes('笔记'), '导出状态文案：' + status);
  await page.close();
});

suite.test('恢复备份：覆盖当前记录，笔记、判分、模块状态完整回来', async () => {
  const page = await browser.openFile(path.join(ROOT, 'data-backup.html'));
  await page.waitFor(`document.querySelector('[data-role="export"]') !== null`);

  /* 先清空，制造差异 */
  await page.eval(`AIStore.reset()`);
  let state = await page.eval(`JSON.parse(localStorage.getItem('ai-learn-progress-v1'))`);
  assertEqual(Object.keys(state.questions).length, 0, '清空后题目记录应为 0');

  const files = fs.readdirSync(downloadDir).filter((f) => f.endsWith('.json'));
  await setFileInput(page, path.join(downloadDir, files[0]));
  await page.waitFor(`document.querySelector('[data-role="backup-status"]').textContent.includes('已从备份恢复')`);

  state = await page.eval(`JSON.parse(localStorage.getItem('ai-learn-progress-v1'))`);
  assertEqual(state.questions['m1-q1'].correct, true, '恢复后客观判分应保留');
  assertEqual(state.questions['m1-q5'].selfMark, 'wrong', '恢复后自评应保留');
  assertEqual(state.notes.length, 1, '恢复后笔记应保留');
  assertEqual(state.notes[0].text, '提示词五要素：任务、对象背景、输入资料、输出格式、限制要求。', '笔记正文一致');
  assert(state.moduleStatus['section-1'], '恢复后模块状态应保留');
  const status = await page.eval(`document.querySelector('[data-role="backup-status"]').textContent`);
  assert(status.includes('1 条笔记'), '恢复状态文案应含笔记数：' + status);

  /* 表格与环形图联动刷新 */
  const row = await page.eval(`document.querySelector('[data-module-row="section-1"] [data-role="row-status"] .badge').getAttribute('data-status')`);
  assertEqual(row, 'in_progress', '表格行状态应刷新');
  await page.close();
});

suite.test('非法备份文件：拒绝恢复且不动当前记录', async () => {
  const badFile = path.join(downloadDir, 'bad-backup.json');
  fs.writeFileSync(badFile, JSON.stringify({ schema: 'other', version: 1, data: {} }), 'utf8');
  const page = await browser.openFile(path.join(ROOT, 'data-backup.html'));
  await page.waitFor(`document.querySelector('[data-role="export"]') !== null`);
  const before = await page.eval(`localStorage.getItem('ai-learn-progress-v1')`);
  await setFileInput(page, badFile);
  await page.waitFor(`document.querySelector('[data-role="backup-status"]').textContent.includes('恢复失败')`);
  const after = await page.eval(`localStorage.getItem('ai-learn-progress-v1')`);
  assertEqual(after, before, '非法文件不应改动当前记录');
  assertEqual(page.errors.length, 0, '页面脚本报错：' + page.errors.join('; '));
  await page.close();
  await browser.close();
});

summarize([await suite.run()]);
