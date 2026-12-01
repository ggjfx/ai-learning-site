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
const BRAND = '启航学习空间';

const NAV_ITEMS = [
  { id: 'index', label: '首页', href: 'index.html' },
  { id: 'courses', label: '课程分类', href: 'courses.html' },
  { id: 'study', label: '我的学习', href: 'section-1.html' },
  { id: 'records', label: '学习记录', href: 'data-backup.html#records' },
  { id: 'backup', label: '数据备份', href: 'data-backup.html#backup' }
];

const PAGES = [
  { file: 'index.html', id: 'index', label: '首页', nav: 'index' },
  { file: 'courses.html', id: 'courses', label: '课程分类', nav: 'courses' },
  { file: 'notes.html', id: 'notes', label: '阅读笔记', nav: 'study' },
  { file: 'data-backup.html', id: 'data-backup', label: '学习记录与数据备份', nav: 'records' }
];

const MODULE_ORDER = COURSE.modules.map((m) => m.id);
COURSE.modules.forEach((m) => {
  PAGES.push({ file: `${m.id}.html`, id: m.id, label: m.navTitle, nav: 'study' });
  PAGES.push({ file: `practice-${m.id}.html`, id: `practice-${m.id}`, label: `${m.navTitle} · 章节练习`, nav: 'study' });
});

const esc = (s) =>
  String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const escAttr = esc;

/* ---------------- 内联插画（2.5D 扁平，纯本地 SVG） ---------------- */

const heroArt = `<svg viewBox="0 0 460 400" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="学习插画">
  <ellipse cx="230" cy="362" rx="180" ry="20" fill="rgba(10,16,40,.22)"/>
  <!-- 文档卡片 -->
  <g transform="translate(88 60)">
    <rect x="0" y="0" width="150" height="196" rx="16" fill="#ffffff" opacity=".95"/>
    <rect x="0" y="0" width="150" height="196" rx="16" fill="rgba(91,108,255,.16)"/>
    <rect x="20" y="26" width="70" height="12" rx="6" fill="#aeb8f5"/>
    <rect x="20" y="52" width="110" height="8" rx="4" fill="#d7dcf8"/>
    <rect x="20" y="70" width="96" height="8" rx="4" fill="#d7dcf8"/>
    <rect x="20" y="88" width="104" height="8" rx="4" fill="#d7dcf8"/>
    <rect x="20" y="116" width="60" height="26" rx="13" fill="#8b5cf6" opacity=".85"/>
    <rect x="92" y="116" width="38" height="26" rx="13" fill="#ffffff" opacity=".9"/>
    <circle cx="104" cy="156" r="16" fill="#ffe08a" opacity=".9"/>
    <rect x="26" y="180" width="98" height="6" rx="3" fill="#e6e9f2"/>
  </g>
  <!-- 翻开书本 -->
  <g transform="translate(238 128)">
    <path d="M4 40 C 30 18 76 14 108 26 L 108 150 C 76 138 30 142 4 164 Z" fill="#ffffff"/>
    <path d="M104 26 C 136 14 182 18 208 40 L 208 164 C 182 142 136 138 104 150 Z" fill="#f4f6ff"/>
    <path d="M104 26 C 136 14 182 18 208 40 L 208 164 C 182 142 136 138 104 150 Z" fill="rgba(139,92,246,.14)"/>
    <path d="M4 40 C 30 18 76 14 108 26 L 108 150 C 76 138 30 142 4 164 Z" fill="rgba(91,108,255,.12)"/>
    <rect x="96" y="44" width="20" height="8" rx="4" fill="#aeb8f5"/>
    <rect x="24" y="66" width="66" height="7" rx="3.5" fill="#d7dcf8"/>
    <rect x="24" y="84" width="58" height="7" rx="3.5" fill="#d7dcf8"/>
    <rect x="128" y="66" width="60" height="7" rx="3.5" fill="#d7dcf8"/>
    <rect x="128" y="84" width="52" height="7" rx="3.5" fill="#d7dcf8"/>
    <circle cx="106" cy="112" r="15" fill="#ffe08a" opacity=".85"/>
  </g>
  <!-- 环形图表 -->
  <g transform="translate(56 238)">
    <circle cx="52" cy="52" r="44" fill="none" stroke="rgba(255,255,255,.35)" stroke-width="14"/>
    <path d="M 52 8 A 44 44 0 0 1 96 52" fill="none" stroke="#ffe08a" stroke-width="14" stroke-linecap="round"/>
    <path d="M 96 52 A 44 44 0 0 1 30 86" fill="none" stroke="#ffffff" stroke-width="14" stroke-linecap="round"/>
    <circle cx="52" cy="52" r="26" fill="#ffffff" opacity=".96"/>
    <rect x="40" y="44" width="24" height="7" rx="3.5" fill="#8b5cf6" opacity=".8"/>
    <rect x="40" y="56" width="16" height="7" rx="3.5" fill="#c7cdf8"/>
  </g>
  <!-- 立体方块 -->
  <g transform="translate(300 214)">
    <path d="M0 26 L 26 12 L 52 26 L 26 40 Z" fill="#ffffff"/>
    <path d="M0 26 L 0 58 L 26 72 L 26 40 Z" fill="#d9defc"/>
    <path d="M52 26 L 52 58 L 26 72 L 26 40 Z" fill="#b9c2f8"/>
    <path d="M64 40 L 84 30 L 104 40 L 84 50 Z" fill="rgba(255,255,255,.85)"/>
    <path d="M64 40 L 64 62 L 84 72 L 84 50 Z" fill="#c7cdf8"/>
    <path d="M104 40 L 104 62 L 84 72 L 84 50 Z" fill="#aab5f5"/>
  </g>
  <circle cx="56" cy="96" r="8" fill="#ffe08a" opacity=".8"/>
  <circle cx="392" cy="108" r="6" fill="#ffffff" opacity=".7"/>
  <path d="M392 84 l4 8 8 4 -8 4 -4 8 -4 -8 -8 -4 8 -4 Z" fill="#ffffff" opacity=".75"/>
  <circle cx="362" cy="320" r="7" fill="#ffe08a" opacity=".7"/>
</svg>`;

