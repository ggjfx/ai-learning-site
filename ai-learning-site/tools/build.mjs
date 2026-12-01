/* 页面生成器：把 js/data.js 渲染成可离线打开的静态 HTML。
 * 用法：node tools/build.mjs          生成全部页面
 *       node tools/build.mjs --check  只校验页面是否与 data.js 同步（不写文件）
 * 说明：这是开发期工具，不是运行期依赖；生成结果为纯静态文件。
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const requireCjs = createRequire(import.meta.url);
const COURSE = requireCjs(path.join(ROOT, 'js', 'data.js'));

const CHECK_ONLY = process.argv.includes('--check');

const PAGES = [
  { file: 'index.html', id: 'index', label: '首页' },
  { file: 'section-1.html', id: 'section-1', label: '生活 AI 认知' },
  { file: 'section-2.html', id: 'section-2', label: '提示词写作' },
  { file: 'section-3.html', id: 'section-3', label: '核心流程理解' },
  { file: 'section-4.html', id: 'section-4', label: '技术栈与项目方向' },
  { file: 'data-backup.html', id: 'data-backup', label: '本地记录与备份' }
];

const MODULE_ORDER = COURSE.modules.map((m) => m.id);

const esc = (s) =>
  String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const escAttr = esc;

/* ---------------- 公共片段 ---------------- */

function renderHeader(activeId) {
  const items = PAGES.map((p) => {
    const active = p.id === activeId;
    return `        <li><a href="${p.file}"${active ? ' class="is-active" aria-current="page"' : ''}>${esc(p.label)}</a></li>`;
  }).join('\n');
  return `<header class="site-header">
  <div class="wrap header-inner">
    <a class="brand" href="index.html">${esc(COURSE.meta.title)}<span class="brand-dot"> · </span>${esc(COURSE.meta.subtitle)}</a>
    <nav class="main-nav" aria-label="主导航">
      <ul>
${items}
      </ul>
    </nav>
  </div>
</header>`;
}

function renderFooter() {
  return `<footer class="site-footer">
  <div class="wrap">
    <p>本网页在本机浏览器离线运行，不登录、不联网、不上传任何数据。课程内容存在网页文件中，学习记录保存在当前电脑的浏览器里，可随时导出备份。</p>
  </div>
</footer>`;
}

function shell({ title, bodyAttrs, activeId, content, scripts }) {
  const scriptTags = scripts
    .map((s) => `  <script src="${s}"></script>`)
    .join('\n');
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(title)}</title>
  <meta name="description" content="${escAttr(COURSE.meta.description)}">
  <link rel="stylesheet" href="css/style.css">
</head>
<body${bodyAttrs}>
${renderHeader(activeId)}
  <main class="wrap">
${content}
  </main>
${renderFooter()}
  <div class="toast" id="toast" role="status" hidden></div>
${scriptTags}
</body>
</html>
`;
}

/* ---------------- 组件 ---------------- */

function renderWidget(w) {
  if (!w) return '';
  if (w.type === 'flow') {
    const nodes = w.nodes
      .map((n, i) => {
        const arrow = i === 0 ? '' : '<span class="flow-arrow" aria-hidden="true">→</span>';
        return `${arrow}<span class="flow-node">${esc(n)}</span>`;
      })
      .join('');
    return `\n<div class="flow" role="list" aria-label="流程示意">${nodes}</div>`;
  }
  if (w.type === 'concepts') {
    const cols = w.items
      .map((it) => `<div class="concept"><h3>${esc(it.title)}</h3><p>${esc(it.text)}</p></div>`)
      .join('');
    return `\n<div class="concept-columns">${cols}</div>`;
  }
  if (w.type === 'components') {
    const cards = w.items
      .map((it) => `<div class="component"><strong>${esc(it.name)}</strong><span>${esc(it.text)}</span></div>`)
      .join('');
    return `\n<div class="component-grid">${cards}</div>`;
  }
  if (w.type === 'table') {
    const head = w.head.map((h) => `<th>${esc(h)}</th>`).join('');
    const rows = w.rows
      .map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`)
      .join('');
    return `\n<table class="status-table"><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table>`;
  }
  return '';
}

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

