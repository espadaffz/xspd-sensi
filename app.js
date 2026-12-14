/* XSPD SENSI GENERATOR — app logic (vanilla JS, no tracking, no network calls except loading local files). */
(function () {
  'use strict';

  /* =========================================================
   * CONFIG — edit ranges here (all inclusive, in-game 0–200)
   * ========================================================= */
  var RANGES = {
    HIGH: { general: [170, 200], redDot: [165, 200], scope2x: [155, 195], scope4x: [145, 190], sniper: [70, 120], freeLook: [130, 190] },
    MID:  { general: [120, 165], redDot: [115, 160], scope2x: [105, 150], scope4x: [95, 145],  sniper: [50, 90],  freeLook: [90, 140] },
    LOW:  { general: [70, 115],  redDot: [65, 110],  scope2x: [60, 105],  scope4x: [55, 100],  sniper: [30, 65],  freeLook: [60, 100] }
  };

  var DPI = {
    ios:     { max: 120,  LOW: [70, 90],   MID: [90, 105],  HIGH: [105, 120],
               note: 'iOS has no DPI setting — value shown for reference.' },
    android: { max: 1440, LOW: [400, 560], MID: [560, 800], HIGH: [800, 1440],
               note: 'Developer options → Smallest width.' }
  };

  /* Device tier → how far all sensi values are shifted down (random amount in [min, max]). */
  var TIER_SHIFT = { low: [1, 5], mid: [0, 2], high: [0, 0] };

  var FIELDS = [
    { key: 'general',  label: 'GENERAL' },
    { key: 'redDot',   label: 'RED DOT' },
    { key: 'scope2x',  label: '2X SCOPE' },
    { key: 'scope4x',  label: '4X SCOPE' },
    { key: 'sniper',   label: 'SNIPER SCOPE' },
    { key: 'freeLook', label: 'FREE LOOK' }
  ];
  /* Must stay in descending order: General ≥ Red Dot ≥ 2x ≥ 4x ≥ Sniper. */
  var ORDERED = ['general', 'redDot', 'scope2x', 'scope4x', 'sniper'];
  var MAX_SENSI = 200;

  /* =========================================================
   * CORE (pure functions, also used by tests)
   * ========================================================= */
  function getCrypto() {
    var c = (typeof globalThis !== 'undefined' && globalThis.crypto) ||
            (typeof self !== 'undefined' && self.crypto);
    if (!c || typeof c.getRandomValues !== 'function') throw new Error('crypto.getRandomValues unavailable');
    return c;
  }

  /* Uniform integer in [min, max] using crypto.getRandomValues with rejection sampling (no modulo bias). */
  function randInt(min, max) {
    min = Math.ceil(min); max = Math.floor(max);
    if (max <= min) return min;
    var range = max - min + 1;
    var limit = Math.floor(0x100000000 / range) * range;
    var buf = new Uint32Array(1);
    var c = getCrypto();
    do { c.getRandomValues(buf); } while (buf[0] >= limit);
    return min + (buf[0] % range);
  }

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  function isAndroid(brand) { return brand !== 'iPhone'; }

  function isOrdered(set) {
    for (var i = 1; i < ORDERED.length; i++) {
      if (set[ORDERED[i]] > set[ORDERED[i - 1]]) return false;
    }
    return true;
  }

  function drawSensi(level) {
    var r = RANGES[level], set = {}, i, tries = 0;
    do {
      for (i = 0; i < FIELDS.length; i++) set[FIELDS[i].key] = randInt(r[FIELDS[i].key][0], r[FIELDS[i].key][1]);
      tries++;
    } while (!isOrdered(set) && tries < 60);
    if (!isOrdered(set)) {
      /* Fallback: cap each value by the one above it (always inside its range with the default ranges). */
      for (i = 1; i < ORDERED.length; i++) {
        var k = ORDERED[i], rr = r[k];
        set[k] = randInt(rr[0], Math.max(rr[0], Math.min(rr[1], set[ORDERED[i - 1]])));
        if (set[k] > set[ORDERED[i - 1]]) set[k] = set[ORDERED[i - 1]];
      }
    }
    return set;
  }

  function sameSet(a, b) {
    if (!a || !b) return false;
    for (var i = 0; i < FIELDS.length; i++) if (a[FIELDS[i].key] !== b[FIELDS[i].key]) return false;
    return a.dpi === b.dpi;
  }

  /**
   * generate({ brand, tier, level }, previous) → { general, redDot, scope2x, scope4x, sniper, freeLook, dpi, shift }
   * Never returns a set identical to `previous`.
   */
  function generate(opts, previous) {
    var level = opts.level, tier = opts.tier || 'mid';
    if (!RANGES[level]) throw new Error('Unknown level: ' + level);
    var dpiCfg = isAndroid(opts.brand) ? DPI.android : DPI.ios;
    var shiftRange = TIER_SHIFT[tier] || [0, 0];
    var out, guard = 0;
    do {
      out = drawSensi(level);
      /* One shift for every value keeps the General ≥ … ≥ Sniper order intact. */
      var shift = randInt(shiftRange[0], shiftRange[1]);
      for (var i = 0; i < FIELDS.length; i++) {
        out[FIELDS[i].key] = clamp(out[FIELDS[i].key] - shift, 0, MAX_SENSI);
      }
      out.shift = shift;
      out.dpi = clamp(randInt(dpiCfg[level][0], dpiCfg[level][1]), 0, dpiCfg.max);
      guard++;
    } while (sameSet(out, previous) && guard < 100);
    return out;
  }

  var Core = {
    RANGES: RANGES, DPI: DPI, TIER_SHIFT: TIER_SHIFT, FIELDS: FIELDS, ORDERED: ORDERED,
    randInt: randInt, generate: generate, isOrdered: isOrdered, sameSet: sameSet, isAndroid: isAndroid
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = Core;
  if (typeof window !== 'undefined') window.XSPD = Core;
  if (typeof document === 'undefined') return;

  /* =========================================================
   * UI
   * ========================================================= */
  var $ = function (id) { return document.getElementById(id); };
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var state = { devices: null, brand: null, model: null, tier: null, level: null, last: null, busy: false };
  var els = {
    brandGroup: $('brandGroup'), modelPanel: $('modelPanel'), modelList: $('modelList'), modelSearch: $('modelSearch'),
    modelEmpty: $('modelEmpty'), modelCount: $('modelCount'), sensiGroup: $('sensiGroup'),
    generateBtn: $('generateBtn'), generateHint: $('generateHint'),
    results: $('results'), resultsTitle: $('resultsTitle'), resultsBody: $('resultsBody'), rows: $('rows'),
    dpiVal: $('dpiVal'), dpiNote: $('dpiNote'), againBtn: $('againBtn'), copyBtn: $('copyBtn'), toast: $('toast')
  };

  function safeStorage(op, key, val) {
    try {
      if (op === 'get') return window.localStorage.getItem(key);
      window.localStorage.setItem(key, val);
    } catch (e) { /* private mode / storage disabled */ }
    return null;
  }

  /* ---------- radio-group helper (click + arrow keys) ---------- */
  function setChecked(group, selector, target) {
    var items = group.querySelectorAll(selector);
    for (var i = 0; i < items.length; i++) {
      var on = items[i] === target;
      items[i].setAttribute('aria-checked', on ? 'true' : 'false');
      items[i].tabIndex = on ? 0 : -1;
    }
  }
  function initRovingTabIndex(group, selector) {
    var items = group.querySelectorAll(selector);
    var hasChecked = group.querySelector(selector + '[aria-checked="true"]');
    for (var i = 0; i < items.length; i++) items[i].tabIndex = (hasChecked ? items[i] === hasChecked : i === 0) ? 0 : -1;
  }
  function arrowNav(group, selector) {
    group.addEventListener('keydown', function (e) {
      var keys = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
      if (!(e.key in keys)) return;
      var items = Array.prototype.slice.call(group.querySelectorAll(selector));
      var idx = items.indexOf(document.activeElement);
      if (idx < 0) return;
      e.preventDefault();
      var next = items[(idx + keys[e.key] + items.length) % items.length];
      next.focus();
      next.click();
    });
  }

  /* ---------- Step 1: brand ---------- */
  els.brandGroup.addEventListener('click', function (e) {
    var btn = e.target.closest('.brand');
    if (!btn) return;
    var brand = btn.getAttribute('data-brand');
    setChecked(els.brandGroup, '.brand', btn);
    if (state.brand !== brand) {
      state.brand = brand;
      state.model = null; state.tier = null;
      els.modelSearch.value = '';
      renderModels();
      els.modelPanel.hidden = false;
      els.modelPanel.style.animation = 'none';
      void els.modelPanel.offsetWidth;
      els.modelPanel.style.animation = '';
    }
    update();
  });
  arrowNav(els.brandGroup, '.brand');
  initRovingTabIndex(els.brandGroup, '.brand');

  /* ---------- Step 2: model ---------- */
  function getModels(brand) {
    var list = (state.devices && state.devices[brand]) || [];
    return list.filter(function (m) { return m && typeof m.name === 'string'; });
  }

  function normalize(s) { return s.toLowerCase().replace(/[^a-z0-9+]/g, ''); }

  function renderModels() {
    var all = getModels(state.brand);
    var q = normalize(els.modelSearch.value || '');
    var list = q ? all.filter(function (m) { return normalize(m.name).indexOf(q) !== -1; }) : all;
    var frag = document.createDocumentFragment();
    list.forEach(function (m) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'model';
      b.setAttribute('role', 'radio');
      b.setAttribute('data-name', m.name);
      b.setAttribute('data-tier', m.tier || 'mid');
      var on = state.model === m.name;
      b.setAttribute('aria-checked', on ? 'true' : 'false');
      b.textContent = m.name;
      frag.appendChild(b);
    });
    els.modelList.textContent = '';
    els.modelList.appendChild(frag);
    initRovingTabIndex(els.modelList, '.model');
    els.modelEmpty.hidden = list.length > 0;
    els.modelCount.textContent = q ? list.length + ' / ' + all.length : all.length + ' models';
  }

  els.modelSearch.addEventListener('input', renderModels);
  els.modelSearch.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') {
      e.preventDefault();
      var first = els.modelList.querySelector('.model');
      if (first) { first.click(); first.focus(); }
    }
  });
  els.modelList.addEventListener('click', function (e) {
    var btn = e.target.closest('.model');
    if (!btn) return;
    setChecked(els.modelList, '.model', btn);
    state.model = btn.getAttribute('data-name');
    state.tier = btn.getAttribute('data-tier');
    update();
  });
  arrowNav(els.modelList, '.model');

  /* ---------- Step 3: sensi ---------- */
  els.sensiGroup.addEventListener('click', function (e) {
    var btn = e.target.closest('.seg');
    if (!btn) return;
    setChecked(els.sensiGroup, '.seg', btn);
    state.level = btn.getAttribute('data-sensi');
    update();
  });
  arrowNav(els.sensiGroup, '.seg');
  initRovingTabIndex(els.sensiGroup, '.seg');

  /* ---------- state → UI ---------- */
  function update() {
    var done = [!!state.brand, !!state.model, !!state.level];
    var steps = document.querySelectorAll('.step');
    var firstOpen = done.indexOf(false);
    for (var i = 0; i < steps.length; i++) {
      steps[i].classList.toggle('is-done', done[i]);
      steps[i].classList.toggle('is-active', i === firstOpen);
    }
    var ready = done[0] && done[1] && done[2];
    els.generateBtn.disabled = !ready || state.busy;
    if (ready) els.generateHint.textContent = state.brand + ' · ' + state.model + ' · ' + state.level;
    else if (!done[0]) els.generateHint.textContent = 'Complete all 3 steps to generate.';
    else if (!done[1]) els.generateHint.textContent = 'Pick your ' + state.brand + ' model.';
    else els.generateHint.textContent = 'Choose a sensi level.';
  }

  /* ---------- results ---------- */
  function buildRows() {
    if (els.rows.children.length) return;
    FIELDS.forEach(function (f) {
      var li = document.createElement('li');
      li.className = 'row';
      li.innerHTML = '<span class="row-label"></span><span class="row-val" data-k="' + f.key + '">0</span>' +
        '<span class="bar" aria-hidden="true"><i data-k="' + f.key + '"></i></span>';
      li.querySelector('.row-label').textContent = f.label;
      els.rows.appendChild(li);
    });
  }

  function countUp(el, to, duration) {
    if (reduceMotion || duration <= 0) { el.textContent = String(to); return; }
    var start = null;
    function step(ts) {
      if (start === null) start = ts;
      var p = Math.min(1, (ts - start) / duration);
      var eased = 1 - Math.pow(1 - p, 3);
      el.textContent = String(Math.round(to * eased));
      if (p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  function animateBar(el, pct, duration) {
    if (reduceMotion) { el.style.transition = 'none'; el.style.width = pct + '%'; return; }
    el.style.transition = 'none';
    el.style.width = '0%';
    void el.offsetWidth;
    el.style.transition = 'width ' + duration + 'ms cubic-bezier(.2,.8,.2,1)';
    el.style.width = pct + '%';
  }

  function renderTitle() {
    els.resultsTitle.textContent = '';
    var parts = [state.brand, state.model];
    parts.forEach(function (p) {
      els.resultsTitle.appendChild(document.createTextNode(p));
      var dot = document.createElement('span'); dot.className = 'dot'; dot.textContent = ' · ';
      els.resultsTitle.appendChild(dot);
    });
    var lvl = document.createElement('span'); lvl.className = 'lvl'; lvl.textContent = state.level;
    els.resultsTitle.appendChild(lvl);
  }

  function runGenerate() {
    if (state.busy || !state.brand || !state.model || !state.level) return;
    state.busy = true;
    update();
    els.againBtn.disabled = true;

    var result = generate({ brand: state.brand, tier: state.tier, level: state.level }, state.last);
    state.last = result;

    buildRows();
    renderTitle();
    var firstShow = els.results.hidden;
    els.results.hidden = false;
    els.resultsBody.classList.add('is-generating');
    els.resultsBody.setAttribute('aria-busy', 'true');
    els.dpiNote.textContent = isAndroid(state.brand) ? DPI.android.note : DPI.ios.note;

    if (firstShow || !isInView(els.results)) {
      els.results.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
    }

    var scanTime = reduceMotion ? 0 : 700;
    setTimeout(function () {
      els.resultsBody.classList.remove('is-generating');
      els.resultsBody.setAttribute('aria-busy', 'false');
      var dur = 900;
      FIELDS.forEach(function (f) {
        countUp(els.rows.querySelector('.row-val[data-k="' + f.key + '"]'), result[f.key], dur);
        animateBar(els.rows.querySelector('.bar i[data-k="' + f.key + '"]'), (result[f.key] / MAX_SENSI) * 100, dur);
      });
      countUp(els.dpiVal, result.dpi, dur);
      setTimeout(function () {
        state.busy = false;
        els.againBtn.disabled = false;
        update();
      }, reduceMotion ? 0 : 250);
    }, scanTime);
  }

  function isInView(el) {
    var r = el.getBoundingClientRect();
    return r.top >= 0 && r.top < (window.innerHeight || 0) * 0.6;
  }

  els.generateBtn.addEventListener('click', runGenerate);
  els.againBtn.addEventListener('click', runGenerate);

  /* ---------- copy ---------- */
  function resultText() {
    var r = state.last;
    if (!r) return '';
    var lines = ['XSPD SENSI GENERATOR', state.brand + ' · ' + state.model + ' · ' + state.level, ''];
    FIELDS.forEach(function (f) { lines.push(f.label + ': ' + r[f.key]); });
    lines.push('DPI: ' + r.dpi + (isAndroid(state.brand) ? ' (Developer options → Smallest width)' : ' (reference only, iOS has no DPI setting)'));
    return lines.join('\n');
  }

  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed'; ta.style.top = '-1000px'; ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, text.length);
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    document.body.removeChild(ta);
    return ok;
  }

  els.copyBtn.addEventListener('click', function () {
    var text = resultText();
    if (!text) return;
    var done = function (ok) { toast(ok ? 'Copied' : 'Copy failed'); };
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(fallbackCopy(text)); });
    } else {
      done(fallbackCopy(text));
    }
  });

  var toastTimer = null;
  function toast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { els.toast.classList.remove('show'); }, 1600);
  }

  /* ---------- iOS "Add to Home Screen" hint ---------- */
  (function iosHint() {
    var HINT_KEY = 'xspd.iosHintDismissed';
    var ua = navigator.userAgent || '';
    var isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    var isSafari = isIOS && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS|GSA/.test(ua);
    var standalone = window.navigator.standalone === true ||
      (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
    if (!isSafari || standalone || safeStorage('get', HINT_KEY) === '1') return;
    var hint = $('iosHint');
    hint.hidden = false;
    $('iosHintClose').addEventListener('click', function () {
      hint.hidden = true;
      safeStorage('set', HINT_KEY, '1');
    });
  })();

  /* ---------- load device data ---------- */
  function loadDevices() {
    return fetch('data/devices.json', { cache: 'no-cache' })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (data) {
        var clean = {};
        Object.keys(data).forEach(function (k) { if (k.charAt(0) !== '_' && Array.isArray(data[k])) clean[k] = data[k]; });
        state.devices = clean;
        if (state.brand) renderModels();
      })
      .catch(function () {
        els.generateHint.textContent = 'Could not load the model list. Check your connection and reload.';
      });
  }
  loadDevices();
  update();

  /* ---------- service worker ---------- */
  if ('serviceWorker' in navigator && window.isSecureContext) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js', { scope: './' }).catch(function () { /* offline support unavailable */ });
    });
  }
})();
