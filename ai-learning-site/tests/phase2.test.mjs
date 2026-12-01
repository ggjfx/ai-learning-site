/* 阶段二测试：课程内容数据（结构 / 题量 / 答案 / 解析 / 概念覆盖）
 * 运行：node tests/phase2.test.mjs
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

const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const suite = new Suite('阶段二 · 课程内容');

const allQuestions = COURSE.modules.flatMap((m) => m.exercises.map((q) => Object.assign({ moduleId: m.id }, q)));

/* ---------- 模块结构 ---------- */

suite.test('四个模块齐全，编号与导航标题符合 PRD', () => {
  assertEqual(COURSE.modules.length, 4, '模块数量');
  const expected = [
    ['section-1', '模块一', '生活 AI 认知'],
    ['section-2', '模块二', '提示词写作'],
    ['section-3', '模块三', '核心流程理解'],
    ['section-4', '模块四', '技术栈与项目方向']
  ];
  COURSE.modules.forEach((m, i) => {
    assertEqual([m.id, m.no, m.navTitle].join('|'), expected[i].join('|'), `第 ${i + 1} 个模块编号/标题`);
  });
});

suite.test('每个模块都有学习目标、讲解、案例、小结', () => {
  for (const m of COURSE.modules) {
    assert(m.goals.length >= 3, `${m.no} 学习目标少于 3 条`);
    assert(m.sections.length >= 4, `${m.no} 讲解小节少于 4 个`);
    assert(m.cases.length >= 2, `${m.no} 案例少于 2 个`);
    assert(m.summary.length >= 20, `${m.no} 小结过短`);
    m.sections.forEach((s) => {
      assert(s.heading && s.heading.length >= 3, `${m.no} 存在空标题小节`);
      assert(s.paragraphs.length >= 1, `${m.no} 小节「${s.heading}」没有正文`);
      s.paragraphs.forEach((p) => assert(p.length >= 20, `${m.no} 小节「${s.heading}」段落过短：${p}`));
    });
  }
});

suite.test('题量分布为 6 / 6 / 7 / 6，合计 25 题', () => {
  const counts = COURSE.modules.map((m) => m.exercises.length);
  assertEqual(counts.join(','), '6,6,7,6', '各模块题量');
  assertEqual(allQuestions.length, 25, '题目总数');
});

/* ---------- 题目字段 ---------- */

suite.test('题目 ID 唯一，题型合法，解析非空', () => {
  const ids = new Set();
  for (const q of allQuestions) {
    assert(q.id, '存在缺少 id 的题目');
    assert(!ids.has(q.id), `题目 id 重复：${q.id}`);
    ids.add(q.id);
    assert(['single', 'judge', 'blank', 'match', 'sort', 'rewrite'].includes(q.type), `${q.id} 题型非法：${q.type}`);
    assert(COURSE.typeLabels[q.type], `${q.id} 题型缺少中文标签`);
    assert(q.stem && q.stem.length >= 6, `${q.id} 题干过短`);
    assert(q.analysis && q.analysis.length >= 10, `${q.id} 解析缺失或过短`);
  }
});

suite.test('单选题：至少 3 个选项，答案下标合法', () => {
  for (const q of allQuestions.filter((x) => x.type === 'single')) {
    assert(q.options.length >= 3, `${q.id} 选项少于 3 个`);
    assert(Number.isInteger(q.answer) && q.answer >= 0 && q.answer < q.options.length, `${q.id} 答案下标越界`);
    q.options.forEach((o) => assert(o.trim().length > 0, `${q.id} 存在空选项`));
  }
});

suite.test('判断题：答案为 0 或 1', () => {
  for (const q of allQuestions.filter((x) => x.type === 'judge')) {
    assert(q.answer === 0 || q.answer === 1, `${q.id} 判断题答案必须是 0/1`);
  }
});