function renderQuestion(q, index, moduleId) {
  const typeLabel = COURSE.typeLabels[q.type] || q.type;
  const head = `<div class="q-head"><span class="q-index">第 ${index} 题</span><span class="q-type">${esc(typeLabel)}</span><span class="q-result" data-role="result"></span></div>`;
  let body = '';
  let correctText = '';

  if (q.type === 'single' || q.type === 'judge') {
    const options = q.type === 'judge' ? ['正确', '错误'] : q.options;
    if (!options || options.length < 2) {
      throw new Error(`题目 ${q.id} 缺少选项`);
    }
    const opts = options
      .map((text, i) => {
        const key = q.type === 'judge' ? (i === 0 ? '对' : '错') : LETTERS[i];
        return `      <li><button type="button" class="q-option" data-key="${i}"><span class="opt-key">${key}</span><span class="opt-text">${esc(text)}</span></button></li>`;
      })
      .join('\n');
    body = `  <p class="q-stem">${esc(q.stem)}</p>\n  <ul class="q-options">\n${opts}\n  </ul>`;
    correctText =
      q.type === 'judge'
        ? `正确 / 错误：${q.answer === 0 ? '正确' : '错误'}`
        : `正确答案：${LETTERS[q.answer]}`;
  } else if (q.type === 'blank') {
    const pieces = String(q.stem).split(/\{\{\d+\}\}/g);
    let stemHtml = '';
    pieces.forEach((piece, i) => {
      stemHtml += esc(piece);
      if (i < pieces.length - 1) {
        stemHtml += `<input class="q-input" type="text" data-idx="${i}" aria-label="第 ${i + 1} 空" placeholder="填空 ${i + 1}" autocomplete="off">`;
      }
    });
    body = `  <p class="q-stem q-stem-blank">${stemHtml}</p>`;
    correctText = `参考答案：${q.answerText}`;
  } else if (q.type === 'match') {
    const rightOpts = q.right
      .map((t, i) => `<option value="${i}">${esc(t)}</option>`)
      .join('');
    const rows = q.left
      .map((left, i) => {
        return `    <tr><td>${esc(left)}</td><td><select class="q-match-select" data-idx="${i}" aria-label="为「${escAttr(left)}」选择对应项"><option value="">请选择</option>${rightOpts}</select></td></tr>`;
      })
      .join('\n');
    body = `  <p class="q-stem">${esc(q.stem)}</p>\n  <table class="q-match">\n    <thead><tr><th>左侧</th><th>右侧（请选择对应项）</th></tr></thead>\n    <tbody>\n${rows}\n    </tbody>\n  </table>`;
    const mapping = q.pairs
      .map(([l, r]) => `${q.left[l]} → ${q.right[r]}`)
      .join('；');
    correctText = `正确对应：${mapping}`;
  } else if (q.type === 'sort') {
    const perm = [2, 0, 4, 1, 3];
    const shown = [];
    for (const p of perm) if (p < q.steps.length) shown.push(p);
    for (let i = 0; i < q.steps.length; i += 1) if (!shown.includes(i)) shown.push(i);
    const chips = shown
      .map((idx) => `      <button type="button" class="q-sort-item" data-key="${idx}">${esc(q.steps[idx])}</button>`)
      .join('\n');
    body = `  <p class="q-stem">${esc(q.stem)}</p>\n  <div class="q-sort" data-role="sort">\n${chips}\n  </div>\n  <p class="small muted">按顺序依次点击上面的步骤，第 1 次点击是第 ① 步，点错了可以再点一次取消。</p>`;
    const ordered = q.answer
      .map((idx, i) => `${'①②③④⑤⑥'[i]} ${q.steps[idx]}`)
      .join(' → ');
    correctText = `正确顺序：${ordered}`;
  } else if (q.type === 'rewrite') {
    body = `  <p class="q-stem">${esc(q.stem)}</p>\n  <textarea class="q-textarea" data-role="input" rows="4" aria-label="改写作答" placeholder="在这里写出你的改写版本"></textarea>`;
    correctText = `参考答案：${q.reference}`;
  }

  return `<article class="q-card" data-qid="${escAttr(q.id)}" data-type="${escAttr(q.type)}" data-module="${escAttr(moduleId)}">
${head}
${body}
  <div class="q-actions">
    <button type="button" class="btn btn-ghost q-reveal" data-role="reveal" aria-expanded="false">显示答案与解析</button>
    <div class="q-selfmark" data-role="selfmark" hidden>
      <span>自评：</span>
      <button type="button" data-mark="correct">我答对了</button>
      <button type="button" data-mark="wrong">我答错了</button>
    </div>
  </div>
  <div class="q-answer" data-role="answer" hidden>
    <p class="q-correct">${esc(correctText)}</p>
    <p class="q-analysis">解析：${esc(q.analysis)}</p>
  </div>
</article>`;
}

