/* 阶段七测试：闯关玩法（关卡 / 星级 / 解锁提示 / 通关提示）与学习曲线图
 * 运行：node tests/phase7.test.mjs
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

const suite = new Suite('阶段七 · 闯关玩法与学习曲线');
const profileDir = tempProfile('phase7');
let port = 9600 + Math.floor(Math.random() * 300);
let browser = new Browser({ profileDir, port });

const KEY = 'ai-learn-progress-v1';
const NOW = '2026-12-01T09:00:00';

/* ---------- 造状态 ---------- */

function pad(n) {
  return n < 10 ? '0' + n : String(n);
}
function dateKey(d) {
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}
function addDays(d, n) {
  const x = new Date(d.getTime());
  x.setDate(x.getDate() + n);
  return x;
}
const TODAY = new Date();
const DAY0 = dateKey(addDays(TODAY, -2));
const DAY1 = dateKey(addDays(TODAY, -1));

function moduleOf(id) {
  return COURSE.modules.find((m) => m.id === id);
}

/* 构造一个模块的作答情况：revealed 数量、答对/答错数量、时间 */
function fill(moduleId, { revealed = 'all', correct = 0, wrong = 0, at = NOW } = {}) {
  const m = moduleOf(moduleId);
  const n = revealed === 'all' ? m.exercises.length : revealed;
  const questions = {};
  m.exercises.forEach((q, i) => {
    if (i >= n) return;
    const rec = { revealed: true, revealedAt: at, updatedAt: at };
    if (i < correct) rec.selfMark = 'correct';
    else if (i < correct + wrong) rec.selfMark = 'wrong';
    questions[q.id] = rec;
  });
  return questions;
}

function seedState(parts) {
  return {
    version: 1,
    moduleStatus: {},
    questions: Object.assign({}, ...parts),
    lastVisit: null,
    updatedAt: NOW
  };
}

async function applyState(page, state) {
  await page.eval(`localStorage.setItem(${JSON.stringify(KEY)}, ${JSON.stringify(JSON.stringify(state))})`);
  await page.reload();
}

async function homeInfo(page) {
  return page.eval(`(function(){
    var cards = [].map.call(document.querySelectorAll('.module-card'), function (c) {
      return {
        id: c.getAttribute('data-module-card'),
        level: c.getAttribute('data-level'),
        unlocked: c.getAttribute('data-unlocked'),
        stars: c.querySelector('[data-role="card-stars"]').textContent.trim(),
        note: c.querySelector('[data-role="card-stars-note"]').textContent.trim(),
        cta: c.querySelector('[data-role="card-cta"]').textContent.trim(),
        lockVisible: !c.querySelector('[data-role="card-lock"]').hidden,
        cleared: c.classList.contains('is-cleared'),
        current: c.classList.contains('is-current')
      };
    });
    return {
      cards: cards,
      count: document.querySelector('[data-role="overview-count"]').textContent.trim(),
      stars: document.querySelector('[data-role="overview-stars"]').textContent.trim(),
      barWidth: document.querySelector('[data-role="overview-bar"]').style.width,
      chart: {
        emptyHidden: document.querySelector('[data-role="chart-empty"]').hidden,
        svg: document.querySelector('[data-role="chart-canvas"] svg') ? 1 : 0,
        points: [].map.call(document.querySelectorAll('.chart-point'), function (p) {
          return { date: p.getAttribute('data-date'), total: Number(p.getAttribute('data-total')) };
        }),
        caption: document.querySelector('[data-role="chart-caption"]').hidden
          ? ''
          : document.querySelector('[data-role="chart-caption"]').textContent.trim(),
        days: document.querySelector('[data-role="stat-days"]').textContent.trim(),
        total: document.querySelector('[data-role="stat-total"]').textContent.trim(),
        average: document.querySelector('[data-role="stat-average"]').textContent.trim()
      }
    };
  })()`);
}

/* ---------- 静态检查 ---------- */

