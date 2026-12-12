// Holds a library to the shared case file: the plain JavaScript one by default, or the one whose file is given
// (the TypeScript library's build, from its npm test).
//   node plans/stick-figure/javascript/test.js [library.js]
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { makeCases } = require('../cases/make-cases.js');

const library = path.resolve(process.argv[2] || path.join(__dirname, 'stickfigure.js'));
const F = require(library);
const expected = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'cases', 'figure-cases.json'), 'utf8'));
const TOL = expected.tolerance;

/** Paths where the two differ by more than the tolerance. */
function differences(e, a, where) {
  if (Array.isArray(e)) {
    if (!Array.isArray(a) || a.length !== e.length) { return [where + ' length']; }
    return e.flatMap((x, i) => differences(x, a[i], where + '[' + i + ']'));
  }
  if (e !== null && typeof e === 'object') {
    if (a === null || typeof a !== 'object') { return [where + ': ' + JSON.stringify(e) + ' vs ' + a]; }
    return Object.keys(e).flatMap((k) => differences(e[k], a[k], where + '.' + k));
  }
  if (typeof e === 'number' && typeof a === 'number') {
    return Math.abs(e - a) <= TOL ? [] : [where + ': ' + e + ' vs ' + a];
  }
  return e === a ? [] : [where + ': ' + JSON.stringify(e) + ' vs ' + JSON.stringify(a)];
}

const actual = JSON.parse(JSON.stringify(makeCases(F)));
let failed = 0;
for (const part of ['styles', 'algorithms', 'viewBox', 'bodies', 'stride', 'gaits', 'clock', 'poses', 'drawings', 'grounds']) {
  const found = differences(expected[part], actual[part], part);
  const count = Array.isArray(expected[part]) ? ' (' + expected[part].length + ')' : '';
  if (found.length) {
    failed++;
    console.log('FAIL ' + part + count + ': ' + found.length + ' differences, first ' + found.slice(0, 3).join('; '));
  } else {
    console.log('ok   ' + part + count);
  }
}

const model = new F.FigureModel({ algorithm: 'flatcurves', proportions: F.proportionPreset('human').proportions });
const frames = [];
for (let i = 0; i < 8; i++) { frames.push(model.pointsAt(12, i / 8, 0.1)); }
for (const style of F.STYLES) {
  const still = F.figureSvg(frames[0], style, { heightPx: 64, groundGradient: 0.1 });
  const moving = F.animatedFigureSvg(frames, style, 0.7, { heightPx: 64 });
  for (const svg of [still, moving]) {
    assert.ok(/^<\?xml [^>]*\?>\n<svg /.test(svg) && svg.trimEnd().endsWith('</svg>'), style.id + ' SVG');
  }
}
const animation = new F.FigureAnimation(model, { speedKmh: 12 });
assert.strictEqual(animation.loopFrames(6).length, 6, 'loop frames');
console.log('ok   svg and animation');

// Climbing covers the ground at the speed, as walking does, so the change of gait keeps the figure's pace.
for (const preset of F.PROPORTION_PRESETS) {
  const climber = new F.FigureModel({ proportions: preset.proportions });
  const steep = Math.tan(80 * Math.PI / 180);
  for (const kmh of [0, 0.5, 1, 3, 5, 7.5, 11, 16, 24]) {
    const climbing = climber.stridesPerSecond(kmh, steep) * climber.strideLength(kmh, steep);
    const walking = climber.stridesPerSecond(kmh) * climber.strideLength(kmh);
    assert.ok(climber.climbs(steep) && Math.abs(climbing - walking) < 1e-12 && Math.abs(walking - kmh / 3.6 / F.HEIGHT_M) < 1e-12,
      preset.id + ' at ' + kmh + ' km/h climbs at ' + climbing + ', walks at ' + walking);
  }
}
console.log('ok   climbing keeps the walking pace');

// A leg never jumps between close stride positions, whatever the foot slide: the largest move of a knee, ankle
// or toe in a thousandth of a stride stays far below a jump's.
let jumps = 0;
for (const algorithm of F.ALGORITHMS.map((a) => a.id)) {
  for (const footSlide of [0.5, 0.8, 1.2, 1.5]) {
    const sliding = new F.FigureModel({ algorithm, proportions: F.proportionPreset('human').proportions,
      tuning: { bend: 1.4, fullestBendKmh: 12, maxLeanDeg: 20.5, footSlide } });
    for (const kmh of [3.5, 6, 9, 12, 17]) {
      let previous = null, largest = 0;
      for (let i = 0; i <= 1000; i++) {
        const legs = sliding.pointsAt(kmh, i / 1000).legs.flatMap((l) => [l.knee, l.ankle, l.toe]);
        if (previous) {
          legs.forEach((p, j) => { largest = Math.max(largest, Math.hypot(p.x - previous[j].x, p.y - previous[j].y)); });
        }
        previous = legs;
      }
      if (largest > 0.05) {
        jumps++;
        console.log('FAIL ' + algorithm + ' at ' + kmh + ' km/h, foot slide ' + footSlide + ': a leg moves ' + largest.toFixed(3) + ' in a thousandth of a stride');
      }
    }
  }
}
if (jumps) { failed++; } else { console.log('ok   legs move smoothly with the foot slide'); }

if (failed) { process.exit(1); }
