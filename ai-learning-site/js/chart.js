/* chart.js · 学习曲线（纯内联 SVG，不引用任何外部图表库）
 * 口径：按每道题「首次显示答案的时间」按天累计，画最近 30 天的累计完成题数。
 * 没有记录时显示占位文案，不画空图。
 */
(function (root) {
  'use strict';

  var MAX_DAYS = 30;

  function pad(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function dateKey(d) {
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  function parseDay(key) {
    var p = key.split('-');
    return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
  }

  function addDays(d, n) {
    var x = new Date(d.getTime());
    x.setDate(x.getDate() + n);
    return x;
  }

  function series() {
    var store = root.AIStore;
    if (!store || !store.timeline) return null;
    var list = store.timeline();
    if (!list.length) return null;

    var counts = {};
    var first = null;
    list.forEach(function (item) {
      var day = String(item.at).slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return;
      counts[day] = (counts[day] || 0) + 1;
      if (!first || day < first) first = day;
    });
    if (!first) return null;

    var today = dateKey(new Date());
    var windowStart = dateKey(addDays(parseDay(today), -(MAX_DAYS - 1)));
    var start = first > windowStart ? first : windowStart;

    var base = 0;
    Object.keys(counts).forEach(function (d) {
      if (d < start) base += counts[d];
    });

    var points = [];
    var running = base;
    var cursor = parseDay(start);
    var end = parseDay(today);
    while (cursor <= end) {
      var key = dateKey(cursor);
      running += counts[key] || 0;
      points.push({ key: key, total: running });
      cursor = addDays(cursor, 1);
    }
    if (!points.length) return null;

    return {
      points: points,
      total: list.length,
      daysActive: Object.keys(counts).length,
      firstDay: first,
      lastDay: points[points.length - 1].key
    };
  }

  function shortDate(key) {
    return key.slice(5).replace('-', '/');
  }

  function buildSvg(points) {
    var W = 640;
    var H = 240;
    var L = 44;
    var R = 22;
    var T = 26;
    var B = 42;
    var w = W - L - R;
    var h = H - T - B;
    var maxY = Math.max(points[points.length - 1].total, 1);
    var last = points.length - 1;

    function x(i) {
      if (points.length === 1) return L + w * 0.82;
      return L + 8 + (w - 16) * (i / last);
    }
    function y(v) {
      return T + h * (1 - v / maxY);
    }

    var parts = [];
    parts.push(
      '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="最近 ' + points.length + ' 天累计完成题数的学习曲线" preserveAspectRatio="xMidYMid meet">'
    );
    parts.push('<text x="' + L + '" y="16" class="chart-axis-title">累计完成题数</text>');

    // 横向网格线：0、中间、最大值
    var ticks = [0, maxY];
    if (maxY >= 4) ticks.splice(1, 0, Math.round(maxY / 2));
    ticks.forEach(function (v) {
      parts.push('<line x1="' + L + '" y1="' + y(v).toFixed(1) + '" x2="' + (L + w) + '" y2="' + y(v).toFixed(1) + '" class="chart-grid"/>');
      parts.push('<text x="' + (L - 8) + '" y="' + (y(v) + 4).toFixed(1) + '" text-anchor="end" class="chart-axis">' + v + '</text>');
    });

    // 折线下方的淡色面积
    var area = 'M' + x(0).toFixed(1) + ',' + y(points[0].total).toFixed(1);
    for (var i = 1; i < points.length; i += 1) area += ' L' + x(i).toFixed(1) + ',' + y(points[i].total).toFixed(1);
    area += ' L' + x(last).toFixed(1) + ',' + y(0).toFixed(1) + ' L' + x(0).toFixed(1) + ',' + y(0).toFixed(1) + ' Z';
    parts.push('<path d="' + area + '" class="chart-area"/>');

    // 折线
    var coords = points.map(function (p, idx) {
      return x(idx).toFixed(1) + ',' + y(p.total).toFixed(1);
    });
    parts.push('<polyline points="' + coords.join(' ') + '" class="chart-line"/>');

    // 数据点
    points.forEach(function (p, idx) {
      parts.push(
        '<circle cx="' + x(idx).toFixed(1) + '" cy="' + y(p.total).toFixed(1) + '" r="4" class="chart-point" data-date="' + p.key + '" data-total="' + p.total + '"/>'
      );
    });

    // 横轴日期标签：首、中、尾，避免拥挤
    var labelIdx = points.length <= 7 ? points.map(function (p, idx) { return idx; }) : [0, Math.floor(last / 2), last];
    labelIdx.forEach(function (idx) {
      var anchor = idx === 0 ? 'start' : idx === last ? 'end' : 'middle';
      parts.push(
        '<text x="' + x(idx).toFixed(1) + '" y="' + (T + h + 24) + '" text-anchor="' + anchor + '" class="chart-axis">' + shortDate(points[idx].key) + '</text>'
      );
    });

    parts.push('</svg>');
    return parts.join('');
  }

  function setText(el, text) {
    if (el) el.textContent = text;
  }

  function render() {
    var store = root.AIStore;
    if (!store) return null;
    var data = series();

    var empty = document.querySelector('[data-role="chart-empty"]');
    var canvas = document.querySelector('[data-role="chart-canvas"]');
    var caption = document.querySelector('[data-role="chart-caption"]');
    var statDays = document.querySelector('[data-role="stat-days"]');
    var statTotal = document.querySelector('[data-role="stat-total"]');
    var statAverage = document.querySelector('[data-role="stat-average"]');

    if (!data) {
      if (empty) empty.hidden = false;
      if (canvas) {
        canvas.hidden = true;
        canvas.innerHTML = '';
      }
      if (caption) caption.hidden = true;
      setText(statDays, '0');
      setText(statTotal, '0');
      setText(statAverage, '0');
      return null;
    }

    if (canvas) {
      canvas.innerHTML = buildSvg(data.points);
      canvas.hidden = false;
    }
    if (empty) empty.hidden = true;
    if (caption) {
      caption.hidden = false;
      caption.textContent =
        '统计区间：' + data.firstDay + ' 至 ' + data.lastDay + ' · 累计 ' + data.total + ' 题（按首次显示答案的时间计）';
    }
    setText(statDays, String(data.daysActive));
    setText(statTotal, String(data.total));
    var avg = data.total / Math.max(data.daysActive, 1);
    setText(statAverage, avg === Math.floor(avg) ? String(avg) : avg.toFixed(1));
    return data;
  }

  root.AIChart = {
    series: series,
    buildSvg: buildSvg,
    render: render
  };
})(typeof window !== 'undefined' ? window : globalThis);
