/* sylva.js · Living Green 生态世界
 * —— 深绿英雄场景（Canvas 2D 纯本地绘制：光斑 / 萤火粒子 / 飘叶 / 指针视差）
 * —— 滚动显现（IntersectionObserver，无 JS 时内容默认可见）
 * 设计语言参考用户提供的 Sylva skill（Living Green 变体），以零依赖方式实现：
 * 不引入 Three.js，不加载任何外部资产，保持「零外链、离线可用、无 JS 可读」。
 */
(function (root) {
  'use strict';

  var doc = root.document;
  if (!doc) return;

  var reduced = false;
  try {
    reduced = !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
  } catch (e) { /* 忽略：不支持时按正常动效处理 */ }

  /* ---------- 滚动显现 ---------- */
  function initReveal() {
    var html = doc.documentElement;
    if (reduced) return; // 减动效偏好下不做隐藏/显现
    var els = Array.prototype.slice.call(doc.querySelectorAll('[data-reveal]'));
    if (!els.length) return;
    html.classList.add('js-anim');

    function show(el) {
      if (!el.classList.contains('is-visible')) el.classList.add('is-visible');
    }

    /* 兜底清扫：区块顶部一旦进入/越过视口即显现。
     * 防止「一次性跳到页面底部」时被跳过的中间区块永远保持隐藏。 */
    function sweep() {
      var vh = root.innerHeight || 0;
      els.forEach(function (el) {
        if (el.classList.contains('is-visible')) return;
        var r = el.getBoundingClientRect();
        if (r.top < vh * 0.98) show(el);
      });
    }

    if ('IntersectionObserver' in root) {
      var io = new root.IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (en.isIntersecting) {
            show(en.target);
            io.unobserve(en.target);
          }
        });
        sweep();
      }, { threshold: 0.08, rootMargin: '0px 0px -6% 0px' });
      els.forEach(function (el) { io.observe(el); });
    }

    var ticking = false;
    function onScroll() {
      if (ticking) return;
      ticking = true;
      root.requestAnimationFrame(function () {
        sweep();
        ticking = false;
      });
    }
    root.addEventListener('scroll', onScroll, { passive: true });
    root.addEventListener('resize', onScroll);
    onScroll(); // 初始清扫（覆盖刷新时已在上方的区块）
  }

  /* ---------- 英雄场景画布 ---------- */
  function initScene() {
    var hero = doc.querySelector('[data-role="hero"]');
    var canvas = doc.querySelector('[data-role="hero-canvas"]');
    if (!hero || !canvas) return;
    var ctx = canvas.getContext('2d');
    if (!ctx) return;

    var dpr = Math.min(root.devicePixelRatio || 1, 2);
    var w = 0, h = 0;
    function resize() {
      var r = hero.getBoundingClientRect();
      w = Math.max(1, Math.round(r.width));
      h = Math.max(1, Math.round(r.height));
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    resize();
    root.addEventListener('resize', resize);

    /* 柔和光斑：模拟林间漏光 */
    var blobs = [
      { x: 0.22, y: 0.30, r: 0.36, drift: 1, alpha: 0.10 },
      { x: 0.76, y: 0.20, r: 0.28, drift: -1, alpha: 0.08 },
      { x: 0.60, y: 0.74, r: 0.42, drift: 1, alpha: 0.07 },
      { x: 0.42, y: 0.10, r: 0.20, drift: -1, alpha: 0.06 }
    ];

    /* 粒子：萤火光点 + 飘叶 */
    var COUNT = 26;
    var parts = [];
    function spawn(initial) {
      parts = [];
      for (var i = 0; i < COUNT; i += 1) {
        parts.push({
          x: Math.random(),
          y: initial ? Math.random() : 1 + Math.random() * 0.2,
          s: 0.8 + Math.random() * 1.6,
          vy: 0.0006 + Math.random() * 0.0011,
          sway: 0.4 + Math.random() * 1.1,
          ph: Math.random() * Math.PI * 2,
          leaf: Math.random() < 0.3,
          hue: 92 + Math.random() * 26
        });
      }
    }
    spawn(true);

    /* 指针视差（仅支持精细指针且未减动效） */
    var parX = 0, parY = 0, tX = 0, tY = 0;
    function onMove(e) {
      tX = (e.clientX / root.innerWidth - 0.5) * 2;
      tY = (e.clientY / root.innerHeight - 0.5) * 2;
    }
    var fine = !!(root.matchMedia && root.matchMedia('(pointer: fine)').matches);
    if (fine && !reduced) hero.addEventListener('pointermove', onMove);

    function drawBlob(b, perf) {
      var x = b.x * w + Math.sin(perf * 0.00012 * b.drift) * 30;
      var y = b.y * h;
      var r = b.r * Math.min(w, h) * 0.55;
      var g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(111, 206, 146, ' + b.alpha + ')');
      g.addColorStop(1, 'rgba(111, 206, 146, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }

    function drawParticle(p, perf) {
      p.y -= p.vy;
      if (p.y < -0.06) { p.y = 1.04; p.x = Math.random(); }
      var x = p.x * w + Math.sin(perf * 0.0006 * p.sway + p.ph) * 14 + parX * 10;
      var y = p.y * h + parY * 6;
      var tw = 0.5 + 0.5 * Math.sin(perf * 0.002 + p.ph);
      ctx.save();
      if (p.leaf) {
        ctx.globalAlpha = 0.25 + 0.45 * tw;
        ctx.translate(x, y);
        ctx.rotate(Math.sin(perf * 0.0007 + p.ph) * 0.9);
        ctx.fillStyle = 'hsla(' + p.hue + ', 40%, 62%, ' + ctx.globalAlpha + ')';
        ctx.beginPath();
        ctx.ellipse(0, 0, 6 * p.s, 3 * p.s, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.globalAlpha = (0.12 + 0.5 * tw) * 0.5;
        ctx.fillStyle = 'rgba(216, 240, 216, 1)';
        ctx.beginPath();
        ctx.arc(x, y, 1.1 * p.s * (0.7 + tw * 0.6), 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha *= 0.25;
        ctx.beginPath();
        ctx.arc(x, y, 3.4 * p.s, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    var frame = 0;
    var running = true;

    function loop(perf) {
      if (!running) return;
      frame += 1;
      canvas.setAttribute('data-frame', String(frame));
      parX += (tX - parX) * 0.04;
      parY += (tY - parY) * 0.04;
      ctx.clearRect(0, 0, w, h);
      blobs.forEach(function (b) { drawBlob(b, perf); });
      parts.forEach(function (p) { drawParticle(p, perf); });
      if (!reduced) root.requestAnimationFrame(loop);
    }

    if (reduced) {
      /* 减动效：只画一帧静态光斑，不循环 */
      blobs.forEach(function (b) { drawBlob(b, 0); });
      canvas.setAttribute('data-frame', 'static');
    } else {
      root.requestAnimationFrame(loop);
    }

    doc.addEventListener('visibilitychange', function () {
      if (reduced) return;
      if (doc.hidden) {
        running = false;
      } else if (!running) {
        running = true;
        root.requestAnimationFrame(loop);
      }
    });

    root.AISylva = {
      frame: function () { return frame; },
      reduced: reduced
    };
  }

  if (doc.readyState === 'loading') {
    doc.addEventListener('DOMContentLoaded', function () { initReveal(); initScene(); });
  } else {
    initReveal();
    initScene();
  }
})(typeof window !== 'undefined' ? window : globalThis);
