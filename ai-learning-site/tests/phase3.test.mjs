/* 阶段三测试：章节练习做题流程（单题流 / 提交判分 / 统计 / 刷新回显）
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

const suite = new Suite('阶段三 · 章节练习做题流程');
const profileDir = tempProfile('phase3');
const browser = new Browser({ profileDir, port: 9800 + Math.floor(Math.random() * 300) });

const MOD = COURSE.modules[0]; // section-1：6 题（单选×2 / 判断×2 / 填空 / 匹配）
const Q1 = MOD.exercises[0]; // m1-q1 single，answer=1
const Q2 = MOD.exercises[1]; // m1-q2 single，answer=2
const Q5 = MOD.exercises[4]; // m1-q5 blank
const Q6 = MOD.exercises[5]; // m1-q6 match

let page = null;

async function stats() {
  return page.eval(`(function(){
    return {
      done: document.querySelector('[data-role="pr-done"]').textContent.trim(),
      correct: document.querySelector('[data-role="pr-correct"]').textContent.trim(),
      wrong: document.querySelector('[data-role="pr-wrong"]').textContent.trim(),
      pos: document.querySelector('[data-role="pos"]').textContent.trim(),
      visibleQid: (document.querySelector('.q-card:not([hidden])') || {}).getAttribute
        ? document.querySelector('.q-card:not([hidden])').getAttribute('data-qid') : ''
    };
  })()`);
}

async function clickSubmit(qid) {
  await page.eval(`document.querySelector('.q-card[data-qid="${qid}"] [data-role="submit"]').click()`);
}

suite.test('打开练习页：第一题可见、其余隐藏、进度与统计为初始值', async () => {
  await browser.start();
  page = await browser.openFile(path.join(ROOT, 'practice-section-1.html'));
  await page.waitFor(`document.querySelectorAll('.q-card').length === 6`);
  const st = await stats();
  assertEqual(st.pos, '第 1 / 6 题', '题号');
  assertEqual(st.visibleQid, Q1.id, '第一题应可见');
  assertEqual(st.done, '0 / 6', '答题进度');
  assertEqual(st.correct, '0', '正确数');
  assertEqual(st.wrong, '0', '错误数');
  const prevDisabled = await page.eval(`document.querySelector('[data-role="prev"]').disabled`);
  assert(prevDisabled, '第一题时「上一题」应禁用');
});

suite.test('单选题：提交正确答案 → 回答正确、统计 +1、提交按钮禁用', async () => {
  await page.eval(`document.querySelector('.q-card[data-qid="${Q1.id}"] .q-option[data-key="${Q1.answer}"]').click()`);
  await clickSubmit(Q1.id);
  await page.waitFor(`document.querySelector('.q-card[data-qid="${Q1.id}"] [data-role="result"]').textContent.includes('回答正确')`);
  const st = await stats();
  assertEqual(st.correct, '1', '正确数应为 1');
  assertEqual(st.done, '1 / 6', '答题进度应为 1/6');
  const detail = await page.eval(`(function(){
    var card = document.querySelector('.q-card[data-qid="${Q1.id}"]');
    return {
      submitDisabled: card.querySelector('[data-role="submit"]').disabled,
      answerVisible: !card.querySelector('[data-role="answer"]').hidden,
      optionCorrect: card.querySelector('.q-option[data-key="${Q1.answer}"]').classList.contains('is-correct')
    };
  })()`);
  assert(detail.submitDisabled, '提交后提交按钮应禁用');
  assert(detail.answerVisible, '答案与解析应展开');
  assert(detail.optionCorrect, '正确选项应高亮');
});

suite.test('下一题 / 上一题导航与题号更新', async () => {
  await page.eval(`document.querySelector('[data-role="next"]').click()`);
  let st = await stats();
  assertEqual(st.visibleQid, Q2.id, '下一题应为第二题');
  assertEqual(st.pos, '第 2 / 6 题', '题号应更新');
  await page.eval(`document.querySelector('[data-role="prev"]').click()`);
  st = await stats();
  assertEqual(st.visibleQid, Q1.id, '上一题应回到第一题');
});

suite.test('未作答直接提交：提示请先作答，统计不变', async () => {
  await page.eval(`document.querySelector('[data-role="next"]').click()`);
  await clickSubmit(Q2.id);
  await page.waitFor(`!document.getElementById('toast').hidden`);
  const toast = await page.eval(`document.getElementById('toast').textContent`);
  assert(toast.includes('请先作答'), '提示文案不对：' + toast);
  const st = await stats();
  assertEqual(st.done, '1 / 6', '进度不应变化');
  assertEqual(st.correct, '1', '正确数不应变化');
});

suite.test('单选题：提交错误答案 → 回答错误、错误统计 +1、选项标错', async () => {
  const wrongKey = Q2.answer === 0 ? 1 : 0;
  await page.eval(`document.querySelector('.q-card[data-qid="${Q2.id}"] .q-option[data-key="${wrongKey}"]').click()`);
  await clickSubmit(Q2.id);
  await page.waitFor(`document.querySelector('.q-card[data-qid="${Q2.id}"] [data-role="result"]').textContent.includes('回答错误')`);
  const st = await stats();
  assertEqual(st.wrong, '1', '错误数应为 1');
  assertEqual(st.done, '2 / 6', '进度应为 2/6');
  const detail = await page.eval(`(function(){
    var card = document.querySelector('.q-card[data-qid="${Q2.id}"]');
    return {
      pickedWrong: card.querySelector('.q-option[data-key="${wrongKey}"]').classList.contains('is-wrong'),
      right: card.querySelector('.q-option[data-key="${Q2.answer}"]').classList.contains('is-correct'),
      answerBoxClass: card.querySelector('[data-role="answer"]').className
    };
  })()`);
  assert(detail.pickedWrong, '选错的选项应标红');
  assert(detail.right, '正确选项应标出');
  assert(detail.answerBoxClass.includes('is-wrong'), '答案解析框应带错误状态');
});

suite.test('刷新回显：从第一道未作答题继续，已答状态与统计保留', async () => {
  await page.reload();
  await page.waitFor(`document.querySelectorAll('.q-card').length === 6`);
  await page.waitFor(`document.querySelector('[data-role="pr-done"]').textContent.includes('2 / 6')`);
  const st = await stats();
  assertEqual(st.visibleQid, MOD.exercises[2].id, '刷新后应从第一道未作答题（第三题）继续，实际显示 ' + st.visibleQid);
  assertEqual(st.pos, '第 3 / 6 题', '题号应为 3/6');
  assertEqual(st.correct, '1', '正确数保留');
  assertEqual(st.wrong, '1', '错误数保留');
  const detail = await page.eval(`(function(){
    var card = document.querySelector('.q-card[data-qid="${Q2.id}"]');
    return {
      submitDisabled: card.querySelector('[data-role="submit"]').disabled,
      answerVisible: !card.querySelector('[data-role="answer"]').hidden,
      result: card.querySelector('[data-role="result"]').textContent.trim()
    };
  })()`);
  assert(detail.submitDisabled && detail.answerVisible, '已答题应锁定并展开答案');
  assert(detail.result.includes('回答错误'), '结果应为回答错误');
});

suite.test('填空题（主观题）：提交后展示参考答案，自评「我答对了」计入正确', async () => {
  // 导航到第 5 题（填空）
  await page.eval(`(function(){
    document.querySelector('[data-role="next"]').click();
    document.querySelector('[data-role="next"]').click();
  })()`);
  let st = await stats();
  assertEqual(st.visibleQid, Q5.id, '应位于填空题');
  await page.eval(`(function(){
    var card = document.querySelector('.q-card[data-qid="${Q5.id}"]');
    var inputs = card.querySelectorAll('.q-input');
    inputs[0].value = '脱敏';
    inputs[1].value = '版权';
  })()`);
  await clickSubmit(Q5.id);
  await page.waitFor(`!document.querySelector('.q-card[data-qid="${Q5.id}"] [data-role="selfmark"]').hidden`);
  const after = await page.eval(`(function(){
    var card = document.querySelector('.q-card[data-qid="${Q5.id}"]');
    return {
      answerVisible: !card.querySelector('[data-role="answer"]').hidden,
      result: card.querySelector('[data-role="result"]').textContent.trim(),
      inputsDisabled: card.querySelector('.q-input').disabled
    };
  })()`);
  assert(after.answerVisible && after.inputsDisabled, '填空提交后应展开答案并锁定输入');
  assert(after.result.includes('自评'), '主观题结果提示应要求自评');
  await page.eval(`document.querySelector('.q-card[data-qid="${Q5.id}"] [data-mark="correct"]').click()`);
  await page.waitFor(`document.querySelector('.q-card[data-qid="${Q5.id}"] [data-role="result"]').textContent.includes('自评：答对')`);
  st = await stats();
  assertEqual(st.correct, '2', '自评答对应计入正确数');
  assertEqual(st.done, '3 / 6', '进度应为 3/6');
});

suite.test('匹配题：全对提交 → 回答正确，本地记录含客观判分', async () => {
  await page.eval(`document.querySelector('[data-role="next"]').click()`);
  let st = await stats();
  assertEqual(st.visibleQid, Q6.id, '应位于匹配题');
  await page.eval(`(function(){
    var card = document.querySelector('.q-card[data-qid="${Q6.id}"]');
    var selects = card.querySelectorAll('.q-match-select');
    for (var i = 0; i < selects.length; i += 1) selects[i].value = String(i);
  })()`);
  await clickSubmit(Q6.id);
  await page.waitFor(`document.querySelector('.q-card[data-qid="${Q6.id}"] [data-role="result"]').textContent.includes('回答正确')`);
  st = await stats();
  assertEqual(st.correct, '3', '匹配答对应计入正确数');
  assertEqual(st.done, '4 / 6', '进度应为 4/6');
  const rec = await page.eval(`(function(){
    var state = JSON.parse(localStorage.getItem('ai-learn-progress-v1'));
    return {
      q1: state.questions['${Q1.id}'],
      q2: state.questions['${Q2.id}'],
      q5: state.questions['${Q5.id}'],
      q6: state.questions['${Q6.id}']
    };
  })()`);
  assert(rec.q1 && rec.q1.correct === true && rec.q1.revealed === true, 'q1 应记录客观判分');
  assert(rec.q2 && rec.q2.correct === false, 'q2 应记录判错');
  assert(rec.q5 && rec.q5.selfMark === 'correct' && rec.q5.correct === undefined, '主观题只记自评');
  assert(rec.q6 && rec.q6.correct === true, '匹配题应记录判分');
});

suite.test('无脚本报错，最后一题按钮禁用', async () => {
  assertEqual(page.errors.length, 0, '页面脚本报错：' + page.errors.join('; '));
  const lastDisabled = await page.eval(`(function(){
    for (var i = 0; i < 10; i += 1) document.querySelector('[data-role="next"]').click();
    return document.querySelector('[data-role="next"]').disabled;
  })()`);
  assert(lastDisabled, '最后一题时「下一题」应禁用');
  await page.close();
  await browser.close();
});

summarize([await suite.run()]);
