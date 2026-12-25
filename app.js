/* AquaTruth landing page: navigation, reveals, counters, the 3D hero, the postcode lookup and the charts.
   Every number drawn here comes from the facts block the build script writes into the page. */
(function () {
  'use strict';
  var reduced = window.aquaReducedMotion ? window.aquaReducedMotion() : false;
  if (reduced) document.documentElement.classList.add('no-motion');
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var int = function (n) { return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ','); };
  var money = function (n) { return n >= 1e6 ? '$' + (n / 1e6).toFixed(2).replace(/(\.\d\d[1-9])0+$|\.?0+$/, '$1') + 'M' : '$' + int(n); };
  var FACTS = null;
  var factsEl = $('#facts');
  if (factsEl) { try { FACTS = JSON.parse(factsEl.textContent); } catch (e) { FACTS = null; } }

  /* ---------- navigation ---------- */
  var nav = $('#nav'), bar = $('#progressBar'), menuBtn = $('#menuBtn');
  function onScroll() {
    var y = window.scrollY || window.pageYOffset;
    if (nav) nav.classList.toggle('scrolled', y > 24);
    if (bar) { var h = document.documentElement.scrollHeight - window.innerHeight; bar.style.width = (h > 0 ? Math.min(100, 100 * y / h) : 0) + '%'; }
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
  if (menuBtn && nav) menuBtn.addEventListener('click', function () { nav.classList.toggle('open'); nav.classList.toggle('scrolled', nav.classList.contains('open') || window.scrollY > 24); });
  $$('.nav nav a').forEach(function (a) { a.addEventListener('click', function () { if (nav) nav.classList.remove('open'); }); });
  var links = {};
  $$('.nav nav a[href^="#"]').forEach(function (a) { links[a.getAttribute('href').slice(1)] = a; });
  if ('IntersectionObserver' in window && Object.keys(links).length) {
    var active = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { Object.keys(links).forEach(function (k) { links[k].classList.toggle('active', k === en.target.id); }); } });
    }, { rootMargin: '-45% 0px -50% 0px' });
    Object.keys(links).forEach(function (k) { var s = document.getElementById(k); if (s) active.observe(s); });
  }

  /* ---------- reveals, counters, bars ---------- */
  var countUp = function (el) {
    var target = parseFloat(el.getAttribute('data-count')), dec = parseInt(el.getAttribute('data-dec') || '0', 10), prefix = el.getAttribute('data-prefix') || '';
    if (reduced) { el.textContent = prefix + (dec ? target.toFixed(dec) : int(target)); return; }
    var t0 = null, dur = 1500;
    var step = function (ts) {
      if (!t0) t0 = ts;
      var k = Math.min(1, (ts - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      el.textContent = prefix + (dec ? (target * e).toFixed(dec) : int(target * e));
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };
  var done = new WeakSet();
  var show = function (el) {
    if (done.has(el)) return;
    done.add(el);
    el.classList.add('in');
    $$('[data-count]', el).concat(el.hasAttribute('data-count') ? [el] : []).forEach(countUp);
    $$('.bar-row, .imp-row', el).forEach(function (r) { r.classList.add('done'); });
    $$('.chart', el).forEach(function (c) { c.classList.add('ready'); });
    if (el.matches('.bar-row, .imp-row')) el.classList.add('done');
  };
  if ('IntersectionObserver' in window && !reduced) {
    var io = new IntersectionObserver(function (entries) { entries.forEach(function (en) { if (en.isIntersecting) { show(en.target); io.unobserve(en.target); } }); }, { threshold: 0.2, rootMargin: '0px 0px -6% 0px' });
    $$('.reveal').concat($$('.bar-row, .imp-row').filter(function (r) { return !r.closest('.reveal'); })).forEach(function (el) { io.observe(el); });
  } else {
    $$('.reveal').forEach(function (el) { el.classList.add('in'); });
    $$('.bar-row, .imp-row').forEach(function (r) { r.classList.add('done'); });
    $$('.chart').forEach(function (c) { c.classList.add('ready'); });
    $$('[data-count]').forEach(countUp);
  }
  $$('.reveal').forEach(function (el, i) { if (el.parentNode && !el.style.getPropertyValue('--d')) el.style.setProperty('--d', (Math.min(i % 6, 4) * 0.08) + 's'); });

  /* ---------- 3D hero ---------- */
  var heroCanvas = $('#heroCanvas');
  if (heroCanvas && window.THREE && window.AquaScene) {
    var startHero = function () {
      try {
        var scene = new window.AquaScene(heroCanvas, { interactive: false, shiftX: 9 });
        scene.load().then(function (s) {
          var n = $('#heroMapped');
          if (n) n.textContent = int(s.mapped);
        }).catch(function () { heroCanvas.classList.add('failed'); });
      } catch (e) { heroCanvas.classList.add('failed'); }
    };
    if ('IntersectionObserver' in window) {
      var lazy = new IntersectionObserver(function (entries) { if (entries[0].isIntersecting) { lazy.disconnect(); startHero(); } }, { rootMargin: '300px' });
      lazy.observe(heroCanvas);
    } else startHero();
  } else if (heroCanvas) heroCanvas.classList.add('failed');

  /* ---------- postcode lookup ---------- */
  var zipForm = $('#zipForm'), zipInput = $('#zipInput'), zipOut = $('#zipOut'), zips = null, systems = null;
  function loadJson(url, cache) { if (window[cache]) return Promise.resolve(window[cache]); return fetch(url).then(function (r) { return r.json(); }).then(function (d) { window[cache] = d; return d; }); }
  function findSystems(q) {
    q = (q || '').trim();
    var byZip = /^\d{5}$/.test(q);
    return loadJson('data/systems.json', '_aqSystems').then(function (d) {
      systems = d.rows;
      if (byZip) return loadJson('data/zips.json', '_aqZips').then(function (z) { return (z[q] || []).map(function (i) { return systems[i]; }); });
      var low = q.toLowerCase();
      return systems.filter(function (r) { return r[1].toLowerCase().indexOf(low) >= 0; }).slice(0, 40);
    });
  }
  function renderList(rows, q) {
    if (!zipOut) return;
    if (!rows.length) { zipOut.innerHTML = '<li class="empty">No water system in the public record matches "' + q.replace(/</g, '&lt;') + '". Try a postcode or part of a system name.</li>'; return; }
    rows.sort(function (a, b) { return (b[8] - a[8]) || (b[7] - a[7]); });
    zipOut.innerHTML = rows.slice(0, 12).map(function (r) {
      var i = systems.indexOf(r);
      return '<li><a href="demo.html?i=' + i + '"><span>' + r[1].replace(/</g, '&lt;') + '<small>' + r[2] + ' · ' + (r[3] === 'L' ? 'serves more than 10,000' : 'serves 10,000 or fewer') + ' · band: ' + ['High', 'Moderate', 'Low', 'Very low'][r[12]] + '</small></span><span class="tag ' + (r[8] ? 'tag-flag' : 'tag-clear') + '">' + (r[8] ? 'above 4.0' : 'none above') + '</span></a></li>';
    }).join('');
  }
  if (zipForm) {
    zipForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var q = zipInput.value;
      zipOut.innerHTML = '<li class="empty">Searching the public record…</li>';
      findSystems(q).then(function (rows) { renderList(rows, q); }).catch(function () { zipOut.innerHTML = '<li class="empty">The data file could not be loaded. Please try again.</li>'; });
    });
    $$('.chip').forEach(function (b) { b.addEventListener('click', function () { zipInput.value = b.getAttribute('data-zip'); zipForm.dispatchEvent(new Event('submit', { cancelable: true })); }); });
  }

  /* ---------- financial chart ---------- */
  var NS = 'http://www.w3.org/2000/svg';
  function svg(tag, attrs, parent, text) {
    var el = document.createElementNS(NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { el.setAttribute(k, attrs[k]); });
    if (text != null) el.textContent = text;
    if (parent) parent.appendChild(el);
    return el;
  }
  function drawChart(svgEl, scenario) {
    var f = FACTS && FACTS.financial, sc = f && f.scenarios[scenario];
    if (!svgEl || !sc) return;
    svgEl.innerHTML = '';
    var W = 760, H = 360, L = 58, R = 16, T = 44, B = 44, pw = W - L - R, ph = H - T - B;
    var max = 1.12 * Math.max.apply(null, sc.revenue.concat(sc.cost, sc.breakeven));
    var x = function (i) { return L + pw * (i + 0.5) / f.years.length; };
    var y = function (v) { return T + ph * (1 - v / max); };
    var bw = pw / f.years.length * 0.46;
    for (var g = 0; g <= 4; g++) {
      var v = max * g / 4;
      svg('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), class: 'grid' }, svgEl);
      svg('text', { x: L - 8, y: y(v) + 4, 'text-anchor': 'end' }, svgEl, money(v));
    }
    svg('line', { x1: L, x2: W - R, y1: y(0), y2: y(0), class: 'axis' }, svgEl);
    f.years.forEach(function (yr, i) {
      svg('rect', { x: x(i) - bw / 2, y: y(sc.revenue[i]), width: bw, height: y(0) - y(sc.revenue[i]), class: 'rev', rx: 3 }, svgEl);
      svg('text', { x: x(i), y: T + ph + 24, 'text-anchor': 'middle' }, svgEl, yr);
      svg('text', { x: x(i), y: y(sc.revenue[i]) - 7, 'text-anchor': 'middle', class: 'lbl' }, svgEl, money(sc.revenue[i]));
    });
    var path = function (arr) { return arr.map(function (v, i) { return (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1); }).join(' '); };
    svg('path', { d: path(sc.cost), fill: 'none', stroke: '#9fb3c1', 'stroke-width': 2, 'stroke-dasharray': '5 5' }, svgEl);
    svg('path', { d: path(sc.breakeven), class: 'be' }, svgEl);
    sc.breakeven.forEach(function (v, i) { svg('circle', { cx: x(i), cy: y(v), r: 4.5, class: 'be-dot' }, svgEl); });
    var lx = W - 300;
    [['rect', { x: lx, y: 12, width: 12, height: 12, rx: 2, fill: '#2cc4be' }, 'Revenue'],
     ['line', { x1: lx + 118, x2: lx + 140, y1: 18, y2: 18, stroke: '#9fb3c1', 'stroke-width': 2, 'stroke-dasharray': '5 5' }, 'Total cost'],
     ['line', { x1: lx + 236, x2: lx + 258, y1: 18, y2: 18, stroke: '#f2a33a', 'stroke-width': 2.4 }, 'Break-even']].forEach(function (it) {
      svg(it[0], it[1], svgEl); svg('text', { x: it[0] === 'rect' ? lx + 18 : lx + (it[2] === 'Total cost' ? 146 : 264), y: 22 }, svgEl, it[2]);
    });
    svgEl.classList.add('ready');
  }
  var finChart = $('#finChart');
  if (finChart && FACTS) {
    drawChart(finChart, 'base');
    $$('.toggle [data-scenario]').forEach(function (b) {
      b.addEventListener('click', function () {
        $$('.toggle [data-scenario]').forEach(function (o) { o.setAttribute('aria-pressed', o === b ? 'true' : 'false'); });
        drawChart(finChart, b.getAttribute('data-scenario'));
        $$('.fact[data-base]').forEach(function (el) { el.textContent = el.getAttribute(b.getAttribute('data-scenario') === 'base' ? 'data-base' : 'data-delayed'); });
      });
    });
  }

  /* ---------- importance bars ---------- */
  if (FACTS && FACTS.importance) {
    var imp = $('#importance');
    if (imp) {
      var top = FACTS.importance;
      imp.innerHTML = top.map(function (it) {
        return '<div class="imp-row"><span>' + it[0] + '</span><div class="imp-track"><div class="imp-fill" style="--w:' + Math.round(100 * it[1] / top[0][1]) + '%"></div></div><span class="num">' + Math.round(100 * it[1]) + '%</span></div>';
      }).join('');
    }
  }
})();
