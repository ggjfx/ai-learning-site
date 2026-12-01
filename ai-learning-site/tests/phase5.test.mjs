/* 阶段五测试：备份页展示、导出、恢复、非法文件与取消恢复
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

const suite = new Suite('阶段五 · 本地备份与恢复');
const port = 9400 + Math.floor(Math.random() * 300);
const profileDir = tempProfile('phase5');
const downloadDir = tempProfile('phase5-dl');
fs.mkdirSync(downloadDir, { recursive: true });
const browser = new Browser({ profileDir, port });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const readStore = `JSON.parse(localStorage.getItem('ai-learn-progress-v1') || '{}')`;

async function seed(page) {
  await page.eval(`(function(){
    AIStore.visitModule('section-1');
    AIStore.markRevealed('m1-q1', true);
    AIStore.setAnswer('m1-q1', 1);
    AIStore.setSelfMark('m1-q1', 'correct');
    AIStore.markRevealed('m1-q2', true);
    AIStore.visitModule('section-2');
    AIStore.refreshStatus('section-2');
    if (AIBackup && AIBackup.render) AIBackup.render();
  })()`);
}

/* 把题目记录归一化为可比较的语义摘要（忽略 updatedAt 等辅助字段） */
function pickRecords(recs) {
  return Object.keys(recs || {})
    .sort()
    .map((k) => {
      const r = recs[k] || {};
      return [k, !!r.revealed, JSON.stringify(r.answer === undefined ? null : r.answer), r.selfMark || 'none'].join(':');
    })
    .join('|');
}

async function setFileInput(page, filePath) {
  const doc = await page.send('DOM.getDocument', { depth: -1 });
  const node = await page.send('DOM.querySelector', { nodeId: doc.root.nodeId, selector: '[data-role="restore-input"]' });
  if (!node.nodeId) throw new Error('找不到恢复文件输入框');
  await page.send('DOM.setFileInputFiles', { files: [filePath], nodeId: node.nodeId });
}

suite.test('备份页展示模块状态、进度、最近访问与全部题目记录', async () => {
  await browser.start();
  const page = await browser.openFile('data-backup.html');
  await seed(page);
  const info = await page.eval(`(function(){
    var rows = [].map.call(document.querySelectorAll('[data-module-row]'), function(r){
      return {
        id: r.getAttribute('data-module-row'),
        status: r.querySelector('[data-role="row-status"] .badge').getAttribute('data-status'),
        label: r.querySelector('[data-role="row-status"] .badge').textContent.trim(),
        progress: r.querySelector('[data-role="row-progress"]').textContent.trim(),
        visit: r.querySelector('[data-role="row-visit"]').textContent.trim()
      };
    });
    var chips = [].map.call(document.querySelectorAll('.qlog-chip'), function(c){
      return {
        qid: c.getAttribute('data-qlog'),
        revealed: c.getAttribute('data-revealed'),
        self: c.getAttribute('data-self'),
        text: c.textContent.trim()
      };
    });
    return {
      rows: rows,
      chips: chips,
      lastVisit: document.querySelector('[data-role="last-visit"]').textContent.trim(),
      toast: !!document.getElementById('toast'),
      errors: (window.__pageErrors || []).length
    };
  })()`);
  assertEqual(info.rows.length, 4, '模块行数量');
  assertEqual(info.rows[0].status, 'in_progress', '模块一状态（只答了 2 题）');
  assertEqual(info.rows[0].progress, '2 / 6', '模块一进度');
  assertEqual(info.rows[1].status, 'in_progress', '模块二状态（访问未作答）');
  assertEqual(info.rows[2].status, 'not_started', '模块三应未开始');
  assert(info.rows[0].visit !== '—', '最近访问时间未显示');
  const chip = info.chips.find((c) => c.qid === 'm1-q1');
  assertEqual(chip.revealed, 'true', '题目记录未标记已看答案');
  assertEqual(chip.self, 'correct', '自评未显示');
  assert(chip.text.includes('答对'), '记录文案未体现自评：' + chip.text);
  assertEqual(info.chips.find((c) => c.qid === 'm1-q3').text.includes('未作答'), true, '未作答题目标注错误');
  assertEqual(info.chips.length, 25, '题目记录条数');
  assert(info.lastVisit.includes('模块二'), '最近访问模块未显示：' + info.lastVisit);
  assertEqual(info.errors, 0, '页面存在 JS 报错');
  await page.close();
});