suite.test('填空题：占位符数量与答案槽位一致，参考答案存在', () => {
  for (const q of allQuestions.filter((x) => x.type === 'blank')) {
    const marks = (q.stem.match(/\{\{\d+\}\}/g) || []).length;
    assert(marks >= 1, `${q.id} 题干缺少 {{n}} 占位符`);
    assertEqual(q.blanks.length, marks, `${q.id} 占位符与答案槽位数量不一致`);
    q.blanks.forEach((b, i) => assert(b.length >= 1 && b[0].length > 0, `${q.id} 第 ${i + 1} 空没有可接受答案`));
    assert(q.answerText && q.answerText.length > 0, `${q.id} 缺少参考答案文本`);
  }
});

suite.test('匹配题：左右列等长，pairs 覆盖全部左项且下标合法', () => {
  for (const q of allQuestions.filter((x) => x.type === 'match')) {
    assertEqual(q.left.length, q.right.length, `${q.id} 左右列长度不一致`);
    assert(q.left.length >= 3, `${q.id} 匹配项少于 3 组`);
    assertEqual(q.pairs.length, q.left.length, `${q.id} pairs 未覆盖全部左项`);
    q.pairs.forEach(([l, r]) => {
      assert(l >= 0 && l < q.left.length, `${q.id} 左侧下标越界`);
      assert(r >= 0 && r < q.right.length, `${q.id} 右侧下标越界`);
    });
    const lefts = new Set(q.pairs.map((p) => p[0]));
    assertEqual(lefts.size, q.left.length, `${q.id} 左项有重复映射`);
  }
});

suite.test('排序题：步骤 4~6 个，答案为完整排列', () => {
  for (const q of allQuestions.filter((x) => x.type === 'sort')) {
    assert(q.steps.length >= 4 && q.steps.length <= 6, `${q.id} 步骤数量应在 4~6 之间`);
    assertEqual(q.answer.length, q.steps.length, `${q.id} 答案长度与步骤数不一致`);
    assertEqual(new Set(q.answer).size, q.steps.length, `${q.id} 答案存在重复或缺失下标`);
    q.answer.forEach((idx) => assert(idx >= 0 && idx < q.steps.length, `${q.id} 答案下标越界`));
  }
});

suite.test('改写题：提供参考答案', () => {
  for (const q of allQuestions.filter((x) => x.type === 'rewrite')) {
    assert(q.reference && q.reference.length >= 10, `${q.id} 缺少参考答案`);
  }
});

suite.test('全站覆盖五种题型（单选/判断/填空/匹配/流程排序）', () => {
  const types = new Set(allQuestions.map((q) => q.type));
  for (const t of ['single', 'judge', 'blank', 'match', 'sort']) {
    assert(types.has(t), `全站缺少题型：${t}`);
  }
});

/* ---------- 与提纲口径一致性（关键答案抽查） ---------- */

suite.test('关键题目答案与提纲一致', () => {
  const byId = Object.fromEntries(allQuestions.map((q) => [q.id, q]));
  assertEqual(byId['m1-q1'].answer, 1, 'm1-q1 答案应为 B');
  assertEqual(byId['m1-q2'].answer, 2, 'm1-q2 答案应为 C');
  assertEqual(byId['m1-q3'].answer, 0, 'm1-q3 应为「正确」');
  assertEqual(byId['m1-q4'].answer, 1, 'm1-q4 应为「错误」');
  assertEqual(byId['m2-q1'].answer, 1, 'm2-q1 答案应为 B');
  assertEqual(byId['m2-q2'].answer, 1, 'm2-q2 答案应为 B');
  assertEqual(byId['m3-q1'].answer, 1, 'm3-q1 答案应为 B');
  assertEqual(byId['m3-q2'].answer, 1, 'm3-q2 答案应为 B');
  assertEqual(byId['m3-q4'].answer, 1, 'm3-q4 应为「错误」');
  assertEqual(byId['m4-q1'].answer, 0, 'm4-q1 答案应为 A');
  assertEqual(byId['m4-q4'].answer, 1, 'm4-q4 应为「错误」');
  assertEqual(byId['m3-q6'].answer.join(','), '0,1,2,3,4', 'm3-q6 排序答案');
});

/* ---------- 概念口径 ---------- */

suite.test('模块一包含 AI 认知与三条使用规范', () => {
  const text = read('section-1.html');
  for (const kw of ['AI', '普通软件', '能力边界', '隐私', '版权', '人工核查']) {
    assert(text.includes(kw), `模块一缺少关键词：${kw}`);
  }
});