suite.test('新增脚本存在，且保持离线（无 http / fetch）', () => {
  for (const f of ['js/level.js', 'js/chart.js']) {
    assert(fs.existsSync(path.join(ROOT, f)), `缺少 ${f}`);
    const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
    assert(!/\bhttps?:\/\//i.test(src), `${f} 含外链`);
    assert(!src.includes('fetch('), `${f} 含网络请求`);
    assert(!src.includes('XMLHttpRequest'), `${f} 含网络请求`);
  }
});

suite.test('首页与模块页均引入闯关脚本，首页额外引入曲线脚本', () => {
  const index = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert(index.includes('js/level.js'), '首页未引入 level.js');
  assert(index.includes('js/chart.js'), '首页未引入 chart.js');
  assert(index.includes('闯关进度'), '首页缺少闯关总览');
  assert(index.includes('学习曲线'), '首页缺少学习曲线区块');
  for (const m of COURSE.modules) {
    const html = fs.readFileSync(path.join(ROOT, `${m.id}.html`), 'utf8');
    assert(html.includes('js/level.js'), `${m.id} 未引入 level.js`);
    assert(html.includes('data-role="module-level"'), `${m.id} 缺少关卡徽标`);
    assert(html.includes('data-role="module-cond"'), `${m.id} 缺少通关条件`);
  }
});

/* ---------- 浏览器检查 ---------- */

suite.test('首次打开首页：四关依次编号，未通关 0 星，锁提示从第二关开始出现', async () => {
  await browser.start();
  const page = await browser.openFile('index.html');
  await page.eval('window.AILevel ? 1 : 0');
  const info = await homeInfo(page);
  assertEqual(info.cards.length, 4, '关卡卡片数量');
  assertEqual(info.cards.map((c) => c.level).join(','), '1,2,3,4', '关卡编号');
  info.cards.forEach((c, i) => {
    assertEqual(c.stars, '☆☆☆', `第 ${i + 1} 关初始星级`);
    assertEqual(c.unlocked, i === 0 ? 'true' : 'false', `第 ${i + 1} 关解锁状态`);
    assertEqual(c.lockVisible, i !== 0, `第 ${i + 1} 关锁提示`);
    assertEqual(c.note, '未通关', `第 ${i + 1} 关星标说明`);
    assertEqual(c.cta, i === 0 ? '开始闯关 →' : '先看一遍 →', `第 ${i + 1} 关按钮文案`);
  });
  assertEqual(info.cards[0].current, true, '第一关应为当前关卡');
  assertEqual(info.count, '0 / 4 关', '总览关卡数');
  assertEqual(info.stars, '0 / 12 星', '总览星数');
  assertEqual(info.barWidth, '0%', '总览进度条');
  await page.close();
});

suite.test('第一关全对通关：3 星、卡片标记已通关，第二关解锁提示消失', async () => {
  const state = seedState([fill('section-1', { correct: 6 })]);
  const page = await browser.openFile('index.html');
  await applyState(page, state);
  const info = await homeInfo(page);
  const c1 = info.cards[0];
  assertEqual(c1.stars, '★★★', '全对星级');
  assertEqual(c1.note, '已通关 · 3 星', '通关文案');
  assertEqual(c1.cta, '复习这一关 →', '通关后按钮文案');
  assertEqual(c1.cleared, true, '通关卡片样式');
  assertEqual(info.cards[1].unlocked, 'true', '第二关应解锁');
  assertEqual(info.cards[1].lockVisible, false, '第二关锁提示应消失');
  assertEqual(info.cards[2].lockVisible, true, '第三关仍应提示先通关');
  assertEqual(info.count, '1 / 4 关', '总览关卡数');
  assertEqual(info.stars, '3 / 12 星', '总览星数');
  assertEqual(info.barWidth, '25%', '总览进度条');

  const mod = await browser.openFile('section-1.html');
  const head = await mod.eval(`(function(){
    return {
      level: document.querySelector('[data-role="module-level"]').textContent.trim(),
      stars: document.querySelector('[data-role="module-stars"]').textContent.trim(),
      cond: document.querySelector('[data-role="module-cond"]').textContent.trim()
    };
  })()`);
  assertEqual(head.level, '第 1 关', '模块页关卡徽标');
  assertEqual(head.stars, '★★★', '模块页星级');
  assert(head.cond.includes('已完成 6 / 6 题'), '模块页通关条件进度：' + head.cond);
  await mod.close();
  await page.close();
});

suite.test('第二关 5 对 1 错通关：2 星', async () => {
  const state = seedState([fill('section-1', { correct: 6 }), fill('section-2', { correct: 5, wrong: 1 })]);
  const page = await browser.openFile('index.html');
  await applyState(page, state);
  const info = await homeInfo(page);
  assertEqual(info.cards[1].stars, '★★☆', '83% 正确率应为 2 星');
  assertEqual(info.cards[1].note, '已通关 · 2 星', '第二关通关文案');
  assertEqual(info.count, '2 / 4 关', '总览关卡数');
  assertEqual(info.stars, '5 / 12 星', '总览星数（3+2）');
  assertEqual(info.cards[2].lockVisible, false, '第三关应解锁');
  assertEqual(info.cards[3].lockVisible, true, '第四关仍应提示');
  await page.close();
});

suite.test('第三关 3 对 2 错通关：1 星；只答部分题：0 星且不算通关', async () => {
  const state = seedState([
    fill('section-1', { correct: 6 }),
    fill('section-2', { correct: 5, wrong: 1 }),
    fill('section-3', { correct: 3, wrong: 2 })
  ]);
  const page = await browser.openFile('index.html');
  await applyState(page, state);
  let info = await homeInfo(page);
  assertEqual(info.cards[2].stars, '★☆☆', '60% 正确率应为 1 星');
  assertEqual(info.count, '3 / 4 关', '总览关卡数');
  assertEqual(info.stars, '6 / 12 星', '总览星数（3+2+1）');

  // 第四关只答 3 题（未通关）
  const partial = seedState([
    fill('section-1', { correct: 6 }),
    fill('section-2', { correct: 5, wrong: 1 }),
    fill('section-3', { correct: 3, wrong: 2 }),
    fill('section-4', { revealed: 3 })
  ]);
  await applyState(page, partial);
  info = await homeInfo(page);
  const c4 = info.cards[3];
  assertEqual(c4.stars, '☆☆☆', '未通关不应有星');
  assertEqual(c4.note, '闯关中 · 答对越多星越多', '部分作答说明');
  assertEqual(c4.cta, '继续闯关 →', '部分作答按钮');
  assertEqual(c4.cleared, false, '未通关不应标记已通关');
  assertEqual(info.stars, '6 / 12 星', '未通关不计星');
  assertEqual(info.count, '3 / 4 关', '未通关不计关卡');
  await page.close();
});

suite.test('答完最后一题即时弹出通关提示，自评答对后星级实时提升', async () => {
  const state = seedState([
    fill('section-1', { correct: 6 }),
    fill('section-2', { correct: 5, wrong: 1 }),
    fill('section-3', { correct: 3, wrong: 2 }),
    fill('section-4', { revealed: 3 })
  ]);
  const page = await browser.openFile('section-4.html');
  await applyState(page, state);

  const toast = await page.eval(`(function(){
    [].forEach.call(document.querySelectorAll('.q-card'), function (card) {
      var btn = card.querySelector('.q-reveal');
      if (btn.getAttribute('aria-expanded') === 'false') btn.click();
    });
    var el = document.getElementById('toast');
    return {
      text: el.textContent.trim(),
      shown: !el.hidden,
      stars: document.querySelector('[data-role="module-stars"]').textContent.trim(),
      status: document.querySelector('[data-role="module-status"]').getAttribute('data-status')
    };
  })()`);
  assert(toast.shown, '通关后应弹出提示');
  assert(toast.text.includes('第 4 关通关'), '通关提示文案：' + toast.text);
  assertEqual(toast.status, 'completed', '答完后模块状态');
  assertEqual(toast.stars, '★☆☆', '未自评时保底 1 星');

  const marked = await page.eval(`(function(){
    document.querySelector('[data-qid="' + document.querySelector('.q-card').getAttribute('data-qid') + '"] [data-mark="correct"]').click();
    var cards = document.querySelectorAll('.q-card');
    cards[1].querySelector('[data-mark="correct"]').click();
    return {
      stars: document.querySelector('[data-role="module-stars"]').textContent.trim(),
      stored: JSON.parse(localStorage.getItem('ai-learn-progress-v1') || '{}')
    };
  })()`);
  assertEqual(marked.stars, '★★★', '7 题全对 2 题应为 3 星');
  assert(marked.stored, '自评后应写入本地记录');
  await page.close();
});

suite.test('revealedAt 只在首次显示答案时写入，反复展开收起不漂移', async () => {
  const page = await browser.openFile('index.html');
  const info = await page.eval(`(function(){
    var s = window.AIStore;
    var qid = '${COURSE.modules[1].exercises[0].id}';
    s.markRevealed(qid, true);
    var first = s.getQuestion(qid).revealedAt;
    s.markRevealed(qid, false);
    var afterHide = s.getQuestion(qid).revealedAt;
    s.markRevealed(qid, true);
    var afterShow = s.getQuestion(qid).revealedAt;
    return { first: first, afterHide: afterHide, afterShow: afterShow, revealed: s.getQuestion(qid).revealed };
  })()`);
  assert(info.first, '首次展开应记录 revealedAt');
  assertEqual(info.afterHide, info.first, '收起后不应清空 revealedAt');
  assertEqual(info.afterShow, info.first, '再次展开不应覆盖 revealedAt');
  assertEqual(info.revealed, true, '最终应为已展开');
  await page.close();
});

suite.test('没有记录时：曲线显示占位文案，不画空图，统计归零', async () => {
  const page = await browser.openFile('index.html');
  await page.eval(`localStorage.removeItem(${JSON.stringify(KEY)})`);
  await page.reload();
  const info = await homeInfo(page);
  assertEqual(info.chart.emptyHidden, false, '空态提示应可见');
  assertEqual(info.chart.svg, 0, '无记录时不应绘制图表');
  assertEqual(info.chart.caption, '', '无记录时不应有统计区间');
  assertEqual(info.chart.days, '0', '学习天数');
  assertEqual(info.chart.total, '0', '累计题数');
  await page.close();
});

suite.test('跨天记录：曲线点数=日期跨度，逐日累计，末点=总题数', async () => {
  const state = seedState([
    fill('section-1', { revealed: 2, at: DAY0 + 'T10:00:00' }),
    // 这条故意把 updatedAt 设成今天：曲线必须按 revealedAt 记在 DAY1，而不是漂到今天
    (function () {
      const m = moduleOf('section-2');
      const rec = { revealed: true, revealedAt: DAY1 + 'T20:00:00', updatedAt: '2026-12-01T09:30:00' };
      const o = {};
      o[m.exercises[0].id] = rec;
      return o;
    })()
  ]);
  const page = await browser.openFile('index.html');
  await applyState(page, state);
  const info = await homeInfo(page);
  assertEqual(info.chart.emptyHidden, true, '有记录时隐藏空态');
  assertEqual(info.chart.svg, 1, '应绘制图表');
  assertEqual(info.chart.points.length, 3, '应覆盖 3 天（前天 / 昨天 / 今天）');
  assertEqual(info.chart.points[0].date, DAY0, '首点日期');
  assertEqual(info.chart.points[0].total, 2, '首日累计');
  assertEqual(info.chart.points[1].date, DAY1, '第二点日期（按 revealedAt）');
  assertEqual(info.chart.points[1].total, 3, '第二日累计');
  assertEqual(info.chart.points[2].date, dateKey(TODAY), '末点日期为今天');
  assertEqual(info.chart.points[2].total, 3, '末点累计应为 3（updatedAt 不影响口径）');
  assertEqual(info.chart.days, '2', '活跃天数');
  assertEqual(info.chart.total, '3', '累计题数');
  assert(info.chart.caption.includes('累计 3 题'), '统计区间文案：' + info.chart.caption);
  await page.close();
});

suite.test('同一天多题只占一个点，透视图上每个点都带累计值', async () => {
  const state = seedState([fill('section-1', { correct: 3 })]);
  const page = await browser.openFile('index.html');
  await applyState(page, state);
  const info = await homeInfo(page);
  assertEqual(info.chart.points.length, 1, '单日记录只应有一个点');
  assertEqual(info.chart.points[0].total, 6, '单点应为当天累计 6 题');
  const poly = await page.eval(`(function(){
    var p = document.querySelector('.chart-line');
    return p ? p.getAttribute('points').trim().split(/\\s+/).length : 0;
  })()`);
  assertEqual(poly, 1, '折线坐标点数量应与数据点一致');
  await page.close();
});

suite.test('恢复备份后，曲线仍按首次看答案时间统计', async () => {
  const qid = COURSE.modules[0].exercises[0].id;
  const page = await browser.openFile('index.html');
  const restored = await page.eval(`(function(){
    var s = window.AIStore;
    s.replaceState({
      version: 1,
      moduleStatus: {},
      questions: {
        '${qid}': { revealed: true, revealedAt: '${DAY1}T10:00:00', updatedAt: '${NOW}', selfMark: 'correct' }
      },
      lastVisit: null,
      updatedAt: '${NOW}'
    });
    return s.getQuestion('${qid}');
  })()`);
  assertEqual(restored.revealedAt, DAY1 + 'T10:00:00', '恢复后 revealedAt 应保留');
  await page.reload();
  const chart = await homeInfo(page);
  assertEqual(chart.chart.points.length, 2, '应覆盖昨天与今天两天');
  assertEqual(chart.chart.points[0].total, 1, '昨天累计 1 题');
  assertEqual(chart.chart.points[1].total, 1, '今天没有新增，累计保持 1 题');
  await page.close();
});

suite.test('闯关与曲线页面无 JS 报错', async () => {
  const page = await browser.openFile('index.html');
  const errors = await page.eval('(window.__pageErrors || []).length');
  assertEqual(errors, 0, '首页存在 JS 报错');
  await page.close();
  for (const m of [COURSE.modules[0], COURSE.modules[3]]) {
    const p = await browser.openFile(`${m.id}.html`);
    const err = await p.eval('(window.__pageErrors || []).length');
    assertEqual(err, 0, `${m.id} 存在 JS 报错`);
    await p.close();
  }
});

const result = await suite.run();
await browser.close();
summarize([result]);