/* ---------------- 首页 ---------------- */

function renderIndex() {
  const cards = COURSE.modules
    .map(
      (m, i) => `      <a class="module-card" href="${m.id}.html" data-module-card="${m.id}">
        <span class="card-no">第 ${i + 1} 关 · ${esc(m.no)}</span>
        <h3>${esc(m.title)}</h3>
        <p class="card-goal">${esc(m.action)}：${esc(m.lead)}</p>
        <p class="card-stars"><span class="level-stars" data-role="card-stars" aria-label="关卡星级">☆☆☆</span><span class="card-stars-note" data-role="card-stars-note">未通关</span></p>
        <p class="card-foot">
          <span class="badge" data-status="not_started" data-role="card-status">未开始</span>
          <span data-role="card-progress">0 / ${m.exercises.length} 题</span>
        </p>
        <span class="card-lock" data-role="card-lock" hidden>先通关上一关，再闯这一关</span>
        <span class="card-cta" data-role="card-cta">开始闯关 →</span>
      </a>`
    )
    .join('\n');

  const roadmap = COURSE.roadmap
    .map((step, i) => {
      const arrow = i === 0 ? '' : '<span class="roadmap-arrow" aria-hidden="true">→</span>';
      return `${arrow}<span class="roadmap-step">${esc(step)}</span>`;
    })
    .join('');

  const planItems = COURSE.plan
    .map((p, i) => {
      const mod = COURSE.modules.find((m) => m.id === p.moduleId);
      return `        <li class="plan-item" data-plan-item="${p.moduleId}">
          <span class="plan-title">${esc(p.title)}</span>
          <span class="plan-module">${esc(mod.no)}：${esc(mod.navTitle)}｜${esc(p.focus)}</span>
          <span class="plan-progress" data-role="plan-progress">0 / ${mod.exercises.length} 题</span>
          <span class="badge" data-status="not_started" data-role="plan-status">未开始</span>
          <a class="plan-link" href="${p.moduleId}.html">去学习</a>
        </li>`;
    })
    .join('\n');

  const content = `    <section class="hero" data-role="hero">
      <canvas class="hero-canvas" data-role="hero-canvas" aria-hidden="true"></canvas>
      <div class="hero-inner">
        <p class="eyebrow">${esc(COURSE.meta.subtitle)} · 第一版</p>
        <h1>${esc(COURSE.meta.title)}</h1>
        <p class="hero-sub">${esc(COURSE.meta.description)}</p>
        <div class="hero-tags">
          <span class="badge soft">本机浏览器运行</span>
          <span class="badge soft">不登录</span>
          <span class="badge soft">不联网</span>
          <span class="badge soft">不上传数据</span>
        </div>
        <div class="level-overview" data-role="level-overview">
          <div class="level-overview-head">
            <span class="level-overview-title">闯关进度</span>
            <span class="level-overview-num"><strong data-role="overview-count">0 / ${COURSE.modules.length} 关</strong> · <span data-role="overview-stars">0 / ${COURSE.modules.length * 3} 星</span></span>
          </div>
          <div class="level-bar"><span class="level-bar-fill" data-role="overview-bar"></span></div>
          <p class="small">每关 ${COURSE.modules.map((m) => m.exercises.length).join('、')} 题：全部题显示过答案（或手动标记完成）即通关；通关后按自评正确率给星，≥90% 三星、≥70% 两星、其余一星。</p>
        </div>
      </div>
    </section>

    <section data-reveal>
      <p class="section-kicker">Level Map · 闯关地图</p>
      <h2>闯关地图：四个关卡</h2>
      <p class="small muted">按顺序闯关最省力：通关一关点亮星星，再进下一关。页面不锁死，任何时候都能回看任意一关。</p>
      <div class="grid grid-4">
${cards}
      </div>
    </section>

    <section data-reveal>
      <p class="section-kicker">Learning Path · 学习路线</p>
      <h2>学习路线</h2>
      <div class="roadmap">${roadmap}</div>
      <p class="small muted" style="margin-top:10px">按顺序学：先能认出身边的 AI，再学会把需求说清楚，然后理解模型、检索、智能体怎么配合，最后认识技术栈和项目方向。</p>
    </section>

    <section class="card" data-reveal>
      <p class="section-kicker">Today · 今日计划</p>
      <h2>今日计划</h2>
      <p class="small muted">计划与四个模块的进度自动关联：模块内的练习题全部显示过答案（或手动标记完成）后，这里的状态会同步变为「已完成」。</p>
      <ul class="plan-list">
${planItems}
      </ul>
      <p class="note-inline" style="margin-top:14px">计划记录和答题进度一起保存在当前电脑本地：刷新、关闭浏览器、重启电脑都不会丢失。</p>
    </section>

    <section class="card" data-reveal>
      <p class="section-kicker">Growth · 学习曲线</p>
      <h2>学习曲线</h2>
      <p class="small muted">按「首次显示答案的时间」按天累计，看看自己这几天一共学了多少。</p>
      <div class="chart" data-role="chart">
        <p class="chart-empty" data-role="chart-empty">还没有学习记录：完成第一道题后，这里会画出你的学习曲线。</p>
        <div class="chart-canvas" data-role="chart-canvas" hidden></div>
        <p class="chart-caption" data-role="chart-caption" hidden></p>
      </div>
      <ul class="chart-stats">
        <li>学习天数 <strong data-role="stat-days">0</strong> 天</li>
        <li>累计完成 <strong data-role="stat-total">0</strong> 题</li>
        <li>日均 <strong data-role="stat-average">0</strong> 题</li>
      </ul>
      <p class="small muted chart-tip">曲线只统计本机浏览器里的记录；导出备份再恢复后，曲线会一起回来。</p>
    </section>

    <section class="card" data-reveal>
      <p class="section-kicker">Local & Private · 本地数据</p>
      <h2>本地数据说明</h2>
      <ul>
        <li>课程内容（文章、题目、选项、解析）保存在本文件夹的网页文件里；</li>
        <li>答题记录和模块进度保存在当前电脑的浏览器本地存储中；</li>
        <li>支持在「本地记录与备份」页面导出备份文件、从备份文件恢复记录；</li>
        <li>备份只保存在本机，不上传云端；换浏览器或清理浏览器数据会丢失记录，请定期导出备份。</li>
      </ul>
      <p><a class="btn btn-ghost" href="data-backup.html">前往本地记录与备份</a></p>
    </section>`;

  return shell({
    title: `${COURSE.meta.title} · ${COURSE.meta.subtitle}`,
    bodyAttrs: ' data-page="index"',
    activeId: 'index',
    content,
    scripts: ['js/data.js', 'js/store.js', 'js/questions.js', 'js/level.js', 'js/chart.js', 'js/sylva.js', 'js/main.js']
  });
}