const ICONS = {
  book: `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M4 5.5C4 4.7 4.7 4 5.5 4H9l1.5 2.5L12 4h3.5C16.3 4 17 4.7 17 5.5v13c0 .8-.7 1.5-1.5 1.5H5.5C4.7 20 4 19.3 4 18.5v-13Z" fill="#5b6cff"/><path d="M12 4v16" stroke="#fff" stroke-width="1.6"/><path d="M4 20c0-.8.7-1.5 1.5-1.5H12V20" fill="#8b5cf6"/></svg>`,
  pencil: `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><rect x="3" y="5" width="15" height="14" rx="3" fill="#8b5cf6"/><rect x="3" y="5" width="15" height="14" rx="3" fill="rgba(255,255,255,.25)"/><path d="M6 9.5h9M6 12.5h6" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/><path d="M17.5 6.5 21 3l1.5 1.5L19 8l-1.5-1.5Z" fill="#5b6cff"/></svg>`,
  note: `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M5 3h11l4 4v13a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 20V4.5A1.5 1.5 0 0 1 5.5 3h.5Z" fill="#5b6cff" opacity=".25"/><path d="M5.5 3.5h10.7L20 7.3v12.2a1 1 0 0 1-1 1H5.5a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1Z" fill="#fff" stroke="#5b6cff" stroke-width="1.4"/><path d="M8 9h8M8 12.5h8M8 16h5" stroke="#5b6cff" stroke-width="1.4" stroke-linecap="round"/></svg>`,
  chart: `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><circle cx="12" cy="12" r="8.5" stroke="#8b5cf6" stroke-width="3" opacity=".3"/><path d="M12 3.5a8.5 8.5 0 0 1 7.4 12.2L12 12V3.5Z" fill="#5b6cff"/><circle cx="12" cy="12" r="2.6" fill="#fff" stroke="#8b5cf6" stroke-width="1.2"/></svg>`,
  search: `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><circle cx="10.5" cy="10.5" r="6" stroke="currentColor" stroke-width="2"/><path d="m15 15 4.5 4.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`
};

