/* AquaTruth demo: look up any of the 10,313 water systems in EPA's public record, read its PFOA and PFOS
   results, see where the screening model ranks it, and step through the three documents the software
   is being built to produce. The record and the score are real; documents two and three show planned
   contents and are marked as in development.

   Every piece of text from the data files goes in through textContent, never through an HTML string. */
(function () {
  'use strict';
  var reduced = window.aquaReducedMotion ? window.aquaReducedMotion() : false;
  if (reduced) document.documentElement.classList.add('no-motion');
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var int = function (n) { return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ','); };
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var date = function (d) { return d ? d.slice(6, 8) + ' ' + MONTHS[parseInt(d.slice(4, 6), 10) - 1] + ' ' + d.slice(0, 4) : ''; };
  var STATE_NAMES = { AL: 'Alabama', AK: 'Alaska', AR: 'Arkansas', AS: 'American Samoa', CA: 'California', CO: 'Colorado', CT: 'Connecticut', DC: 'District of Columbia', DE: 'Delaware', FL: 'Florida', GA: 'Georgia', GU: 'Guam', HI: 'Hawaii', IA: 'Iowa', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', MA: 'Massachusetts', MD: 'Maryland', ME: 'Maine', MI: 'Michigan', MN: 'Minnesota', MO: 'Missouri', MP: 'Northern Mariana Islands', MS: 'Mississippi', MT: 'Montana', NC: 'North Carolina', ND: 'North Dakota', NE: 'Nebraska', NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NV: 'Nevada', NY: 'New York', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania', PR: 'Puerto Rico', RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VA: 'Virginia', VI: 'U.S. Virgin Islands', VT: 'Vermont', WA: 'Washington', WI: 'Wisconsin', WV: 'West Virginia', WY: 'Wyoming' };
  var WATER = { GW: 'ground water', SW: 'surface water', GU: 'ground water under the direct influence of surface water', MX: 'a combination of surface water and ground water' };
  var BANDS = ['High', 'Moderate', 'Low', 'Very low'];
  var FACTS = null, rows = null, zips = null, meta = null, scene = null, samplesCache = {}, current = -1, timer = null, step = 1;
  try { FACTS = JSON.parse($('#facts').textContent); } catch (e) { FACTS = null; }

  /* ---------- small DOM builders ---------- */
  function el(tag, attrs) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'class') e.className = attrs[k];
      else if (k === 'text') e.textContent = attrs[k];
      else if (k === 'style') e.style.cssText = attrs[k];
      else e.setAttribute(k, attrs[k]);
    });
    return e;
  }
  function add(parent) { for (var i = 1; i < arguments.length; i++) if (arguments[i] != null) parent.appendChild(arguments[i]); return parent; }
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); return node; }
  function json(url) { return fetch(url).then(function (r) { return r.json(); }); }
  function tag(kind, text) { return el('span', { class: 'tag ' + kind, text: text }); }

  /* ---------- results list ---------- */
  function listMatches(q, state, flaggedOnly) {
    q = (q || '').trim().toLowerCase();
    var out;
    if (/^\d{5}$/.test(q)) out = (zips[q] || []).map(function (i) { return rows[i]; });
    else out = rows.filter(function (r) { return !q || r[1].toLowerCase().indexOf(q) >= 0; });
    if (state) out = out.filter(function (r) { return r[2] === state; });
    if (flaggedOnly) out = out.filter(function (r) { return r[8] === 1; });
    out.sort(function (a, b) { return (b[8] - a[8]) || (b[7] - a[7]); });
    return out;
  }

  function renderList(list) {
    var box = clear($('#results'));
    box.appendChild(el('li', { class: 'empty', text: int(list.length) + ' system' + (list.length === 1 ? '' : 's') + (list.length > 60 ? ' (first 60 shown)' : '') }));
    list.slice(0, 60).forEach(function (r) {
      var i = rows.indexOf(r);
      var li = el('li', { class: i === current ? 'sel' : '' });
      li.setAttribute('data-i', String(i));
      var left = el('span');
      left.appendChild(document.createTextNode(r[1]));
      left.appendChild(el('small', { text: STATE_NAMES[r[2]] + ' · ' + r[0] + ' · band ' + BANDS[r[12]] }));
      add(li, add(el('a', { href: '#i=' + i }), left, tag(r[8] ? 'tag-flag' : 'tag-clear', r[8] ? 'above 4.0' : 'none above')));
      box.appendChild(li);
    });
    $('#count').textContent = int(list.length);
  }

  function runSearch() {
    renderList(listMatches($('#q').value, $('#state').value, $('#flaggedOnly').checked));
  }

  /* ---------- detail panel ---------- */
  function resultLine(label, value, mark, flagged, text) {
    var track = el('div', { class: 'result-track' });
    var width = mark ? Math.min(100, 50 * Math.sqrt(Math.max(0, value) / 4)) : Math.min(100, 100 * value);
    var fill = el('em', { style: 'width:' + width.toFixed(1) + '%' });
    if (flagged) fill.className = 'flag';
    track.appendChild(fill);
    if (mark) track.appendChild(el('i'));
    return add(el('div', { class: 'result-line' }), el('span', { text: label }), track, el('b', { text: text || value.toFixed(mark ? 1 : 3) }));
  }
  var highest = function (v) { return v > 0 ? v.toFixed(1) + ' ng/L' : 'below the 4.0 ng/L reporting limit'; };

  function panel(title) { var p = el('div', { class: 'panel' }); p.appendChild(el('h3', { text: title })); return p; }
  function note(text) { return el('p', { class: 'demo-note', text: text }); }

  function kv(r) {
    var dl = el('dl', { class: 'kv' });
    [['System ID', r[0]], ['State', STATE_NAMES[r[2]]], ['Size class', r[3] === 'L' ? 'L, more than 10,000' : 'S, 10,000 or fewer'],
     ['Source water', WATER[r[4]]], ['Sampling record', int(r[9]) + ' results at ' + int(r[10]) + ' sample point' + (r[10] === 1 ? '' : 's') + ', ' + date(r[15]) + ' to ' + date(r[16])],
     ['Screening band', BANDS[r[12]]]].forEach(function (pair) { add(dl, el('dt', { text: pair[0] }), el('dd', { text: pair[1] })); });
    return dl;
  }

  function record(r) {
    var p = panel('Public monitoring record');
    p.appendChild(note('Highest PFOA and PFOS results in EPA\'s UCMR 5 data, in nanograms per litre. The white mark is the 4.0 ng/L limit; the bar ends at 16 ng/L on a square-root scale.'));
    p.appendChild(resultLine('PFOA', r[13], true, r[13] > 4, r[13] > 0 ? r[13].toFixed(1) : 'below 4.0'));
    p.appendChild(resultLine('PFOS', r[14], true, r[14] > 4, r[14] > 0 ? r[14].toFixed(1) : 'below 4.0'));
    var line = el('p', { style: 'margin:14px 0 0' });
    line.appendChild(tag(r[8] ? 'tag-flag' : 'tag-clear', r[8] ? 'At least one sample above 4.0 ng/L' : 'No sample above 4.0 ng/L'));
    p.appendChild(line);
    p.appendChild(el('p', { class: 'demo-note', style: 'margin-top:10px', text: meta.label + '.' }));
    return p;
  }

  function score(r) {
    var p = panel('Screening score');
    p.appendChild(resultLine('Score', r[7], false, r[8] === 1));
    var above = rows.filter(function (o) { return o[7] > r[7]; }).length;
    var pct = Math.round(1000 * (1 - above / rows.length)) / 10;
    p.appendChild(note('Higher than ' + pct + '% of all ' + int(rows.length) + ' systems. Band ' + BANDS[r[12]] +
      ': High is the top 2% of scores, Moderate the next 8%, Low the next 20%. The score ranks systems for a first phone call. It does not decide compliance.'));
    return p;
  }

  function cell(c) {
    if (!c) return '';
    return c.nd ? 'below ' + (c.mrl % 1 ? c.mrl.toFixed(2) : c.mrl.toFixed(1)) : c.v.toFixed(1);
  }

  function samples(r) {
    var box = clear($('#samples')), st = r[2], i = rows.indexOf(r);
    box.appendChild(note('Loading the record…'));
    var p = samplesCache[st] ? Promise.resolve(samplesCache[st]) : json('data/samples/' + st + '.json').then(function (d) { samplesCache[st] = d; return d; });
    p.then(function (d) {
      clear(box);
      var groups = {}, order = [];
      d.rows.forEach(function (x) {
        if (x[0] !== i) return;
        var k = x[2] + '|' + x[1];
        if (!groups[k]) { groups[k] = { date: x[2], point: d.points[x[1]][1], code: d.points[x[1]][0] }; order.push(k); }
        groups[k][x[3] === 0 ? 'pfoa' : 'pfos'] = x[5] === null ? { nd: true, mrl: x[6] } : { v: x[5] };
      });
      if (!order.length) { box.appendChild(note('No PFOA or PFOS results are published for this system in the UCMR 5 data.')); return; }
      var table = el('table'), head = el('thead'), hr = el('tr');
      ['Date', 'Sample point', 'PFOA ng/L', 'PFOS ng/L'].forEach(function (h) { hr.appendChild(el('th', { text: h })); });
      head.appendChild(hr); table.appendChild(head);
      var body = el('tbody');
      order.slice(0, 80).forEach(function (k) {
        var g = groups[k], hit = (g.pfoa && g.pfoa.v > 4) || (g.pfos && g.pfos.v > 4), tr = el('tr', { class: hit ? 'hit' : '' });
        var pt = el('td', { text: g.point }); pt.title = g.code;
        add(tr, el('td', { text: date(g.date) }), pt, el('td', { text: cell(g.pfoa), class: g.pfoa && g.pfoa.nd ? 'nd' : '' }), el('td', { text: cell(g.pfos), class: g.pfos && g.pfos.nd ? 'nd' : '' }));
        body.appendChild(tr);
      });
      table.appendChild(body);
      box.appendChild(add(el('div', { class: 'samples' }), table));
      if (order.length > 80) box.appendChild(note('First 80 of ' + order.length + ' sampling events.'));
      box.appendChild(note('Values in nanograms per litre. "Below" marks a result under the method\'s reporting limit, which is 4.0 ng/L for PFOA and PFOS throughout this data. Highlighted rows hold a result above 4.0 ng/L.'));
    }).catch(function () { clear(box); box.appendChild(note('The record could not be loaded.')); });
  }

  /* ---------- the three documents ---------- */
  function doc(n, r) {
    var e = FACTS.epa, box = el('div', { class: 'doc' }), ul = el('ul'), k = 0;
    var item = function (parts) {
      var li = el('li'); li.style.setProperty('--i', String(k++));
      (Array.isArray(parts) ? parts : [parts]).forEach(function (t) { li.appendChild(typeof t === 'string' ? document.createTextNode(t) : t); });
      return li;
    };
    var quote = function (text) { return el('q', { text: text }); };
    var strong = function (text) { return el('b', { text: text }); };
    var title = ['', '1. Monitoring credit file', '2. Compliance and treatment plan', '3. Funding application pack'];
    var people = r[3] === 'L' ? 'a retail population above 10,000' : 'a retail population of 10,000 or fewer';
    box.appendChild(el('h3', { text: title[n] }));
    if (n === 1) {
      add(ul, item([strong(r[1]), ' (' + r[0] + '), ' + STATE_NAMES[r[2]] + '. Size class ' + r[3] + ', ' + WATER[r[4]] + '.']),
        item(int(r[9]) + ' sample results at ' + int(r[10]) + ' sample point' + (r[10] === 1 ? '' : 's') + ', collected ' + date(r[15]) + ' to ' + date(r[16]) + '.'),
        item('Highest results: PFOA ' + highest(r[13]) + ', PFOS ' + highest(r[14]) + '.'),
        item('Assembled in the form the rule accepts for initial monitoring.'),
        item([quote(e.quote_credit), ' (EPA)']));
    } else if (n === 2) {
      add(ul, item('What the rule requires and when: initial monitoring by ' + e.initial_monitoring_by + ', solutions by ' + e.solutions_by + ' where the limits are exceeded.'),
        item(['How compliance is judged: ', quote(e.compliance_definition), ' (EPA)']),
        item('This system\'s own results attached: PFOA ' + highest(r[13]) + ', PFOS ' + highest(r[14]) + ', against limits of 4.0 ng/L.'),
        item([quote(e.quote_notification), ' (EPA)']),
        item(e.proposal_2026 + '.'));
    } else {
      add(ul, item('Need documentation drafted from the same monitoring file, in the form the programmes ask for.'),
        item('Drinking Water State Revolving Fund: ' + e.iija_dwsrf + ' under the Infrastructure Investment and Jobs Act.'),
        item('Emerging Contaminants in Small or Disadvantaged Communities grant programme: ' + e.iija_ecsdc + '.'),
        item('The system\'s results and size class carried over without retyping: ' + people + '.'),
        item([quote(e.quote_iija), ' (EPA)']));
    }
    box.appendChild(ul);
    var status = el('p', { style: 'margin:14px 0 0' });
    status.appendChild(tag('tag-build', 'In development'));
    box.appendChild(status);
    return box;
  }

  function setStep(n) {
    $$('.sim-steps button').forEach(function (b, k) { b.setAttribute('aria-selected', k === n - 1 ? 'true' : 'false'); });
    clear($('#doc')).appendChild(doc(n, rows[current]));
    $('#simBar').style.width = (100 * n / 3) + '%';
    step = n;
  }

  function stopPlay() { if (timer) { clearInterval(timer); timer = null; $('#play').textContent = 'Play all three'; } }

  /* a flagged system with a real sampling record, placed on the map: the first thing a visitor sees */
  function topExample() {
    return rows.map(function (r, i) { return [r[8] * r[7] * (r[9] > 40 && r[11] ? 1 : 0), i]; }).sort(function (a, b) { return b[0] - a[0]; })[0][1];
  }

  function show(i, focus) {
    current = i;
    var r = rows[i];
    stopPlay();
    $('#detail').hidden = false;
    $('#placeholder').hidden = true;
    $('#name').textContent = r[1];
    $('#sub').textContent = STATE_NAMES[r[2]] + ' · ' + r[0] + (r[11] ? '' : ' · not placed on the map');
    clear($('#kv')).appendChild(kv(r));
    clear($('#record')).appendChild(record(r));
    clear($('#score')).appendChild(score(r));
    samples(r);
    setStep(1);
    if (scene) scene.select(i, focus !== false);
    $$('#results li[data-i]').forEach(function (li) { li.classList.toggle('sel', Number(li.getAttribute('data-i')) === i); });
    if (history.replaceState) history.replaceState(null, '', '?i=' + i);
  }

  /* ---------- wiring ---------- */
  function init() {
    Promise.all([json('data/systems.json'), json('data/zips.json')]).then(function (res) {
      meta = res[0].meta; rows = res[0].rows; zips = res[1];
      $('#counts').textContent = int(rows.length) + ' water systems · ' + int(rows.filter(function (r) { return r[8]; }).length) + ' with a sample above 4.0 ng/L · ' + int(Object.keys(zips).length) + ' postcodes';
      var sel = $('#state'), counts = {};
      rows.forEach(function (r) { counts[r[2]] = (counts[r[2]] || 0) + 1; });
      Object.keys(counts).sort().forEach(function (s) { sel.appendChild(el('option', { value: s, text: STATE_NAMES[s] + ' (' + int(counts[s]) + ')' })); });
      $('#search').addEventListener('submit', function (e) { e.preventDefault(); runSearch(); });
      $('#state').addEventListener('change', function () { if (scene) scene.setState(this.value); runSearch(); });
      $('#flaggedOnly').addEventListener('change', runSearch);
      $('#results').addEventListener('click', function (e) {
        var a = e.target.closest('a[href^="#i="]');
        if (!a) return;
        e.preventDefault();
        show(Number(a.getAttribute('href').slice(3)), true);
      });
      $('#top').addEventListener('click', function () { show(topExample(), true); });
      $('#reset').addEventListener('click', function () { if (scene) scene.resetView(); });
      $('#play').addEventListener('click', function () {
        if (timer) { stopPlay(); return; }
        setStep(1);
        var n = 1;
        $('#play').textContent = 'Pause';
        timer = setInterval(function () { n += 1; if (n > 3) { stopPlay(); return; } setStep(n); }, reduced ? 900 : 2600);
      });
      $$('.sim-steps button').forEach(function (b, k) { b.addEventListener('click', function () { stopPlay(); setStep(k + 1); }); });

      var stage = $('#map'), tip = $('#tip');
      if (window.THREE && window.AquaScene) {
        scene = new window.AquaScene(stage, {
          interactive: true,
          onSelect: function (i) { show(i, false); },
          onHover: function (i, x, y) {
            if (i < 0 || current === i) { tip.style.display = 'none'; return; }
            var r = rows[i];
            clear(tip);
            tip.appendChild(el('b', { text: r[1] }));
            tip.appendChild(document.createTextNode(STATE_NAMES[r[2]] + ' · ' + (r[8] ? 'sample above 4.0 ng/L' : 'none above 4.0 ng/L')));
            tip.style.left = x + 'px'; tip.style.top = y + 'px'; tip.style.display = 'block';
          }
        });
        scene.load().then(function () { $('#mapped').textContent = int(scene.mapped); }).catch(function () { stage.classList.add('failed'); });
      } else stage.classList.add('failed');

      var m = /[?&]i=(\d+)/.exec(location.search), z = /[?&]zip=(\d{5})/.exec(location.search);
      runSearch();
      if (m && rows[Number(m[1])]) show(Number(m[1]), false);
      else if (z) { $('#q').value = z[1]; runSearch(); }
      else show(topExample(), false);
    }).catch(function () { $('#counts').textContent = 'The data files could not be loaded.'; });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