/* ---------------- 模块页 ---------------- */

function renderModule(mod, idx) {
  const prev = COURSE.modules[idx - 1];
  const next = COURSE.modules[idx + 1];

  const goals = mod.goals.map((g) => `        <li>${esc(g)}</li>`).join('\n');

  const article = mod.sections
    .map(
      (s) => `      <h2>${esc(s.heading)}</h2>\n${s.paragraphs
        .map((p) => `      <p>${esc(p)}</p>`)
        .join('\n')}${renderWidget(s.widget)}`
    )
    .join('\n');

  const cases = mod.cases
    .map((c) => `        <div class="case-card"><h3>${esc(c.title)}</h3><p>${esc(c.text)}</p></div>`)
    .join('\n');

  const questions = mod.exercises
    .map((q, i) => renderQuestion(q, i + 1, mod.id))
    .join('\n');

  const prevBtn = prev
    ? `<a class="btn btn-plain" href="${prev.id}.html">← ${esc(prev.no)}：${esc(prev.navTitle)}</a>`
    : '<a class="btn btn-plain" href="index.html">← 返回首页</a>';
  const nextBtn = next
    ? `<a class="btn btn-plain" href="${next.id}.html">${esc(next.no)}：${esc(next.navTitle)} →</a>`
    : '<a class="btn btn-plain" href="data-backup.html">前往本地记录与备份 →</a>';

  const content = `    <section class="module-hero">
      <p class="eyebrow">第 ${idx + 1} 关 / 共 ${COURSE.modules.length} 关 · ${esc(mod.no)} · 核心动作：${esc(mod.action)}</p>
      <h1>${esc(mod.title)}</h1>
      <p>${esc(mod.lead)}</p>
      <div class="level-strip">
        <span class="lvl-badge" data-role="module-level">第 ${idx + 1} 关</span>
        <span class="level-stars" data-role="module-stars" aria-label="关卡星级">☆☆☆</span>
        <span class="level-cond" data-role="module-cond">通关条件：本关 ${mod.exercises.length} 题全部显示过答案（已完成 0 / ${mod.exercises.length} 题）</span>
      </div>
      <div class="module-meta">
        <span class="badge" data-status="not_started" data-role="module-status">未开始</span>
        <span data-role="module-progress">已完成 0 / ${mod.exercises.length} 题</span>
      </div>
      <div class="module-toolbar">
        <button type="button" class="btn btn-plain" data-role="toggle-complete">手动标记为已完成</button>
        <a class="btn btn-ghost" href="data-backup.html">查看学习记录</a>
      </div>
    </section>

    <section class="card" data-reveal>
      <h2>学习目标</h2>
      <ul>
${goals}
      </ul>
    </section>

    <section class="card article" data-reveal>
${article}
    </section>

    <section class="card" data-reveal>
      <h2>案例</h2>
${cases}
    </section>

    <section class="exercises-section" data-reveal>
      <h2>练习题（共 ${mod.exercises.length} 题）</h2>
      <p class="small muted">先自己做一遍，再点「显示答案与解析」对照。题目本身不自动判分，答完可点「我答对了 / 我答错了」记录自评。</p>
      <div class="exercises">
${questions}
      </div>
    </section>

    <section class="card" data-reveal>
      <h2>模块小结</h2>
      <p>${esc(mod.summary)}</p>
    </section>

    <nav class="footer-nav" aria-label="模块间导航">
      <div class="nav-group">${prevBtn}</div>
      <div class="nav-group"><a class="btn btn-ghost" href="index.html">返回首页</a></div>
      <div class="nav-group">${nextBtn}</div>
    </nav>`;

  return shell({
    title: `${mod.no}：${mod.title} · ${COURSE.meta.title}`,
    bodyAttrs: ` data-page="module" data-module="${mod.id}"`,
    activeId: mod.id,
    content,
    scripts: ['js/data.js', 'js/store.js', 'js/questions.js', 'js/level.js', 'js/sylva.js', 'js/main.js']
  });
}

