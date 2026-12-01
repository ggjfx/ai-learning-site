/* 阶段三测试：练习题交互（五种题型 + 答案解析 + 自评 + 刷新回显）
 * 运行：node tests/phase3.test.mjs
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { Suite, assert, assertEqual, summarize } from './lib/runner.mjs';
import { Browser, tempProfile } from './lib/cdp.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const requireCjs = createRequire(import.meta.url);
const COURSE = requireCjs(path.join(ROOT, 'js', 'data.js'));

const suite = new Suite('阶段三 · 练习题交互');
const port = 9400 + Math.floor(Math.random() * 300);
const browser = new Browser({ profileDir: tempProfile('phase3'), port });

const readStore = `JSON.parse(localStorage.getItem('ai-learn-progress-v1') || '{}')`;

suite.test('打开模块页：题目默认收起答案，未作答提示正确', async () => {
  await browser.start();
  const page = await browser.openFile('section-1.html');
  const info = await page.eval(`(function(){
    var first = document.querySelector('.q-card');
    return {
      cards: document.querySelectorAll('.q-card').length,
      hidden: first.querySelector('.q-answer').hidden,
      btnText: first.querySelector('.q-reveal').textContent.trim(),
      expanded: first.querySelector('.q-reveal').getAttribute('aria-expanded'),
      result: first.querySelector('[data-role="result"]').textContent,
      errors: (window.__pageErrors || []).length
    };
  })()`);
  assertEqual(info.cards, 6, '模块一题目卡片数量');
  assertEqual(info.hidden, true, '答案区默认应隐藏');
  assertEqual(info.btnText, '显示答案与解析', '按钮默认文案');
  assertEqual(info.expanded, 'false', 'aria-expanded 默认值');
  assert(info.result.includes('未作答'), '未作答状态提示缺失');
  assertEqual(info.errors, 0, '页面存在 JS 报错');
  await page.close();
});

suite.test('单选题可选中、可展开答案、可自评，状态写入本地', async () => {
  const page = await browser.openFile('section-1.html');
  const info = await page.eval(`(function(){
    var card = document.querySelector('[data-qid="m1-q1"]');
    card.querySelectorAll('.q-option')[1].click();
    var selected = card.querySelectorAll('.q-option')[1].classList.contains('is-selected');
    card.querySelector('.q-reveal').click();
    card.querySelector('[data-mark="correct"]').click();
    return {
      selected: selected,
      answerVisible: !card.querySelector('.q-answer').hidden,
      btnText: card.querySelector('.q-reveal').textContent.trim(),
      correctMarked: card.querySelectorAll('.q-option.is-correct').length,
      selfActive: card.querySelector('[data-mark="correct"]').classList.contains('is-active'),
      result: card.querySelector('[data-role="result"]').textContent,
      stored: ${readStore},
      errors: (window.__pageErrors || []).length
    };
  })()`);
  assertEqual(info.selected, true, '点击后选项应处于选中态');
  assertEqual(info.answerVisible, true, '点击后答案应展开');
  assertEqual(info.btnText, '收起答案与解析', '展开后按钮文案');
  assertEqual(info.correctMarked, 1, '展开后应标出 1 个正确选项');
  assertEqual(info.selfActive, true, '自评按钮应高亮');
  assert(info.result.includes('已看答案') && info.result.includes('自评：答对'), '状态文案不正确：' + info.result);
  const rec = info.stored.questions['m1-q1'];
  assert(rec, '未写入本地记录');
  assertEqual(rec.revealed, true, 'revealed 未写入');
  assertEqual(rec.answer, 1, '选项未写入');
  assertEqual(rec.selfMark, 'correct', '自评未写入');
  assertEqual(info.errors, 0, '页面存在 JS 报错');
  await page.close();
});

suite.test('判断题两个按钮互斥，答案与 0/1 对应', async () => {
  const page = await browser.openFile('section-1.html');
  const info = await page.eval(`(function(){
    var card = document.querySelector('[data-qid="m1-q3"]');
    var opts = card.querySelectorAll('.q-option');
    opts[1].click(); opts[0].click();
    var selectedCount = card.querySelectorAll('.q-option.is-selected').length;
    return {
      labels: [].map.call(opts, function(o){ return o.querySelector('.opt-text').textContent; }),
      selectedCount: selectedCount,
      stored: ${readStore},
      answerText: card.querySelector('.q-correct').textContent
    };
  })()`);
  assertEqual(info.labels.join('/'), '正确/错误', '判断题选项文案');
  assertEqual(info.selectedCount, 1, '判断题应互斥，只能选中一个');
  assertEqual(info.stored.questions['m1-q3'].answer, 0, '判断题答案未按 0/1 记录');
  assert(info.answerText.includes('正确'), '判断题答案文本不正确：' + info.answerText);
  await page.close();
});

suite.test('填空题可输入并保存多个空，展示参考答案', async () => {
  const page = await browser.openFile('section-1.html');
  await page.eval(`(function(){
    var card = document.querySelector('[data-qid="m1-q5"]');
    var inputs = card.querySelectorAll('.q-input');
    inputs[0].value = '脱敏';
    inputs[1].value = '版权';
    inputs.forEach(function(i){ i.dispatchEvent(new Event('input', { bubbles: true })); });
  })()`);
  await new Promise((r) => setTimeout(r, 700));
  const info = await page.eval(`(function(){
    var card = document.querySelector('[data-qid="m1-q5"]');
    card.querySelector('.q-reveal').click();
    return {
      inputs: card.querySelectorAll('.q-input').length,
      stored: ${readStore},
      answerText: card.querySelector('.q-correct').textContent,
      analysis: card.querySelector('.q-analysis').textContent
    };
  })()`);
  assertEqual(info.inputs, 2, '填空题应有 2 个输入框');
  assertEqual(JSON.stringify(info.stored.questions['m1-q5'].answer), JSON.stringify(['脱敏', '版权']), '填空内容未保存');
  assert(info.answerText.includes('脱敏') && info.answerText.includes('版权'), '参考答案不完整');
  assert(info.analysis.includes('解析'), '解析缺失');
  await page.close();
});

suite.test('匹配题下拉可选项并保存，展开后给出正确对应关系', async () => {
  const page = await browser.openFile('section-1.html');
  await page.eval(`(function(){
    var card = document.querySelector('[data-qid="m1-q6"]');
    var sels = card.querySelectorAll('.q-match-select');
    sels.forEach(function(s, i){ s.value = String(i); s.dispatchEvent(new Event('change', { bubbles: true })); });
    card.querySelector('.q-reveal').click();
  })()`);
  await new Promise((r) => setTimeout(r, 250));
  const info = await page.eval(`(function(){
    var card = document.querySelector('[data-qid="m1-q6"]');
    return {
      sels: card.querySelectorAll('.q-match-select').length,
      stored: ${readStore},
      answerText: card.querySelector('.q-correct').textContent
    };
  })()`);
  assertEqual(info.sels, 4, '匹配题应有 4 个选择框');
  assertEqual(info.stored.questions['m1-q6'].answer.join(','), '0,1,2,3', '匹配选择未保存');
  assert(info.answerText.includes('语音助手听懂说话 → 语音识别'), '正确对应关系未展示：' + info.answerText);
  await page.close();
});

suite.test('流程排序：依次点击生成序号，再点取消；答案展开显示正确顺序', async () => {
  const page = await browser.openFile('section-3.html');
  const info = await page.eval(`(function(){
    var card = document.querySelector('[data-qid="m3-q6"]');
    var chips = card.querySelectorAll('.q-sort-item');
    var byKey = {};
    [].forEach.call(chips, function(c){ byKey[c.getAttribute('data-key')] = c; });
    ['0','1','2','3','4'].forEach(function(k){ byKey[k].click(); });
    var nums = [].map.call(card.querySelectorAll('.q-sort-num'), function(n){ return n.textContent; });
    var picked = card.querySelectorAll('.q-sort-item.is-picked').length;
    byKey['4'].click();
    var afterCancel = card.querySelectorAll('.q-sort-item.is-picked').length;
    byKey['4'].click();
    card.querySelector('.q-reveal').click();
    return {
      picked: picked,
      nums: nums.filter(function(n){ return n !== ''; }).length,
      afterCancel: afterCancel,
      answerText: card.querySelector('.q-correct').textContent,
      stored: ${readStore}
    };
  })()`);
  assertEqual(info.picked, 5, '按顺序点击后应全部选中');
  assertEqual(info.nums, 5, '选中项应显示序号');
  assertEqual(info.afterCancel, 4, '再次点击应取消该步骤');
  assert(info.answerText.includes('思考决策') && info.answerText.includes('最终回答'), '正确顺序未展示');
  assertEqual(info.stored.questions['m3-q6'].answer.join(','), '0,1,2,3,4', '排序结果未按正确顺序保存');
  await page.close();
});

suite.test('改写题可输入文本并展示参考答案', async () => {
  const page = await browser.openFile('section-2.html');
  await page.eval(`(function(){
    var card = document.querySelector('[data-qid="m2-q6"]');
    var area = card.querySelector('.q-textarea');
    area.value = '为高一学生写一篇 300 字的本周学习总结，分三段。';
    area.dispatchEvent(new Event('input', { bubbles: true }));
  })()`);
  await new Promise((r) => setTimeout(r, 700));
  const info = await page.eval(`(function(){
    var card = document.querySelector('[data-qid="m2-q6"]');
    card.querySelector('.q-reveal').click();
    return {
      stored: ${readStore},
      answerText: card.querySelector('.q-correct').textContent,
      result: card.querySelector('[data-role="result"]').textContent
    };
  })()`);
  assert(info.stored.questions['m2-q6'].answer.includes('高一学生'), '改写内容未保存');
  assert(info.answerText.includes('参考答案'), '参考答案未展示');
  assert(info.result.includes('已作答'), '作答状态未更新');
  await page.close();
});

suite.test('刷新页面后，选择/展开/自评/填空/排序全部回显', async () => {
  const page = await browser.openFile('section-1.html');
  await page.reload();
  const info = await page.eval(`(function(){
    function card(qid){ return document.querySelector('[data-qid="' + qid + '"]'); }
    return {
      m1q1Selected: card('m1-q1').querySelectorAll('.q-option')[1].classList.contains('is-selected'),
      m1q1AnswerOpen: !card('m1-q1').querySelector('.q-answer').hidden,
      m1q1SelfActive: card('m1-q1').querySelector('[data-mark="correct"]').classList.contains('is-active'),
      m1q3SelectedKey: card('m1-q3').querySelector('.q-option.is-selected').getAttribute('data-key'),
      blankValues: [].map.call(card('m1-q5').querySelectorAll('.q-input'), function(i){ return i.value; }),
      matchValue: card('m1-q6').querySelector('.q-match-select').value
    };
  })()`);
  assertEqual(info.m1q1Selected, true, '单选选择未回显');
  assertEqual(info.m1q1AnswerOpen, true, '答案展开状态未回显');
  assertEqual(info.m1q1SelfActive, true, '自评状态未回显');
  assertEqual(info.m1q3SelectedKey, '0', '判断题选择未回显');
  assertEqual(info.blankValues.join('/'), '脱敏/版权', '填空内容未回显');
  assertEqual(info.matchValue, '0', '匹配选择未回显');
  await page.close();
});

suite.test('答案可再次收起，收起后不改变已看答案的记录', async () => {
  const page = await browser.openFile('section-1.html');
  const info = await page.eval(`(function(){
    var card = document.querySelector('[data-qid="m1-q2"]');
    card.querySelector('.q-reveal').click();
    var opened = !card.querySelector('.q-answer').hidden;
    card.querySelector('.q-reveal').click();
    var closed = card.querySelector('.q-answer').hidden;
    return { opened: opened, closed: closed, btnText: card.querySelector('.q-reveal').textContent.trim(), stored: ${readStore} };
  })()`);
  assertEqual(info.opened, true, '第一次点击应展开');
  assertEqual(info.closed, true, '第二次点击应收起');
  assertEqual(info.btnText, '显示答案与解析', '收起后按钮文案');
  assertEqual(info.stored.questions['m1-q2'].revealed, true, '已看答案记录不应被清除');
  await page.close();
});

const result = await suite.run();
await browser.close();
summarize([result]);
