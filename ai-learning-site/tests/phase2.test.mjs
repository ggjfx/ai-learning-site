/* 阶段二测试：课程内容数据 + 新页面结构（首页 / 课程分类 / 章节 / 练习 / 笔记 / 记录备份）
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

const suite = new Suite('阶段二 · 课程数据与新页面结构');
const profileDir = tempProfile('phase2');
const browser = new Browser({ profileDir, port: 9700 + Math.floor(Math.random() * 300) });

function readHtml(file) {
  return fs.readFileSync(path.join(ROOT, file), 'utf8');
}

suite.test('课程数据：4 模块、题量 6/6/7/6、共 25 题、题目 id 唯一', () => {
  assertEqual(COURSE.modules.length, 4, '模块数');
  assertEqual(
    COURSE.modules.map((m) => m.exercises.length).join(','),
    '6,6,7,6',
    '各模块题量'
  );
  const ids = COURSE.modules.flatMap((m) => m.exercises.map((q) => q.id));
  assertEqual(new Set(ids).size, ids.length, '题目 id 重复');
  assertEqual(ids.length, 25, '总题数');
  for (const m of COURSE.modules) {
    assert(m.id && m.no && m.navTitle && m.title && m.lead, '模块字段缺失');
    assert(m.goals.length > 0, '模块缺少学习目标');
    assert(m.sections.length > 0, '模块缺少章节');
    assert(m.summary, '模块缺少小结');
  }
});

suite.test('首页结构：渐变横幅 + 四功能卡 + 学习路线 + 今日计划', () => {
  const html = readHtml('index.html');
  assert(html.includes('data-role="hero"'), '缺少渐变横幅');
  assert(html.includes('data-role="hero-start"'), '缺少「开始学习」按钮');
  assert(html.includes('查看课程'), '缺少「查看课程」按钮');
  assert(html.includes('class="hero-art"'), '缺少 2.5D 插画容器');
  assert(html.includes('<svg'), '插画应为内联 SVG');
  for (const key of ['course', 'practice', 'notes', 'records']) {
    assert(html.includes(`data-feature="${key}"`), `缺少功能卡 ${key}`);
  }
  assert(html.includes('学习路线'), '缺少学习路线标题');
  const stages = html.match(/data-role="stage"/g) || [];
  assertEqual(stages.length, 4, '学习路线应有 4 个阶段');
  assert(html.includes('今日学习计划'), '缺少今日计划');
  const planItems = html.match(/data-plan-item="/g) || [];
  assertEqual(planItems.length, 4, '今日计划应有 4 项');
  assert(html.includes('data-role="plan-status"'), '计划项缺少状态标签');
  assert(html.includes('本地学习数据说明'), '缺少底部数据说明');
});

suite.test('课程分类页：4 张课程卡 + 星级 + 锁提示 + 闯关规则', () => {
  const html = readHtml('courses.html');
  const cards = html.match(/data-module-card="/g) || [];
  assertEqual(cards.length, 4, '课程卡数量');
  assert(html.includes('data-role="card-stars"'), '缺少星级');
  assert(html.includes('data-role="card-lock"'), '缺少锁提示');
  assert(html.includes('data-role="card-cta"'), '缺少卡片行动文案');
  assert(html.includes('闯关与星级'), '缺少闯关规则区块');
  assert(html.includes('章节练习'), '课程页应提到章节练习');
});

suite.test('章节学习页：左目录 + 右内容（目标/讲解/案例/小结）+ 上一章/下一章', () => {
  for (let i = 1; i <= 4; i += 1) {
    const html = readHtml(`section-${i}.html`);
    assert(html.includes('class="catalog"'), `section-${i} 缺少左侧目录`);
    assert(html.includes('id="goal"') && html.includes('id="lecture"') && html.includes('id="cases"') && html.includes('id="summary"'), `section-${i} 缺少内容区块`);
    assert(html.includes(`href="practice-section-${i}.html"`), `section-${i} 缺少章节练习入口`);
    assert(html.includes('data-role="module-level"'), `section-${i} 缺少章节徽标`);
    assert(html.includes('data-role="module-stars"'), `section-${i} 缺少星级`);
    assert(html.includes('data-role="module-status"'), `section-${i} 缺少状态标签`);
    assert(html.includes('data-role="toggle-complete"'), `section-${i} 缺少手动标记按钮`);
    assert(html.includes('data-role="section-progress-fill"'), `section-${i} 缺少进度条`);
    if (i === 1) {
      assert(html.includes('href="courses.html"'), '第一章上一节应返回课程分类');
      assert(html.includes(`href="section-2.html"`), '第一章应有下一章链接');
    } else if (i === 4) {
      assert(html.includes(`href="section-3.html"`), '第四章应有上一章链接');
      assert(html.includes('href="data-backup.html#records"'), '第四章下一节应指向学习记录');
    } else {
      assert(html.includes(`href="section-${i - 1}.html"`) && html.includes(`href="section-${i + 1}.html"`), `section-${i} 上下章链接缺失`);
    }
  }
});

suite.test('章节练习页：题卡齐全 + 答题进度/正确/错误统计 + 提交/上一题/下一题', () => {
  COURSE.modules.forEach((m) => {
    const html = readHtml(`practice-${m.id}.html`);
    const cards = html.match(/class="q-card"/g) || [];
    assertEqual(cards.length, m.exercises.length, `${m.id} 题卡数量`);
    assert(html.includes('data-role="pr-done"'), `${m.id} 缺少答题进度`);
    assert(html.includes('data-role="pr-correct"'), `${m.id} 缺少正确统计`);
    assert(html.includes('data-role="pr-wrong"'), `${m.id} 缺少错误统计`);
    assert(html.includes('data-role="pr-fill"'), `${m.id} 缺少进度条`);
    assert(html.includes('data-role="submit"'), `${m.id} 缺少提交按钮`);
    assert(html.includes('data-role="prev"') && html.includes('data-role="next"'), `${m.id} 缺少上一题/下一题`);
    assert(html.includes('data-role="pos"'), `${m.id} 缺少题号显示`);
    const subjective = m.exercises.filter((q) => q.type === 'blank' || q.type === 'rewrite').length;
    const selfmark = html.match(/data-mark="/g) || [];
    assertEqual(selfmark.length, m.exercises.length * 2, `${m.id} 自评按钮应每题一对（含主观题 ${subjective} 道）`);
    assert(html.includes('章节练习'), `${m.id} 缺少页面标题`);
  });
});

suite.test('阅读笔记页：左目录 + 阅读正文 + 新增笔记卡片 + 笔记列表', () => {
  const html = readHtml('notes.html');
  assert(html.includes('class="catalog"'), '缺少左侧目录');
  assert(html.includes('class="reader"'), '缺少阅读正文');
  assert(html.includes('id="note-module"') && html.includes('id="note-text"'), '缺少笔记表单');
  assert(html.includes('data-role="note-add"'), '缺少新增笔记按钮');
  assert(html.includes('data-role="note-list"'), '缺少笔记列表');
  assert(html.includes('data-role="note-count"'), '缺少笔记数量');
  const readers = html.match(/id="read-section-/g) || [];
  assertEqual(readers.length, 4, '阅读正文应有 4 章');
});

suite.test('学习记录与数据备份页：环形进度 + 统计卡 + 表格 + 导出导入', () => {
  const html = readHtml('data-backup.html');
  assert(html.includes('data-role="ring"'), '缺少环形进度图');
  assert(html.includes('data-role="ring-num"'), '环形图缺少百分比数字');
  for (const role of ['stat-days2', 'stat-total2', 'stat-stars', 'stat-courses']) {
    assert(html.includes(`data-role="${role}"`), `缺少统计卡 ${role}`);
  }
  const rows = html.match(/data-module-row="/g) || [];
  assertEqual(rows.length, 4, '学习记录表格应有 4 行');
  assert(html.includes('data-role="row-status"') && html.includes('data-role="row-progress"'), '表格缺少状态/进度列');
  assert(html.includes('data-role="chart"'), '缺少学习曲线区块');
  assert(html.includes('data-role="export"'), '缺少导出按钮');
  assert(html.includes('data-role="restore-input"'), '缺少导入输入');
  assert(html.includes('data-role="backup-status"'), '缺少备份状态文字');
  assert(html.includes('id="storage-notice"'), '缺少存储不可用提示');
  assert(html.includes('id="records"') && html.includes('id="backup"'), '缺少 records/backup 锚点');
});

suite.test('浏览器打开首页：结构与 2.5D 插画渲染正常', async () => {
  await browser.start();
  const page = await browser.openFile(path.join(ROOT, 'index.html'));
  await page.waitFor(`document.querySelectorAll('[data-role="stage"]').length === 4`);
  const info = await page.eval(`(function(){
    var hero = document.querySelector('.hero');
    return {
      heroBg: hero ? getComputedStyle(hero).backgroundImage : '',
      svgShapes: document.querySelectorAll('.hero-art svg rect, .hero-art svg path, .hero-art svg circle').length,
      features: document.querySelectorAll('.feature-card').length,
      stages: document.querySelectorAll('[data-role="stage"]').length,
      plan: document.querySelectorAll('.plan-item').length
    };
  })()`);
  assert(info.heroBg.includes('gradient'), '横幅背景不是渐变：' + info.heroBg);
  assert(info.svgShapes >= 10, '2.5D 插画元素过少');
  assertEqual(info.features, 4, '功能卡数量');
  assertEqual(info.stages, 4, '路线阶段数量');
  assertEqual(info.plan, 4, '计划项数量');
  assertEqual(page.errors.length, 0, '页面脚本报错：' + page.errors.join('; '));
  await page.close();
  await browser.close();
});

summarize([await suite.run()]);