/* ---------------- 备份页 ---------------- */

function renderBackupPage() {
  const rows = COURSE.modules
    .map(
      (m) => `        <tr data-module-row="${m.id}">
          <td>${esc(m.no)}：${esc(m.navTitle)}</td>
          <td data-role="row-status"><span class="badge" data-status="not_started">未开始</span></td>
          <td data-role="row-progress">0 / ${m.exercises.length}</td>
          <td data-role="row-visit">—</td>
        </tr>`
    )
    .join('\n');

  const qlogs = COURSE.modules
    .map(
      (m) => `      <div class="qlog-group">
        <h3>${esc(m.no)}：${esc(m.navTitle)}</h3>
        <div class="qlog">
${m.exercises
  .map(
    (q, i) =>
      `          <span class="qlog-chip" data-qlog="${q.id}" data-idx="${i + 1}" data-revealed="false">第 ${i + 1} 题 · 未作答</span>`
  )
  .join('\n')}
        </div>
      </div>`
    )
    .join('\n');

  const content = `    <section class="module-hero">
      <p class="eyebrow">本地记录与备份</p>
      <h1>学习记录与本地备份</h1>
      <p>这里能看到四个模块的完成状态、每道题的作答情况，也可以把记录导出成备份文件，或从备份文件恢复。</p>
    </section>

    <section class="notice" id="storage-notice" hidden>
      <strong>提示：</strong><span>当前浏览器不支持或禁用了本地存储，学习记录无法保存。请改用 Chrome 或 Edge 打开本网页。</span>
    </section>

    <section class="card" data-reveal>
      <h2>模块进度</h2>
      <table class="status-table">
        <thead><tr><th>模块</th><th>状态</th><th>已显示答案 / 总题数</th><th>最近访问</th></tr></thead>
        <tbody>
${rows}
        </tbody>
      </table>
      <p class="small muted" style="margin-top:12px" data-role="last-visit">最近访问：—</p>
    </section>

    <section class="card" data-reveal>
      <h2>答题记录</h2>
${qlogs}
    </section>

    <section class="card" data-reveal>
      <h2>备份与恢复</h2>
      <div class="backup-actions">
        <button type="button" class="btn" data-role="export">导出备份文件</button>
        <label class="btn btn-ghost" for="restore-file" style="margin:0">从备份文件恢复</label>
        <input class="file-input" id="restore-file" type="file" accept="application/json,.json" data-role="restore-input" style="display:none">
      </div>
      <p class="small muted" style="margin-top:12px" data-role="backup-status">尚未导出或恢复。</p>
      <ul class="small" style="margin-top:14px">
        <li>备份文件是一个 .json 文本文件，保存当前电脑上的学习记录；</li>
        <li>恢复会覆盖当前记录，操作前会再确认一次；</li>
        <li>备份只保存在当前电脑，不上传云端；备份不含网页程序本身，只含学习记录。</li>
      </ul>
    </section>`;

  return shell({
    title: `本地记录与备份 · ${COURSE.meta.title}`,
    bodyAttrs: ' data-page="backup"',
    activeId: 'data-backup',
    content,
    scripts: ['js/data.js', 'js/store.js', 'js/backup.js', 'js/sylva.js', 'js/main.js']
  });
}