const ringSvg = (pct) => {
  const C = 2 * Math.PI * 70;
  return `<div class="ring" data-role="ring"><svg viewBox="0 0 170 170" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="总学习进度环形图">
  <defs><linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5b6cff"/><stop offset="1" stop-color="#8b5cf6"/></linearGradient></defs>
  <circle class="ring-bg" cx="85" cy="85" r="70"/>
  <circle class="ring-fill" cx="85" cy="85" r="70" transform="rotate(-90 85 85)" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${(C * (1 - pct / 100)).toFixed(1)}"/>
  <text class="ring-num" x="85" y="92" text-anchor="middle"><tspan data-role="ring-num">0</tspan><tspan font-size="15">%</tspan></text>
  <text class="ring-label" x="85" y="112" text-anchor="middle">总学习进度</text>
</svg></div>`;
};

/* ---------------- 公共片段 ---------------- */

function renderHeader(activeNav) {
  const items = NAV_ITEMS.map((n) => {
    const active = n.id === activeNav;
    return `        <li><a href="${n.href}"${active ? ' class="is-active" aria-current="page"' : ''}>${esc(n.label)}</a></li>`;
  }).join('\n');
  return `<header class="site-header">
  <div class="wrap header-inner">
    <a class="brand" href="index.html"><span class="brand-dot" aria-hidden="true">启</span>${esc(BRAND)}</a>
    <nav class="main-nav" aria-label="主导航">
      <ul>
${items}
      </ul>
    </nav>
    <div class="nav-tools">
      <span class="nav-icon" aria-hidden="true">${ICONS.search}</span>
      <span class="avatar" aria-label="访客头像">启</span>
    </div>
  </div>
</header>`;
}

function renderFooter() {
  return `<footer class="site-footer">
  <div class="wrap">
    <p>本网页在本机浏览器离线运行，不登录、不联网、不上传任何数据。课程内容存在网页文件中，学习记录与笔记保存在当前电脑的浏览器里，可随时在「数据备份」页面导出备份。</p>
  </div>
</footer>`;
}