suite.test('备份数据构建与解析可往返，结构符合约定', async () => {
  const page = await browser.openFile('data-backup.html');
  const info = await page.eval(`(function(){
    var state = AIStore.exportState();
    var payload = AIBackup.buildBackup(state, new Date('2026-12-01T10:00:00Z'));
    var text = JSON.stringify(payload);
    var parsed = AIBackup.parseBackup(text);
    return {
      schema: payload.schema,
      version: payload.version,
      hasData: !!payload.data,
      exportedAt: payload.exportedAt,
      ok: parsed.ok,
      stats: parsed.stats,
      firstAnswer: parsed.ok ? parsed.data.questions['m1-q1'] : null
    };
  })()`);
  assertEqual(info.schema, 'ai-learn-backup', '备份 schema');
  assertEqual(info.version, 1, '备份版本');
  assert(info.hasData, '备份缺少 data');
  assertEqual(info.ok, true, '往返解析失败');
  assertEqual(info.stats.questions, 2, '解析出的题目记录数');
  assertEqual(info.firstAnswer.answer, 1, '解析后答案丢失');
  assertEqual(info.firstAnswer.selfMark, 'correct', '解析后自评丢失');
  await page.close();
});

suite.test('非法备份文件被拒绝，并给出明确原因', async () => {
  const page = await browser.openFile('data-backup.html');
  const info = await page.eval(`(function(){
    var cases = [
      ['not-json', AIBackup.parseBackup('这不是 JSON')],
      ['wrong-schema', AIBackup.parseBackup(JSON.stringify({schema:'other', version:1, data:{}}))],
      ['wrong-version', AIBackup.parseBackup(JSON.stringify({schema:'ai-learn-backup', version:9, data:{}}))],
      ['no-data', AIBackup.parseBackup(JSON.stringify({schema:'ai-learn-backup', version:1}))],
      ['empty', AIBackup.parseBackup('')]
    ];
    return cases.map(function(c){ return { name: c[0], ok: c[1].ok, error: c[1].error }; });
  })()`);
  info.forEach((c) => {
    assertEqual(c.ok, false, `${c.name} 应被拒绝`);
    assert(c.error && c.error.length > 4, `${c.name} 缺少错误原因`);
  });
  assert(info.find((c) => c.name === 'wrong-schema').error.includes('schema'), 'schema 错误提示不明确');
  assert(info.find((c) => c.name === 'wrong-version').error.includes('版本'), '版本错误提示不明确');
  await page.close();
});

suite.test('点击导出会生成 JSON 备份文件，内容与当前记录一致', async () => {
  const page = await browser.openFile('data-backup.html');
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
  const file = files.sort().pop();
  assert(/^ai-learn-backup-\d{8}-\d{4}\.json$/.test(file), `备份文件名不符合约定：${file}`);
  const payload = JSON.parse(fs.readFileSync(path.join(downloadDir, file), 'utf8'));
  assertEqual(payload.schema, 'ai-learn-backup', '导出文件 schema');
  assertEqual(payload.version, 1, '导出文件版本');
  assert(payload.data, '导出文件缺少记录数据');

  const stored = await page.eval(`(${readStore})`);
  assertEqual(
    JSON.stringify(payload.data.questions),
    JSON.stringify(stored.questions),
    '导出内容与本地记录不一致'
  );
  const statusText = await page.eval(`document.querySelector('[data-role="backup-status"]').textContent`);
  assert(statusText.includes(file), '导出后页面未提示文件名：' + statusText);
  assertEqual(page.errors.length, 0, '导出过程中页面报错');
  await page.close();
  return file;
});

