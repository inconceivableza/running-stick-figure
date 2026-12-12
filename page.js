/* The controls of the stick figure page: everything drawn comes from the StickFigure library
 * (javascript/stickfigure.js). */
(function () {
  'use strict';

  var F = window.StickFigure;
  var SVG = 'http://www.w3.org/2000/svg';
  var STORE = 'stick-figure-setup';
  var KEPT = ['algorithm', 'style', 'colour', 'bend', 'walkRun', 'topKmh', 'defaultPosition', 'kmh', 'proportions', 'ratios', 'maxLean', 'gradient',
    'footSlide', 'customColour', 'theme', 'standingArmBend', 'undulating', 'steep', 'walkClimb'];
  var THEMES = ['light', 'dark', 'system'];
  var RATIOS = [
    { key: 'head', name: 'Head', min: 8, max: 36 },
    { key: 'neck', name: 'Neck', min: 0, max: 8 },
    { key: 'upperArm', name: 'Upper arm', min: 8, max: 26 },
    { key: 'forearm', name: 'Lower arm', min: 8, max: 26 },
    { key: 'trunk', name: 'Torso', min: 18, max: 40 },
    { key: 'thigh', name: 'Upper leg', min: 14, max: 34 },
    { key: 'shank', name: 'Lower leg', min: 14, max: 34 },
    { key: 'foot', name: 'Feet', min: 6, max: 18 }
  ];
  var CUSTOM = { id: 'custom', name: 'Custom', note: 'Set by the sliders below.' };
  var STAGE = { x: -0.8, y: -1.14, w: 1.6, h: 1.36 };   // room below for the ground's slope
  var TEXT_SIZES = [14, 16, 18, 22, 28];
  var BIG_SIZES = [32, 48, 72, 120];
  var LADDER = [0, 3.5, 5, 6.5, 8, 9.5, 11, 12.5, 14.5, 17, 20, 24];
  var CYCLE_STEPS = 4;      // steps taken going from one pace of the ladder to the next
  var CYCLE_LEGS = 2 * (LADDER.length - 1);
  var STRIP = 12;

  var DEFAULTS = { algorithm: 'flatcurves', style: 'finedepth', proportions: 'human' };
  var state = {
    algorithm: DEFAULTS.algorithm, style: DEFAULTS.style, colour: 'text', customColour: '#DE9121', theme: 'dark', standingArmBend: 10,
    bend: 1.4, walkRun: 7.5, topKmh: 12, walkClimb: 70, defaultPosition: 0.44, footSlide: 1,
    kmh: 11, position: 0.44, rate: 1, playing: false, ground: true,
    cycling: false, cycleSteps: 0,   // steps along the ladder's way up and back down
    proportions: DEFAULTS.proportions, ratios: copyRatios(presetOf(DEFAULTS.proportions).proportions), maxLean: 20.5, gradient: 0,
    undulating: false,      // the gradient wanders on its own while the figure moves
    steep: false,           // the gradient's slider goes from 90 degrees down to 90 degrees up, not 20% either way
    manual: null            // a pose set by hand on the joint sliders, or null
  };

  try {
    var saved = JSON.parse(window.localStorage.getItem(STORE) || '{}');
    KEPT.forEach(function (k) { if (saved[k] != null && typeof saved[k] === typeof state[k]) { state[k] = saved[k]; } });
    if (!F.PROPORTION_KEYS.every(function (k) { return typeof state.ratios[k] === 'number'; })) {
      state.ratios = copyRatios(presetOf(DEFAULTS.proportions).proportions);
      state.proportions = DEFAULTS.proportions;
    }
    if (state.proportions !== 'custom' && !presetOf(state.proportions)) { state.proportions = matchingPreset(state.ratios); }
    if (!F.ALGORITHMS.some(function (a) { return a.id === state.algorithm; })) { state.algorithm = DEFAULTS.algorithm; }
    if (!F.STYLES.some(function (st) { return st.id === state.style; })) { state.style = DEFAULTS.style; }
    if (state.colour === 'amber') { state.colour = 'custom'; state.customColour = '#DE9121'; }
    if (['text', 'custom'].indexOf(state.colour) < 0) { state.colour = 'text'; }
    if (!/^#[0-9a-fA-F]{6}$/.test(state.customColour)) { state.customColour = '#DE9121'; }
    if (THEMES.indexOf(state.theme) < 0) { state.theme = 'dark'; }
    state.position = state.defaultPosition;
  } catch (e) { /* a browser that keeps nothing still shows the page */ }

  function copyRatios(r) {
    var out = {};
    F.PROPORTION_KEYS.forEach(function (k) { out[k] = r[k]; });
    return out;
  }
  function presetOf(id) {
    return F.proportionPreset(id) || null;
  }
  // The preset the sliders' lengths are, or custom.
  function matchingPreset(r) {
    for (var i = 0; i < F.PROPORTION_PRESETS.length; i++) {
      var pr = F.PROPORTION_PRESETS[i].proportions;
      if (F.PROPORTION_KEYS.every(function (k) { return Math.abs(pr[k] - r[k]) < 1e-9; })) { return F.PROPORTION_PRESETS[i].id; }
    }
    return 'custom';
  }
  function $(id) { return document.getElementById(id); }

  // The speed at a number of steps along the cycle: up the ladder from standing to the sprint, then back
  // down, easing from each pace into the next.
  function cycleSpeed(steps) {
    var total = CYCLE_LEGS * CYCLE_STEPS;
    var u = steps - Math.floor(steps / total) * total;
    var leg = Math.floor(u / CYCLE_STEPS), t = (u - leg * CYCLE_STEPS) / CYCLE_STEPS;
    var n = LADDER.length - 1;
    var from = leg < n ? leg : 2 * n - leg, to = leg < n ? leg + 1 : 2 * n - leg - 1;
    var eased = t * t * (3 - 2 * t);
    return LADDER[from] + (LADDER[to] - LADDER[from]) * eased;
  }
  // Steps along the cycle to the ladder's pace nearest a speed, on the way up.
  function cycleStepsAt(kmh) {
    var best = 0;
    LADDER.forEach(function (k, i) { if (Math.abs(k - kmh) < Math.abs(LADDER[best] - kmh)) { best = i; } });
    return best * CYCLE_STEPS;
  }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) { e.className = cls; }
    if (text != null) { e.textContent = text; }
    return e;
  }
  function figureSvg(px) {
    var s = document.createElementNS(SVG, 'svg');
    s.setAttribute('viewBox', F.viewBoxAttribute());
    s.setAttribute('width', (px * F.VIEW_BOX.width).toFixed(2));
    s.setAttribute('height', (px * F.VIEW_BOX.height).toFixed(2));
    s.setAttribute('aria-hidden', 'true');
    return s;
  }
  function wrap(x) { return x - Math.floor(x); }
  function pace(kmh) {
    if (kmh < 0.5) { return 'Standing'; }
    var s = Math.round(3600 / kmh);
    return Math.floor(s / 60) + ':' + (s % 60 < 10 ? '0' : '') + (s % 60) + '/km';
  }
  function percent(x) { return Math.round(x * 100) + '%'; }

  // The gradient is kept in percent; with Steep gradients its slider is in degrees, up to a wall.
  var DEG = Math.PI / 180;
  function slopeDeg() { return Math.atan(state.gradient / 100) / DEG; }
  function setSlopeDeg(deg) { state.gradient = 100 * Math.tan(Math.max(-90, Math.min(90, deg)) * DEG); }

  // ---- What each small figure shows ----

  var views = [];           // { svg, px, algorithm?, style?, proportions?, kmh?, position?, byHand? }
  // The figure a view shows: the setup, with the view's own algorithm or proportions if it has them.
  function modelOf(view) {
    var preset = view.proportions && presetOf(view.proportions);
    return new F.FigureModel({
      algorithm: view.algorithm || state.algorithm,
      proportions: preset ? preset.proportions : state.ratios,
      tuning: { bend: state.bend, walkRunKmh: state.walkRun, fullestBendKmh: state.topKmh, maxLeanDeg: state.maxLean, footSlide: state.footSlide,
        standingArmBendDeg: state.standingArmBend, walkClimbDeg: state.walkClimb }
    });
  }
  function poseOf(view, model) {
    if (state.manual && view.byHand) { return state.manual; }
    return (model || modelOf(view)).pose(view.kmh == null ? state.kmh : view.kmh,
      view.position == null ? state.position : view.position, state.gradient / 100);
  }
  function pointsOf(view) {
    var model = modelOf(view);
    return model.points(poseOf(view, model), state.gradient / 100);
  }
  function markup(points, styleId, px) {
    return F.figureSvgMarkup(F.drawFigure(points, F.styleById(styleId), px));
  }
  function draw(view) {
    view.svg.innerHTML = markup(pointsOf(view), view.style || state.style, view.px);
  }
  function addView(svg, px, extra) {
    var v = { svg: svg, px: px };
    Object.keys(extra || {}).forEach(function (k) { v[k] = extra[k]; });
    views.push(v);
    return v;
  }

  // ---- The stage ----

  var stage = $('stage');
  stage.setAttribute('viewBox', [STAGE.x, STAGE.y, STAGE.w, STAGE.h].join(' '));

  // The ground through (0, 0) at the gradient, with marks a stride's share apart along it, hanging below it.
  function drawStage() {
    var px = (stage.clientWidth || 400) / STAGE.w;
    var g = state.gradient / 100, model = modelOf({});
    var len = model.strideLength(state.kmh, g);
    var gap = len > 0.01 ? len / Math.max(1, Math.round(len / 0.25)) : 0.25;
    var shift = state.ground && !state.manual ? (state.position * len) % gap : 0;
    var c = Math.cos(Math.atan(g)), s = Math.sin(Math.atan(g));
    var reach = Math.sqrt(STAGE.w * STAGE.w + STAGE.h * STAGE.h);   // along the slope from (0, 0) past the stage
    function at(along) { return (along * c).toFixed(3) + ' ' + (-along * s).toFixed(3); }
    var marks = 'M' + at(-reach) + 'L' + at(reach);
    var tick = ' l' + (0.035 * s).toFixed(4) + ' ' + (0.035 * c).toFixed(4);
    for (var along = Math.ceil((shift - reach) / gap) * gap - shift; along <= reach; along += gap) {
      marks += 'M' + at(along) + tick;
    }
    stage.innerHTML = '<path class="ground" fill="none" stroke-width="0.006" d="' + marks + '"/>' +
      markup(state.manual ? model.points(state.manual, g) : model.points(poseOf({}, model), g), state.style, px);
  }

  // ---- Radio cards ----

  var cards = [];
  function buildCards(container, list, key) {
    list.forEach(function (item) {
      var label = el('label', 'card');
      var name = el('span', 'name');
      var input = el('input');
      input.type = 'radio'; input.name = key; input.value = item.id;
      name.appendChild(input);
      name.appendChild(document.createTextNode(' ' + item.name));
      var thumb = el('span', 'thumb fig');
      var svg = figureSvg(72);
      thumb.appendChild(svg);
      label.appendChild(name); label.appendChild(thumb); label.appendChild(el('span', 'note', item.note));
      container.appendChild(label);
      input.addEventListener('change', function () {
        state[key] = item.id;
        if (item.proportions) { state.ratios = copyRatios(item.proportions); }
        changed();
      });
      var extra = { byHand: key !== 'algorithm' };
      extra[key] = item.id;
      addView(svg, 72, extra);
      cards.push({ label: label, input: input, key: key, id: item.id });
    });
  }
  buildCards($('algorithms'), F.ALGORITHMS, 'algorithm');
  buildCards($('styles'), F.STYLES, 'style');
  buildCards($('proportions'), F.PROPORTION_PRESETS.concat([CUSTOM]), 'proportions');

  // ---- Segment lengths ----

  var ratioInputs = [];
  RATIOS.forEach(function (r) {
    var cell = el('div', 'ratio');
    var id = 'ratio-' + r.key;
    var label = el('label', null, r.name);
    label.htmlFor = id;
    var input = el('input'), out = el('output');
    input.type = 'range'; input.id = id; input.min = r.min; input.max = r.max; input.step = 0.5;
    out.htmlFor = id;
    input.addEventListener('input', function () {
      state.ratios[r.key] = Number(input.value);
      state.proportions = matchingPreset(state.ratios);
      changed();
    });
    cell.appendChild(label); cell.appendChild(input); cell.appendChild(out);
    $('ratios').appendChild(cell);
    ratioInputs.push({ ratio: r, input: input, out: out });
  });

  // ---- Sizes ----

  var paceTexts = [];
  [['dark', "On the app's dark ground"], ['light', 'On a light ground']].forEach(function (sw) {
    var box = el('div', 'swatch ' + sw[0]);
    box.appendChild(el('h3', null, sw[1]));
    TEXT_SIZES.forEach(function (size) {
      var row = el('div', 'sample fig');
      row.style.fontSize = size + 'px';
      var px = 1.25 * size / F.VIEW_BOX.height;
      var svg = figureSvg(px);
      row.appendChild(svg);
      var p = el('span', 'pace');
      paceTexts.push(p);
      row.appendChild(p);
      row.appendChild(el('span', 'rest', 'Finish 11:42'));
      row.appendChild(el('span', 'size', size + ' px'));
      box.appendChild(row);
      addView(svg, px, { byHand: true });
    });
    var bigs = el('div', 'bigs fig');
    BIG_SIZES.forEach(function (size) {
      var fig = el('figure');
      var svg = figureSvg(size);
      fig.appendChild(svg);
      fig.appendChild(el('figcaption', null, size + ' px'));
      bigs.appendChild(fig);
      addView(svg, size, { byHand: true });
    });
    box.appendChild(bigs);
    $('swatches').appendChild(box);
  });

  // ---- Paces ----

  var ladderCells = [];
  LADDER.forEach(function (kmh) {
    var cell = el('button', 'cell fig');
    cell.type = 'button';
    var pair = el('span', 'pair');
    var big = figureSvg(56), small = figureSvg(19);
    pair.appendChild(big); pair.appendChild(small);
    cell.appendChild(pair);
    cell.appendChild(el('span', 'label', pace(kmh)));
    cell.appendChild(el('span', 'sub', kmh < 0.5 ? '0km/h' : kmh + 'km/h'));
    cell.addEventListener('click', function () { state.kmh = kmh; state.cycling = false; state.manual = null; changed(); });
    $('ladder').appendChild(cell);
    addView(big, 56, { kmh: kmh });
    addView(small, 19, { kmh: kmh });
    ladderCells.push({ cell: cell, kmh: kmh });
  });

  // ---- One stride ----

  var stripCells = [];
  for (var k = 0; k < STRIP; k++) {
    (function (position) {
      var cell = el('button', 'cell fig');
      cell.type = 'button';
      var svg = figureSvg(56);
      cell.appendChild(svg);
      cell.appendChild(el('span', 'label', percent(position)));
      cell.addEventListener('click', function () {
        state.position = position; state.playing = false; state.manual = null; changed();
      });
      $('strip').appendChild(cell);
      addView(svg, 56, { position: position });
      stripCells.push({ cell: cell, position: position });
    })(k / STRIP);
  }

  // ---- Joints ----

  var jointInputs = [];
  (function () {
    var box = $('joints');
    box.appendChild(el('span', 'head', ''));
    box.appendChild(el('span', 'head', 'Near side'));
    box.appendChild(el('span', 'head', 'Far side'));
    F.JOINTS.forEach(function (j) {
      box.appendChild(el('span', 'name', j.name));
      [0, 1].forEach(function (side) {
        var cell = el('span', 'cellj');
        if (!j.sided && side === 1) { box.appendChild(cell); return; }
        var input = el('input'), out = el('output');
        input.type = 'range'; input.min = j.min; input.max = j.max; input.step = j.unit === 'heights' ? 0.002 : 1;
        input.setAttribute('aria-label', j.name + (j.sided ? (side ? ', far side' : ', near side') : ''));
        input.addEventListener('input', function () {
          if (!state.manual) { state.manual = F.copyPose(poseOf({})); }
          state.playing = false;
          if (j.sided) { state.manual[j.key][side] = Number(input.value); } else { state.manual[j.key] = Number(input.value); }
          changed();
        });
        cell.appendChild(input); cell.appendChild(out);
        box.appendChild(cell);
        jointInputs.push({ joint: j, side: j.sided ? side : null, input: input, out: out });
      });
    });
  })();

  // ---- Controls ----

  var speed = $('speed'), position = $('position'), bend = $('bend'), top = $('top');

  $('play').addEventListener('click', function () { state.playing = true; state.manual = null; changed(); });
  $('pause').addEventListener('click', function () { state.playing = false; changed(); });
  $('cycle').addEventListener('click', function () {
    state.cycling = !state.cycling;
    if (state.cycling) {
      state.cycleSteps = cycleStepsAt(state.kmh);
      state.kmh = cycleSpeed(state.cycleSteps);
      state.playing = true;
      state.manual = null;
    }
    changed();
  });
  $('stop').addEventListener('click', function () {
    state.playing = false; state.cycling = false; state.manual = null; state.position = state.defaultPosition; changed();
  });
  speed.addEventListener('input', function () {
    state.kmh = Number(speed.value); state.cycling = false; state.manual = null; changed();
  });
  position.addEventListener('input', function () {
    state.position = Math.min(Number(position.value), 0.9999); state.playing = false; state.manual = null; changed();
  });
  bend.addEventListener('input', function () { state.bend = Number(bend.value); changed(); });
  top.addEventListener('input', function () { state.topKmh = Number(top.value); changed(); });
  $('walkRun').addEventListener('input', function () { state.walkRun = Number($('walkRun').value); changed(); });
  $('walkClimb').addEventListener('input', function () { state.walkClimb = Number($('walkClimb').value); changed(); });
  $('lean').addEventListener('input', function () { state.maxLean = Number($('lean').value); changed(); });
  $('armBend').addEventListener('input', function () { state.standingArmBend = Number($('armBend').value); changed(); });
  $('slide').addEventListener('input', function () { state.footSlide = Number($('slide').value); changed(); });
  $('gradient').addEventListener('input', function () {
    if (state.steep) { setSlopeDeg(Number($('gradient').value)); } else { state.gradient = Number($('gradient').value); }
    restartHill();
    changed();
  });
  $('undulating').addEventListener('change', function () {
    state.undulating = $('undulating').checked;
    if (!state.undulating) { roundGradient(); }
    restartHill();
    changed();
  });
  $('steep').addEventListener('change', function () {
    state.steep = $('steep').checked;
    if (!state.steep) { state.gradient = Math.max(-20, Math.min(20, state.gradient)); }
    roundGradient();
    restartHill();
    changed();
  });
  function roundGradient() {
    if (state.steep) { setSlopeDeg(Math.round(slopeDeg())); } else { state.gradient = Math.round(state.gradient); }
  }

  // The undulating ground: a random walk drawn back towards level (an Ornstein-Uhlenbeck process) that the
  // gradient follows at no more than HILL_RATE percent a second, or with Steep gradients HILL_RATE degrees a
  // second. Within 20% either way the walk's spread is set so that, after that limit, the gradient is at the
  // steepest up or down about a tenth of the time. With Steep gradients a slower walk is stretched to the
  // slope: in a fifth of the time it is steeper than 30 degrees up or down, and in a fiftieth it is a wall.
  var HILL_RATE = 1;          // percent of gradient, or degrees, a second
  var HILL_TIME = 30;         // seconds for the walk to lose most of where it was
  var HILL_SPREAD = 1.32;     // the walk's standard deviation, in steepest gradients over 1.645
  var STEEP_TIME = 120;       // seconds for the steep walk to lose most of where it was
  var STEEP_AT_30 = 1.44;     // the steep walk, in standard deviations, where the slope is 30 degrees
  var STEEP_AT_90 = 1.73;     // and where it is 90, past which it stays a wall
  var hill = { toward: 0 };
  function steepOfWalk(x) {
    var a = Math.abs(x);
    var deg = a <= STEEP_AT_30 ? 30 * a / STEEP_AT_30 : Math.min(90, 30 + 60 * (a - STEEP_AT_30) / (STEEP_AT_90 - STEEP_AT_30));
    return x < 0 ? -deg : deg;
  }
  function walkOfSteep(deg) {
    var a = Math.abs(deg);
    var x = a <= 30 ? STEEP_AT_30 * a / 30 : STEEP_AT_30 + (STEEP_AT_90 - STEEP_AT_30) * (a - 30) / 60;
    return deg < 0 ? -x : x;
  }
  function restartHill() { hill.toward = state.steep ? walkOfSteep(slopeDeg()) : state.gradient; }
  restartHill();
  function gaussian() {
    var u = 1 - Math.random();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * Math.random());
  }
  function undulate(dt) {
    var step = HILL_RATE * dt;
    if (state.steep) {
      var hold = Math.exp(-dt / STEEP_TIME);
      hill.toward = hill.toward * hold + Math.sqrt(1 - hold * hold) * gaussian();
      var now = slopeDeg();
      setSlopeDeg(now + Math.max(-step, Math.min(step, steepOfWalk(hill.toward) - now)));
      return;
    }
    var keep = Math.exp(-dt / HILL_TIME), sd = HILL_SPREAD * 20 / 1.645;
    hill.toward = hill.toward * keep + sd * Math.sqrt(1 - keep * keep) * gaussian();
    var target = Math.min(20, Math.max(-20, hill.toward));
    state.gradient += Math.max(-step, Math.min(step, target - state.gradient));
  }
  $('ground').addEventListener('change', function () { state.ground = $('ground').checked; changed(); });
  $('setDefault').addEventListener('click', function () { state.defaultPosition = state.position; changed(); });
  $('follow').addEventListener('click', function () { state.manual = null; changed(); });
  Array.prototype.forEach.call(document.querySelectorAll('input[name="rate"]'), function (r) {
    r.addEventListener('change', function () { state.rate = Number(r.value); });
  });
  Array.prototype.forEach.call(document.querySelectorAll('input[name="colour"]'), function (r) {
    r.addEventListener('change', function () { state.colour = r.value; changed(); });
  });
  $('customColour').addEventListener('input', function () {
    state.customColour = $('customColour').value; changed();
  });

  // Each label's note opens and closes on its icon; one is open at a time, and a tap elsewhere or
  // Escape closes it.
  var tipToggles = Array.prototype.slice.call(document.querySelectorAll('.tip-toggle'));
  function showTip(toggle, show) {
    toggle.setAttribute('aria-expanded', String(show));
    $(toggle.getAttribute('aria-controls')).hidden = !show;
  }
  tipToggles.forEach(function (t) {
    t.addEventListener('click', function (e) {
      e.stopPropagation();
      var show = t.getAttribute('aria-expanded') !== 'true';
      tipToggles.forEach(function (other) { showTip(other, other === t && show); });
    });
  });
  document.addEventListener('click', function (e) {
    if (!e.target.closest('.tip')) { tipToggles.forEach(function (t) { showTip(t, false); }); }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { tipToggles.forEach(function (t) { showTip(t, false); }); }
  });
  Array.prototype.forEach.call(document.querySelectorAll('input[name="theme"]'), function (r) {
    r.addEventListener('change', function () { state.theme = r.value; changed(); });
  });
  var lightSystem = window.matchMedia ? window.matchMedia('(prefers-color-scheme: light)') : null;
  if (lightSystem && lightSystem.addEventListener) {
    lightSystem.addEventListener('change', function () { if (state.theme === 'system') { changed(true); } });
  }
  // The page's theme as shown: the system's when the choice is system.
  function shownTheme() {
    if (state.theme !== 'system') { return state.theme; }
    return lightSystem && lightSystem.matches ? 'light' : 'dark';
  }
  // The Save menu is brought into view when it opens, scrolling the left column if it must.
  $('save').addEventListener('toggle', function () {
    if ($('save').open) { $('save').querySelector('.save-panel').scrollIntoView({ block: 'nearest' }); }
  });
  $('copy').addEventListener('click', function () {
    var box = $('setup');
    function done(ok) { $('copied').textContent = ok ? 'Copied.' : 'Select the text and copy it.'; }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(box.value).then(function () { done(true); }, function () { box.select(); done(false); });
    } else {
      box.select();
      done(false);
    }
  });
  document.addEventListener('keydown', function (e) {
    var tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'button' || e.metaKey || e.ctrlKey || e.altKey) { return; }
    if (e.key === ' ') {
      e.preventDefault();
      state.playing = !state.playing;
      if (state.playing) { state.manual = null; }
      changed();
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      state.playing = false; state.manual = null;
      state.position = wrap(state.position + (e.key === 'ArrowRight' ? 1 : -1) / 48);
      changed();
    }
  });

  // ---- Saving a file ----

  var E = window.StickFigureFiles;
  var SAVE_FRAMES = 24;

  function chosen(name) {
    var r = document.querySelector('input[name="' + name + '"]:checked');
    return r ? r.value : '';
  }
  // The figure's colours in a file: the light swatch's on a light background, the dark swatch's on a dark
  // one, and with no background those of the page as shown.
  function saveColours(background) {
    var light = background ? background === 'light' : shownTheme() === 'light';
    var text = light ? '#2B2118' : '#E8DCC8';
    var c = state.colour === 'custom' ? { main: state.customColour, accent: text } : { main: text, accent: state.customColour };
    c.outline = '#000';
    c.background = background ? (light ? '#FAF8F4' : '#0A0A0A') : null;
    return c;
  }
  function pointsAt(positionInStride, byHand) {
    var view = { position: positionInStride, byHand: byHand };
    if (state.manual && byHand) { return modelOf(view).points(state.manual, state.gradient / 100); }
    return pointsOf(view);
  }
  function saveName(ext) {
    var speedPart = state.kmh < 0.5 ? 'standing' : state.kmh.toFixed(1).replace('.', '_') + 'kmh';
    return 'stick-figure-' + state.style + '-' + speedPart + '.' + ext;
  }

  $('saveGo').addEventListener('click', function () {
    var format = chosen('saveFormat');
    var style = F.styleById(state.style);
    var options = {
      heightPx: Number($('saveHeight').value),
      colours: saveColours(chosen('saveBackground')),
      groundGradient: $('saveGround').checked ? state.gradient / 100 : null
    };
    var status = $('saveStatus');
    status.textContent = 'Saving...';
    var frames = [], durationS = 0;
    if (format === 'anim-svg' || format === 'apng') {
      for (var i = 0; i < SAVE_FRAMES; i++) { frames.push(pointsAt(wrap(state.position + i / SAVE_FRAMES), false)); }
      durationS = 1 / (modelOf({}).stridesPerSecond(state.kmh, state.gradient / 100) * state.rate);
    }
    var done = function () { status.textContent = 'Saved.'; };
    var failed = function (e) { status.textContent = 'Not saved: ' + e.message; };
    if (format === 'svg') {
      E.download(F.figureSvg(pointsAt(state.position, true), style, options), 'image/svg+xml', saveName('svg'));
      done();
    } else if (format === 'png') {
      E.pngFromSvg(F.figureSvg(pointsAt(state.position, true), style, options)).then(function (png) {
        E.download(png, 'image/png', saveName('png'));
        done();
      }, failed);
    } else if (format === 'anim-svg') {
      E.download(F.animatedFigureSvg(frames, style, durationS, options), 'image/svg+xml', saveName('svg'));
      done();
    } else {
      Promise.all(frames.map(function (points) { return E.pngFromSvg(F.figureSvg(points, style, options)); }))
        .then(function (pngs) {
          E.download(F.assembleApng(pngs, 1000 * durationS / SAVE_FRAMES), 'image/apng', saveName('png'));
          done();
        }, failed);
    }
  });

  // ---- Showing the state ----

  function setupText() {
    var setup = {
      algorithm: state.algorithm,
      style: state.style,
      colour: state.colour,
      customColour: state.customColour,
      bend: Math.round(state.bend * 100) / 100,
      walkRunKmh: state.walkRun,
      runSprintKmh: state.topKmh,
      walkClimbDeg: state.walkClimb,
      maxForwardLeanDeg: state.maxLean,
      footSlide: state.footSlide,
      standingArmBendDeg: state.standingArmBend,
      steepGradients: state.steep,
      gradient: state.steep ? Math.round(slopeDeg() * 10) / 10 + '\u00B0' : Math.round(state.gradient * 10) / 10 + '%',
      undulating: state.undulating,
      defaultStridePosition: Math.round(state.defaultPosition * 1000) / 1000,
      proportions: state.proportions,
      segmentLengths: copyRatios(state.ratios)
    };
    if (state.manual) {
      var m = state.manual;
      var r = function (x) { return Math.round(x * 10) / 10; };
      setup.poseSetByHand = {
        ankle: m.ankle.map(r), knee: m.knee.map(r), hip: m.hip.map(r), neck: r(m.neck),
        shoulder: m.shoulder.map(r), elbow: m.elbow.map(r), lean: r(m.lean),
        lift: Math.round(m.lift * 1000) / 1000
      };
    }
    return JSON.stringify(setup, null, 2);
  }

  // Draws everything that follows the stride position.
  function drawMoving() {
    drawStage();
    views.forEach(draw);
    position.value = state.position;
    $('positionOut').textContent = percent(state.position);
    var pose = state.manual || poseOf({});
    jointInputs.forEach(function (ji) {
      var v = ji.side == null ? pose[ji.joint.key] : pose[ji.joint.key][ji.side];
      ji.input.value = v;
      ji.out.textContent = ji.joint.unit === 'heights' ? v.toFixed(3) : Math.round(v) + '°';
    });
    var nearest = Math.round(state.position * STRIP) % STRIP;
    stripCells.forEach(function (c, i) { c.cell.classList.toggle('chosen', i === nearest); });
  }

  // Shows a change of the setup or of a control, and keeps the choice unless told not to (a frame of the cycle).
  function changed(notKept) {
    document.body.setAttribute('data-colour', state.colour);
    document.body.style.setProperty('--custom', state.customColour);
    document.body.setAttribute('data-theme', shownTheme());
    $('customColour').value = state.customColour;
    Array.prototype.forEach.call(document.querySelectorAll('input[name="theme"]'), function (r) {
      r.checked = r.value === state.theme;
    });
    cards.forEach(function (c) {
      var on = state[c.key] === c.id;
      c.input.checked = on;
      c.label.classList.toggle('chosen', on);
    });
    Array.prototype.forEach.call(document.querySelectorAll('input[name="colour"]'), function (r) {
      r.checked = r.value === state.colour;
    });
    $('play').setAttribute('aria-pressed', String(state.playing));
    $('cycle').setAttribute('aria-pressed', String(state.cycling));
    $('pause').setAttribute('aria-pressed', String(!state.playing && !state.manual &&
      Math.abs(state.position - state.defaultPosition) > 0.0005));
    $('manual').hidden = !state.manual;

    speed.value = state.kmh;
    bend.value = state.bend;
    top.value = state.topKmh;
    var drawn = F.effectiveSpeed(state.kmh, state.topKmh, state.walkRun);
    $('speedOut').textContent = state.kmh < 0.5 ? 'Standing' : pace(state.kmh) + ' · ' + state.kmh.toFixed(1) + 'km/h';
    var climbing = modelOf({}).climbs(state.gradient / 100);
    var stretched = state.kmh >= 0.5 && !climbing && Math.abs(drawn - state.kmh) > 0.05;
    $('readoutPace').textContent = pace(state.kmh);
    $('readoutInfo').textContent = state.kmh < 0.5 ? '' : climbing ?
      (state.gradient > 0 ? 'Climb' : 'Climb down') + ' · ' + state.kmh.toFixed(1) + 'km/h · ' +
      Math.round(240 * modelOf({}).stridesPerSecond(state.kmh, state.gradient / 100)) + ' moves/min' :
      F.gaitName(drawn) + ' · ' + state.kmh.toFixed(1) + 'km/h · ' +
      Math.round(F.stepsPerMinute(state.kmh, state.walkRun)) + ' steps/min' + (stretched ? ' ·' : '');
    $('drawn').hidden = !stretched;
    $('drawnOut').textContent = 'As ' + drawn.toFixed(1) + 'km/h';
    if (!stretched) { showTip($('drawn').querySelector('.tip-toggle'), false); }
    $('bendOut').textContent = percent(state.bend);
    $('lean').value = state.maxLean;
    $('gradient').min = state.steep ? -90 : -20;
    $('gradient').max = state.steep ? 90 : 20;
    $('gradient').value = state.steep ? slopeDeg() : state.gradient;
    $('undulating').checked = state.undulating;
    $('steep').checked = state.steep;
    var shownGradient = Math.round(state.steep ? slopeDeg() : state.gradient);
    $('gradientOut').textContent = shownGradient === 0 ? 'Level' :
      (shownGradient > 0 ? '+' : '\u2212') + Math.abs(shownGradient) + (state.steep ? '\u00B0 ' : '% ') +
      (shownGradient > 0 ? 'uphill' : 'downhill');
    $('leanOut').textContent = state.maxLean + '\u00B0 at full speed';
    $('armBend').value = state.standingArmBend;
    $('armBendOut').textContent = state.standingArmBend + '\u00B0';
    $('slide').value = state.footSlide;
    $('slideOut').textContent = percent(state.footSlide);
    $('topOut').textContent = pace(state.topKmh) + ' · ' + state.topKmh + 'km/h';
    $('walkRun').value = state.walkRun;
    $('walkRunOut').textContent = pace(state.walkRun) + ' · ' + state.walkRun + 'km/h';
    $('walkClimb').value = state.walkClimb;
    $('walkClimbOut').textContent = state.walkClimb + '\u00B0 up or down';
    $('defaultOut').textContent = percent(state.defaultPosition);
    paceTexts.forEach(function (p) { p.textContent = pace(state.kmh); });

    var body = F.bodyFromProportions(state.ratios);
    var shares = { head: 2 * body.headRadius, neck: body.neck, upperArm: body.upperArm, forearm: body.forearm,
      trunk: body.trunk, thigh: body.thigh, shank: body.shank, foot: body.foot };
    ratioInputs.forEach(function (ri) {
      ri.input.value = state.ratios[ri.ratio.key];
      ri.out.textContent = (shares[ri.ratio.key] * 100).toFixed(1) + '%';
    });
    $('ratioSummary').textContent = 'The figure is ' + (1 / shares.head).toFixed(1) + ' heads tall; its legs are ' +
      Math.round((body.thigh + body.shank) * 100) + '% of its height and its arms reach ' +
      Math.round((body.upperArm + body.forearm) * 100) + '%.';

    var best = 0;
    ladderCells.forEach(function (c, i) {
      if (Math.abs(c.kmh - state.kmh) < Math.abs(ladderCells[best].kmh - state.kmh)) { best = i; }
    });
    ladderCells.forEach(function (c, i) { c.cell.classList.toggle('chosen', i === best); });

    if (notKept) { drawMoving(); return; }
    $('setup').value = setupText();
    $('copied').textContent = '';
    try {
      var keep = {};
      KEPT.forEach(function (k) { keep[k] = state[k]; });
      window.localStorage.setItem(STORE, JSON.stringify(keep));
    } catch (e) { /* nothing kept */ }
    drawMoving();
  }

  var last = null;
  function frame(now) {
    if (state.playing && last != null) {
      var dt = Math.min(0.1, (now - last) / 1000);
      state.position = wrap(state.position + dt * modelOf({}).stridesPerSecond(state.kmh, state.gradient / 100) * state.rate);
      if (state.undulating) { undulate(dt * state.rate); }
      if (state.cycling) {
        state.cycleSteps += dt * F.stepsPerMinute(state.kmh, state.walkRun) / 60 * state.rate;
        state.kmh = Math.round(cycleSpeed(state.cycleSteps) * 100) / 100;
        changed(true);
      } else if (state.undulating) {
        changed(true);
      } else {
        drawMoving();
      }
    }
    last = now;
    window.requestAnimationFrame(frame);
  }

  window.addEventListener('resize', drawStage);
  changed();
  window.requestAnimationFrame(frame);
})();