function shell({ title, bodyAttrs, activeNav, content, scripts }) {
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
${renderHeader(activeNav)}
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

function renderQuestionBody(q) {
  if (q.type === 'single' || q.type === 'judge') {
    const options = q.type === 'judge' ? ['正确', '错误'] : q.options;
    const opts = options
      .map((text, i) => {
        const key = q.type === 'judge' ? (i === 0 ? '对' : '错') : LETTERS[i];
        return `      <li><button type="button" class="q-option" data-key="${i}"><span class="opt-key">${key}</span><span class="opt-text">${esc(text)}</span></button></li>`;
      })
      .join('\n');
    return `<p class="q-stem">${esc(q.stem)}</p>\n  <ul class="q-options">\n${opts}\n  </ul>`;
  }
  if (q.type === 'blank') {
    const pieces = String(q.stem).split(/\{\{\d+\}\}/g);
    let stemHtml = '';
    pieces.forEach((piece, i) => {
      stemHtml += esc(piece);
      if (i < pieces.length - 1) {
        stemHtml += `<input class="q-input" type="text" data-idx="${i}" aria-label="第 ${i + 1} 空" placeholder="填空 ${i + 1}" autocomplete="off">`;
      }
    });
    return `<p class="q-stem q-stem-blank">${stemHtml}</p>`;
  }
  if (q.type === 'match') {
    const rightOpts = q.right
      .map((t, i) => `<option value="${i}">${esc(t)}</option>`)
      .join('');
    const rows = q.left
      .map((left, i) => {
        return `    <tr><td>${esc(left)}</td><td><select class="q-match-select" data-idx="${i}" aria-label="为「${escAttr(left)}」选择对应项"><option value="">请选择</option>${rightOpts}</select></td></tr>`;
      })
      .join('\n');
    return `<p class="q-stem">${esc(q.stem)}</p>\n  <table class="q-match">\n    <thead><tr><th>左侧</th><th>右侧（请选择对应项）</th></tr></thead>\n    <tbody>\n${rows}\n    </tbody>\n  </table>`;
  }
  if (q.type === 'sort') {
    const perm = [2, 0, 4, 1, 3];
    const shown = [];
    for (const p of perm) if (p < q.steps.length) shown.push(p);
    for (let i = 0; i < q.steps.length; i += 1) if (!shown.includes(i)) shown.push(i);
    const chips = shown
      .map((idx) => `      <button type="button" class="q-sort-item" data-key="${idx}">${esc(q.steps[idx])}</button>`)
      .join('\n');
    return `<p class="q-stem">${esc(q.stem)}</p>\n  <div class="q-sort" data-role="sort">\n${chips}\n  </div>\n  <p class="small muted">按顺序依次点击上面的步骤，第 1 次点击是第 ① 步，点错了可以再点一次取消。</p>`;
  }
  if (q.type === 'rewrite') {
    return `<p class="q-stem">${esc(q.stem)}</p>\n  <textarea class="q-textarea" data-role="input" rows="4" aria-label="改写作答" placeholder="在这里写出你的改写版本"></textarea>`;
  }
  return '';
}

function renderCorrectText(q) {
  if (q.type === 'judge') return `正确 / 错误：${q.answer === 0 ? '正确' : '错误'}`;
  if (q.type === 'single') return `正确答案：${LETTERS[q.answer]}`;
  if (q.type === 'blank') return `参考答案：${q.answerText}`;
  if (q.type === 'match') {
    const mapping = q.pairs.map(([l, r]) => `${q.left[l]} → ${q.right[r]}`).join('；');
    return `正确对应：${mapping}`;
  }
  if (q.type === 'sort') {
    const ordered = q.answer.map((idx, i) => `${'①②③④⑤⑥'[i]} ${q.steps[idx]}`).join(' → ');
    return `正确顺序：${ordered}`;
  }
  if (q.type === 'rewrite') return `参考答案：${q.reference}`;
  return '';
}

/* ---------------- 首页 ---------------- */

function renderIndex() {
  const features = [
    { icon: 'book', title: '课程学习', desc: '四章课程文章，从零认识 AI', href: 'section-1.html', key: 'course' },
    { icon: 'pencil', title: '章节练习', desc: '每章配套练习题，答完即时判分', href: 'practice-section-1.html', key: 'practice' },
    { icon: 'note', title: '阅读笔记', desc: '边学边记，笔记保存在本机', href: 'notes.html', key: 'notes' },
    { icon: 'chart', title: '学习记录', desc: '学习曲线、进度与统计', href: 'data-backup.html#records', key: 'records' }
  ];
  const featureCards = features
    .map(
      (f) => `      <a class="feature-card" href="${f.href}" data-feature="${f.key}">
        <span class="feature-icon" aria-hidden="true">${ICONS[f.icon]}</span>
        <h3>${f.title}</h3>
        <p class="feature-desc">${f.desc}</p>
        <span class="feature-status"><span data-role="feature-status">—</span><span class="feature-go">进入 →</span></span>
      </a>`
    )
    .join('\n');

  const stages = COURSE.modules
    .map(
      (m, i) => `        <div class="roadmap-stage" data-role="stage" data-module="${m.id}">
          <a href="${m.id}.html">
            <span class="stage-dot">${i + 1}</span>
            <span class="stage-name">${esc(m.navTitle)}</span>
            <span class="stage-percent" data-role="stage-percent">0%</span>
          </a>
          <span class="stage-line" aria-hidden="true"></span>
        </div>`
    )
    .join('\n');

  const planItems = COURSE.plan
    .map((p) => {
      const mod = COURSE.modules.find((m) => m.id === p.moduleId);
      return `        <li class="plan-item" data-plan-item="${p.moduleId}">
          <span class="plan-title">${esc(p.title)}</span>
          <span class="plan-module">${esc(mod.no)}：${esc(mod.navTitle)}｜${esc(p.focus)} · <span data-role="plan-progress">0 / ${mod.exercises.length} 题</span></span>
          <span class="badge" data-status="not_started" data-role="plan-status">未开始</span>
          <a class="plan-link" href="${p.moduleId}.html">去学习</a>
        </li>`;
    })
    .join('\n');

  const content = `    <section class="hero" data-role="hero">
      <div class="hero-inner">
        <div>
          <p class="eyebrow">零基础 AI 学习 · 本机离线运行</p>
          <h1>${esc(BRAND)}</h1>
          <p class="hero-sub">${esc(COURSE.meta.description)}</p>
          <div class="hero-cta">
            <a class="btn btn-white" href="section-1.html" data-role="hero-start">开始学习</a>
            <a class="btn btn-white" href="courses.html">查看课程</a>
          </div>
        </div>
        <div class="hero-art">${heroArt}</div>
      </div>
    </section>

    <section data-reveal>
      <p class="section-kicker">Features · 学习功能</p>
      <h2>学习功能</h2>
      <div class="feature-grid">
${featureCards}
      </div>
    </section>

    <section class="card roadmap-card" data-reveal>
      <p class="section-kicker">Roadmap · 学习路线</p>
      <h2>学习路线</h2>
      <p class="small muted">按顺序学：先能认出身边的 AI，再学会把需求说清楚，然后理解模型、检索、智能体怎么配合，最后认识技术栈和项目方向。</p>
      <div class="roadmap-track">
${stages}
      </div>
    </section>

    <section class="card" data-reveal>
      <p class="section-kicker">Plan · 今日计划</p>
      <h2>今日学习计划</h2>
      <p class="small muted">计划与四个模块的进度自动关联：模块内的练习题全部显示过答案（或手动标记完成）后，这里的状态会同步变为「已完成」。</p>
      <ul class="plan-list">
${planItems}
      </ul>
    </section>

    <section data-reveal>
      <p class="note-inline">本地学习数据说明：课程内容保存在本文件夹的网页文件里；答题记录与笔记保存在当前电脑的浏览器本地存储中，可随时导出备份、从备份文件恢复。换浏览器或清理浏览器数据会丢失记录，请定期到「数据备份」页面导出。</p>
    </section>`;

  return shell({
    title: `${BRAND} · 首页`,
    bodyAttrs: ' data-page="index"',
    activeNav: 'index',
    content,
    scripts: ['js/data.js', 'js/store.js', 'js/level.js', 'js/main.js']
  });
}

/* ---------------- 课程分类页 ---------------- */

function renderCourses() {
  const cards = COURSE.modules
    .map(
      (m, i) => `      <a class="course-card" href="${m.id}.html" data-module-card="${m.id}" data-level="${i + 1}">
        <span class="card-no">第 ${i + 1} 门 · ${esc(m.no)}</span>
        <h3>${esc(m.title)}</h3>
        <p class="card-goal">${esc(m.action)}：${esc(m.lead)}</p>
        <p class="card-stars"><span class="level-stars" data-role="card-stars" aria-label="关卡星级">☆☆☆</span><span class="card-stars-note" data-role="card-stars-note">未通关</span></p>
        <span class="card-foot">
          <span class="badge" data-status="not_started" data-role="card-status">未开始</span>
          <span data-role="card-progress">0 / ${m.exercises.length} 题</span>
        </span>
        <span class="card-lock" data-role="card-lock" hidden>先通关上一关，再闯这一关</span>
        <span class="card-cta" data-role="card-cta">开始学习 →</span>
      </a>`
    )
    .join('\n');

  const content = `    <section class="study-head">
      <p class="eyebrow">课程分类 · 四门课程</p>
      <h1>课程分类</h1>
      <p>四门课程就是四关：按顺序通关最省力。页面不锁死，任何时候都能回看任意一门；通关一关点亮星星，再进下一关。</p>
    </section>

    <section data-reveal>
      <p class="section-kicker">Courses · 课程列表</p>
      <h2>课程列表</h2>
      <div class="course-grid">
${cards}
      </div>
    </section>

    <section class="card" data-reveal>
      <p class="section-kicker">Rules · 闯关规则</p>
      <h2>闯关与星级</h2>
      <ul>
        <li><strong>通关</strong> = 本关所有题目都显示过答案（或在章节页手动标记完成）；</li>
        <li><strong>星级</strong> = 通关后按作答正确率给星：≥90% 三星、≥70% 两星、其余一星；通关但还没作答过任何题，保底一星；</li>
        <li>章节练习里的客观题（选择 / 判断 / 匹配 / 排序）提交后自动判分；填空与改写出参考答案后自评；</li>
        <li>每一章的「章节练习」都有独立的答题进度、正确与错误统计。</li>
      </ul>
    </section>`;

  return shell({
    title: `课程分类 · ${BRAND}`,
    bodyAttrs: ' data-page="courses"',
    activeNav: 'courses',
    content,
    scripts: ['js/data.js', 'js/store.js', 'js/level.js', 'js/main.js']
  });
}

/* ---------------- 章节学习页 ---------------- */

function renderStudy(mod, idx) {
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

  const prevBtn = prev
    ? `<a class="btn btn-plain" href="${prev.id}.html">← 上一章：${esc(prev.navTitle)}</a>`
    : '<a class="btn btn-plain" href="courses.html">← 返回课程分类</a>';
  const nextBtn = next
    ? `<a class="btn btn-plain" href="${next.id}.html">下一章：${esc(next.navTitle)} →</a>`
    : '<a class="btn btn-plain" href="data-backup.html#records">查看学习记录 →</a>';

  const content = `    <div class="study-layout">
      <aside class="catalog" aria-label="章节目录">
        <p class="catalog-title">章节目录</p>
        <ul>
          <li><a href="#goal">学习目标</a></li>
          <li><a href="#lecture">知识讲解</a></li>
          <li><a href="#cases">案例理解</a></li>
          <li><a href="#summary">模块小结</a></li>
          <li><a href="practice-${mod.id}.html">章节练习 →</a></li>
        </ul>
      </aside>

      <div>
        <section class="study-head">
          <p class="eyebrow">第 ${idx + 1} 章 / 共 ${COURSE.modules.length} 章 · ${esc(mod.no)} · 核心动作：${esc(mod.action)}</p>
          <h1>${esc(mod.title)}</h1>
          <p>${esc(mod.lead)}</p>
          <div class="study-meta">
            <span class="lvl-badge" data-role="module-level">第 ${idx + 1} 章</span>
            <span class="level-stars" data-role="module-stars" aria-label="本章星级">☆☆☆</span>
            <span class="badge" data-status="not_started" data-role="module-status">未开始</span>
          </div>
          <div class="study-bar"><span class="study-bar-fill" data-role="section-progress-fill"></span></div>
          <p class="small muted" data-role="module-progress">已完成 0 / ${mod.exercises.length} 题</p>
          <div class="study-toolbar">
            <a class="btn" href="practice-${mod.id}.html">去章节练习</a>
            <button type="button" class="btn btn-plain" data-role="toggle-complete">手动标记为已完成</button>
            <a class="btn btn-ghost" href="notes.html">写阅读笔记</a>
          </div>
        </section>

        <div class="study-content">
          <section class="card" id="goal" data-reveal>
            <p class="section-kicker">Goals · 学习目标</p>
            <h2>学习目标</h2>
            <ul>
${goals}
            </ul>
          </section>

          <section class="card article" id="lecture" data-reveal>
${article}
          </section>

          <section class="card" id="cases" data-reveal>
            <p class="section-kicker">Cases · 案例理解</p>
            <h2>案例</h2>
${cases}
          </section>

          <section class="card" id="summary" data-reveal>
            <p class="section-kicker">Summary · 模块小结</p>
            <h2>模块小结</h2>
            <p>${esc(mod.summary)}</p>
          </section>
        </div>

        <nav class="footer-nav" aria-label="章节间导航">
          <div class="nav-group">${prevBtn}</div>
          <div class="nav-group"><a class="btn btn-ghost" href="courses.html">返回课程分类</a></div>
          <div class="nav-group">${nextBtn}</div>
        </nav>
      </div>
    </div>`;

  return shell({
    title: `${mod.no}：${mod.title} · ${BRAND}`,
    bodyAttrs: ` data-page="section" data-module="${mod.id}"`,
    activeNav: 'study',
    content,
    scripts: ['js/data.js', 'js/store.js', 'js/level.js', 'js/main.js']
  });
}

/* ---------------- 章节练习页 ---------------- */

function renderPractice(mod, idx) {
  const questions = mod.exercises
    .map((q, i) => {
      const subjective = q.type === 'blank' || q.type === 'rewrite';
      return `    <article class="q-card" data-qid="${escAttr(q.id)}" data-type="${escAttr(q.type)}" data-module="${escAttr(mod.id)}" hidden>
      <div class="q-head">
        <span class="q-index">第 ${i + 1} / ${mod.exercises.length} 题</span>
        <span class="q-type">${esc(COURSE.typeLabels[q.type] || q.type)}</span>
        <span class="q-result" data-role="result">${subjective ? '主观题 · 提交后自评' : '未作答'}</span>
      </div>
      ${renderQuestionBody(q)}
      <div class="q-answer" data-role="answer" hidden>
        <p class="q-correct">${esc(renderCorrectText(q))}</p>
        <p class="q-analysis">解析：${esc(q.analysis)}</p>
      </div>
      <div class="q-actions">
        <button type="button" class="btn" data-role="submit">提交答案</button>
        <div class="q-selfmark" data-role="selfmark" hidden>
          <span>自评：</span>
          <button type="button" data-mark="correct">我答对了</button>
          <button type="button" data-mark="wrong">我答错了</button>
        </div>
      </div>
    </article>`;
    })
    .join('\n');

  const content = `    <section class="practice-head">
      <div>
        <p class="eyebrow">第 ${idx + 1} 章 · ${esc(mod.no)}</p>
        <h1>章节练习</h1>
        <p class="practice-meta">${esc(mod.navTitle)} · 共 ${mod.exercises.length} 题</p>
      </div>
      <div class="pr-stats">
        <div class="pr-stat"><strong data-role="pr-done">0 / ${mod.exercises.length}</strong><span>答题进度</span></div>
        <div class="pr-stat is-ok"><strong data-role="pr-correct">0</strong><span>正确</span></div>
        <div class="pr-stat is-danger"><strong data-role="pr-wrong">0</strong><span>错误</span></div>
      </div>
      <div class="pr-progress" style="flex-basis:100%"><span class="pr-progress-fill" data-role="pr-fill"></span></div>
      <a class="btn btn-ghost" href="${mod.id}.html">返回章节</a>
    </section>

    <div class="quiz-shell">
${questions}
    </div>

    <nav class="quiz-nav" aria-label="题目导航">
      <div class="nav-group"><button type="button" class="btn btn-ghost" data-role="prev" disabled>上一题</button></div>
      <div class="nav-group"><span class="small muted" data-role="pos">第 1 / ${mod.exercises.length} 题</span></div>
      <div class="nav-group"><button type="button" class="btn" data-role="next">下一题</button></div>
    </nav>`;

  return shell({
    title: `${mod.no}：章节练习 · ${BRAND}`,
    bodyAttrs: ` data-page="practice" data-module="${mod.id}"`,
    activeNav: 'study',
    content,
    scripts: ['js/data.js', 'js/store.js', 'js/questions.js', 'js/level.js', 'js/main.js']
  });
}

/* ---------------- 阅读笔记页 ---------------- */

function renderNotes() {
  const catalogItems = COURSE.modules
    .map((m) => `          <li><a href="#read-${m.id}">${esc(m.no)}：${esc(m.navTitle)}</a></li>`)
    .join('\n');

  const readers = COURSE.modules
    .map(
      (m) => `      <section id="read-${m.id}">
        <h2>${esc(m.no)}：${esc(m.title)}</h2>
        <p>${esc(m.lead)}</p>
        <ul>
${m.goals.map((g) => `          <li>${esc(g)}</li>`).join('\n')}
        </ul>
        <p>${esc(m.summary)}</p>
      </section>`
    )
    .join('\n');

  const noteModules = COURSE.modules
    .map((m) => `        <option value="${m.id}">${esc(m.no)}：${esc(m.navTitle)}</option>`)
    .join('\n');

  const content = `    <section class="study-head">
      <p class="eyebrow">阅读笔记 · 本地保存</p>
      <h1>阅读笔记</h1>
      <p>左边是课程目录，中间是章节要点，右边可以记笔记：新增笔记、标记重点。笔记只保存在当前电脑的浏览器里，随「数据备份」一起导出。</p>
    </section>

    <div class="notes-layout">
      <aside class="catalog" aria-label="书本目录">
        <p class="catalog-title">书本目录</p>
        <ul>
${catalogItems}
        </ul>
      </aside>

      <section class="reader" aria-label="阅读正文">
${readers}
      </section>

      <div class="notes-panel">
        <section class="note-editor" aria-label="笔记编辑">
          <h3>新增笔记</h3>
          <div class="note-form">
            <label class="small muted" for="note-module">关联章节</label>
            <select id="note-module" aria-label="笔记关联章节">
${noteModules}
            </select>
            <label class="small muted" for="note-text">笔记内容</label>
            <textarea id="note-text" aria-label="笔记内容" placeholder="记下你的理解、疑问或心得…"></textarea>
            <button type="button" class="btn" data-role="note-add">新增笔记</button>
          </div>
        </section>

        <section class="note-list-card" aria-label="笔记列表">
          <h3>我的笔记 <span class="small muted" data-role="note-count">(0 条)</span></h3>
          <ul class="note-list" data-role="note-list">
            <li><p class="note-empty">还没有笔记：读完一章后，在右边记下第一条笔记吧。</p></li>
          </ul>
        </section>
      </div>
    </div>`;

  return shell({
    title: `阅读笔记 · ${BRAND}`,
    bodyAttrs: ' data-page="notes"',
    activeNav: 'study',
    content,
    scripts: ['js/data.js', 'js/store.js', 'js/notes.js', 'js/main.js']
  });
}

/* ---------------- 学习记录与数据备份页 ---------------- */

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

  const content = `    <section class="records-head" id="records">
      <p class="eyebrow">学习记录 · 本机统计</p>
      <h1>学习记录</h1>
      <div class="stats-grid">
        <div class="ring-wrap">${ringSvg(0)}</div>
        <div class="stat-cards">
          <div class="stat-card"><strong data-role="stat-days2">0</strong><span>学习天数</span></div>
          <div class="stat-card"><strong data-role="stat-total2">0</strong><span>累计完成题数</span></div>
          <div class="stat-card"><strong data-role="stat-stars">0 / ${COURSE.modules.length * 3}</strong><span>已获星级</span></div>
          <div class="stat-card"><strong data-role="stat-courses">0 / ${COURSE.modules.length}</strong><span>已完成课程</span></div>
        </div>
      </div>
    </section>

    <section class="notice" id="storage-notice" hidden>
      <strong>提示：</strong><span>当前浏览器不支持或禁用了本地存储，学习记录无法保存。请改用 Chrome 或 Edge 打开本网页。</span>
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
      <p class="section-kicker">Progress · 模块进度</p>
      <h2>模块进度</h2>
      <table class="status-table">
        <thead><tr><th>课程名称</th><th>完成状态</th><th>已显示答案 / 总题数</th><th>最近学习时间</th></tr></thead>
        <tbody>
${rows}
        </tbody>
      </table>
      <p class="small muted" style="margin-top:12px" data-role="last-visit">最近访问：—</p>
    </section>

    <section class="card" data-reveal>
      <p class="section-kicker">Answers · 答题记录</p>
      <h2>答题记录</h2>
${qlogs}
    </section>

    <section class="card" id="backup" data-reveal>
      <p class="section-kicker">Backup · 数据备份</p>
      <h2>备份与恢复</h2>
      <div class="backup-actions">
        <button type="button" class="btn" data-role="export">导出备份</button>
        <label class="btn btn-ghost" for="restore-file" style="margin:0">导入恢复数据</label>
        <input class="file-input" id="restore-file" type="file" accept="application/json,.json" data-role="restore-input" style="display:none">
      </div>
      <p class="small muted" style="margin-top:12px" data-role="backup-status">尚未导出或恢复。</p>
      <ul class="small" style="margin-top:14px">
        <li>备份文件是一个 .json 文本文件，保存当前电脑上的学习记录与笔记；</li>
        <li>恢复会覆盖当前记录，操作前会再确认一次；</li>
        <li>备份只保存在当前电脑，不上传云端；备份不含网页程序本身，只含学习数据。</li>
      </ul>
    </section>`;

  return shell({
    title: `学习记录与数据备份 · ${BRAND}`,
    bodyAttrs: ' data-page="backup"',
    activeNav: 'records',
    content,
    scripts: ['js/data.js', 'js/store.js', 'js/chart.js', 'js/level.js', 'js/backup.js', 'js/main.js']
  });
}

/* ---------------- 输出 ---------------- */

const outputs = new Map();
outputs.set('index.html', renderIndex());
outputs.set('courses.html', renderCourses());
outputs.set('notes.html', renderNotes());
outputs.set('data-backup.html', renderBackupPage());
COURSE.modules.forEach((m, i) => {
  outputs.set(`${m.id}.html`, renderStudy(m, i));
  outputs.set(`practice-${m.id}.html`, renderPractice(m, i));
});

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