suite.test('模块二讲清提示词五要素与诊断清单', () => {
  const text = read('section-2.html');
  for (const kw of ['任务', '对象背景', '输入资料', '输出格式', '限制要求', '指令模糊', '格式不清', '要求矛盾']) {
    assert(text.includes(kw), `模块二缺少关键词：${kw}`);
  }
});

suite.test('模块三讲清 LLM / RAG / Agent / Agent Loop 与三种检索', () => {
  const html = read('section-3.html');
  for (const kw of ['LLM', 'RAG', 'Agent', 'Agent Loop', '机器学习', '深度学习', '上下文', '混合检索', '向量']) {
    assert(html.includes(kw), `模块三缺少关键词：${kw}`);
  }
  for (const node of ['检索资料', '取相关片段', '放入上下文', '基于证据回答']) {
    assert(html.includes(node), `模块三 RAG 流程图缺少节点：${node}`);
  }
  for (const node of ['思考', '工具调用', '观察结果', '再决策', '最终回答']) {
    assert(html.includes(node), `模块三 Agent Loop 流程图缺少节点：${node}`);
  }
});

suite.test('模块四列出六个技术组件与项目方向', () => {
  const html = read('section-4.html');
  for (const kw of ['Python', 'LLM API', 'Embedding', '向量数据库', 'RAG 知识库', 'Agent 框架', '前端网页']) {
    assert(html.includes(kw), `模块四缺少组件：${kw}`);
  }
  for (const kw of ['资料问答知识库', '活动文案助手', '提示词模板库', '学习笔记助手']) {
    assert(html.includes(kw), `模块四缺少项目方向：${kw}`);
  }
});

/* ---------- 静态页面已包含全部内容（关闭 JS 也可读） ---------- */

suite.test('题目、答案、解析全部写进静态页面（不依赖 JS 渲染）', () => {
  for (const m of COURSE.modules) {
    const html = read(`${m.id}.html`);
    m.exercises.forEach((q, i) => {
      assert(html.includes(q.analysis), `${m.id} 第 ${i + 1} 题解析未出现在静态页面`);
      assert(html.split(q.stem.slice(0, 12)).length > 1 || html.includes(q.stem.replace(/[{}]/g, '')), `${m.id} 第 ${i + 1} 题题干未出现在静态页面`);
    });
    m.sections.forEach((s) => assert(html.includes(s.heading), `${m.id} 缺少小节标题「${s.heading}」`));
  }
});

suite.test('生成页面与 data.js 保持同步', () => {
  const { execFileSync } = requireCjs('node:child_process');
  try {
    execFileSync(process.execPath, ['tools/build.mjs', '--check'], { cwd: ROOT, stdio: 'pipe' });
  } catch (err) {
    throw new Error('页面与 data.js 不同步：' + (err.stdout || '') + (err.stderr || ''));
  }
});

/* ---------- 浏览器确认内容可读 ---------- */

const port = 9400 + Math.floor(Math.random() * 300);
const browser = new Browser({ profileDir: tempProfile('phase2'), port });

suite.test('浏览器中四个模块页正文完整渲染', async () => {
  await browser.start();
  for (const m of COURSE.modules) {
    const page = await browser.openFile(`${m.id}.html`);
    const info = await page.eval(`(function(){
      return {
        h1: document.querySelector('h1').textContent.trim(),
        sections: document.querySelectorAll('.article h2').length,
        paragraphs: document.querySelectorAll('.article p').length,
        goals: document.querySelectorAll('.card ul li').length,
        errors: (window.__pageErrors || []).length
      };
    })()`);
    assert(info.h1.includes(m.title.slice(0, 8)), `${m.id} 一级标题不正确：${info.h1}`);
    assertEqual(info.sections, m.sections.length, `${m.id} 讲解小节数量`);
    assert(info.paragraphs >= m.sections.length, `${m.id} 段落数量不足`);
    assertEqual(info.errors, 0, `${m.id} 存在 JS 报错`);
    await page.close();
  }
});

const result = await suite.run();
await browser.close();
summarize([result]);