/* ---------------- 输出 ---------------- */

const outputs = new Map();
outputs.set('index.html', renderIndex());
COURSE.modules.forEach((m, i) => outputs.set(`${m.id}.html`, renderModule(m, i)));
outputs.set('data-backup.html', renderBackupPage());

fs.mkdirSync(path.join(ROOT, 'assets'), { recursive: true });

let changed = 0;
for (const [file, html] of outputs) {
  const target = path.join(ROOT, file);
  const exists = fs.existsSync(target);
  const current = exists ? fs.readFileSync(target, 'utf8') : '';
  if (CHECK_ONLY) {
    if (current !== html) {
      console.error(`[out-of-sync] ${file}`);
      changed += 1;
    }
  } else if (current !== html) {
    fs.writeFileSync(target, html, 'utf8');
    console.log(`[written] ${file}`);
    changed += 1;
  }
}

if (CHECK_ONLY) {
  if (changed) {
    console.error(`页面与 data.js 不同步：${changed} 个文件需要重新生成`);
    process.exit(1);
  }
  console.log('页面与 data.js 一致');
} else {
  console.log(`生成完成：${outputs.size} 个页面，更新 ${changed} 个文件`);
}

/* 供测试脚本导入的导出信息 */
export const PAGES_LIST = PAGES;
export const MODULE_IDS = MODULE_ORDER;