suite.test('从备份文件恢复：覆盖当前记录并刷新页面展示', async () => {
  const page = await browser.openFile('data-backup.html');
  const exportedFile = fs
    .readdirSync(downloadDir)
    .filter((f) => f.toLowerCase().endsWith('.json'))
    .sort()
    .pop();
  const exportedPath = path.join(downloadDir, exportedFile);

  // 先破坏当前记录
  await page.eval(`(function(){ AIStore.reset(); AIStore.visitModule('section-4'); AIBackup.render(); })()`);
  const before = await page.eval(`(function(){ return { status: document.querySelector('[data-module-row="section-1"] [data-role="row-status"] .badge').textContent.trim() }; })()`);
  assertEqual(before.status, '未开始', '重置后模块一应为未开始');

  await setFileInput(page, exportedPath);
  await page.waitFor(`document.querySelector('[data-role="backup-status"]').textContent.indexOf('已从备份恢复') >= 0`, 10000, '恢复完成提示');

  const after = await page.eval(`(function(){
    return {
      stored: ${readStore},
      rows: [].map.call(document.querySelectorAll('[data-module-row]'), function(r){
        return r.getAttribute('data-module-row') + ':' + r.querySelector('[data-role="row-status"] .badge').getAttribute('data-status');
      }),
      chip: document.querySelector('[data-qlog="m1-q1"]').getAttribute('data-self'),
      status: document.querySelector('[data-role="backup-status"]').textContent.trim()
    };
  })()`);
  const exported = JSON.parse(fs.readFileSync(exportedPath, 'utf8'));
  assertEqual(pickRecords(after.stored.questions), pickRecords(exported.data.questions), '恢复后的题目记录与备份不一致');
  assertEqual(after.rows.join('|'), 'section-1:in_progress|section-2:in_progress|section-3:not_started|section-4:not_started', '恢复后模块状态不正确');
  assertEqual(after.chip, 'correct', '恢复后自评标记未回显');
  assert(after.status.includes('已从备份恢复'), '恢复提示缺失');
  await page.close();
});

suite.test('取消恢复时，当前记录保持不变', async () => {
  const page = await browser.openFile('data-backup.html');
  const exportedFile = fs
    .readdirSync(downloadDir)
    .filter((f) => f.toLowerCase().endsWith('.json'))
    .sort()
    .pop();
  await page.eval(`(function(){ AIStore.reset(); AIStore.visitModule('section-4'); AIBackup.render(); })()`);
  page.autoAcceptDialogs = false;
  await setFileInput(page, path.join(downloadDir, exportedFile));
  await page.waitFor(`document.querySelector('[data-role="backup-status"]').textContent.indexOf('已取消') >= 0`, 8000, '取消提示');
  const info = await page.eval(`(function(){
    return {
      stored: ${readStore},
      status: document.querySelector('[data-role="backup-status"]').textContent.trim()
    };
  })()`);
  assert(info.status.includes('已取消'), '未提示已取消');
  assertEqual(Object.keys(info.stored.questions || {}).length, 0, '取消后不应写入题目记录');
  assert(!info.stored.moduleStatus['section-1'], '取消后不应恢复模块一状态');
  assert(info.stored.moduleStatus['section-4'], '取消后原有记录应保留');
  await page.close();
});

suite.test('含未知模块/题目的备份会被清洗，合法记录保留', async () => {
  const page = await browser.openFile('data-backup.html');
  const info = await page.eval(`(function(){
    var bad = {
      schema: 'ai-learn-backup',
      version: 1,
      exportedAt: '2026-12-01T00:00:00Z',
      data: {
        version: 1,
        moduleStatus: { 'section-1': { status: 'completed' }, 'section-9': { status: 'completed' } },
        questions: { 'm1-q1': { revealed: true, selfMark: 'wrong' }, 'fake-q1': { revealed: true } },
        lastVisit: { moduleId: 'section-9', time: '2026-12-01T00:00:00Z' }
      }
    };
    var res = AIBackup.restoreFromText(JSON.stringify(bad), { skipConfirm: true });
    return {
      ok: res.ok,
      stats: res.stats,
      stored: ${readStore}
    };
  })()`);
  assertEqual(info.ok, true, '合法 schema 的备份应可恢复');
  assert(info.stats.dropped >= 2, '未知模块/题目未被清洗');
  assert(info.stored.moduleStatus['section-1'], '合法模块状态被误删');
  assert(!info.stored.moduleStatus['section-9'], '未知模块被写入');
  assert(info.stored.questions['m1-q1'], '合法题目记录被误删');
  assert(!info.stored.questions['fake-q1'], '未知题目被写入');
  assertEqual(info.stored.lastVisit, null, '非法最近访问未被清理');
  await page.close();
});

suite.test('恢复后刷新页面，记录仍然保留', async () => {
  const page = await browser.openFile('data-backup.html');
  await page.reload();
  const info = await page.eval(`(function(){
    return {
      chip: document.querySelector('[data-qlog="m1-q1"]').getAttribute('data-revealed'),
      row1: document.querySelector('[data-module-row="section-1"] [data-role="row-progress"]').textContent.trim()
    };
  })()`);
  assertEqual(info.chip, 'true', '刷新后题目记录回显失败');
  assertEqual(info.row1, '1 / 6', '刷新后模块进度不正确');
  await page.close();
});

const result = await suite.run();
await browser.close();
summarize([result]);
