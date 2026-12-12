// The answers every library is held to, worked out by a library. Run as a script it writes figure-cases.json
// from the plain JavaScript library, or from the library whose file is given:
//   node plans/stick-figure/cases/make-cases.js [library.js]
// The tests of the JavaScript and TypeScript libraries call makeCases on the library under test.
'use strict';

const fs = require('fs');
const path = require('path');

const SPEEDS = [0, 3, 6.5, 9.5, 14, 24];
const POSITIONS = [0, 0.13, 0.44, 0.71];
const GRADIENTS = [-0.15, 0, 0.2];
// Slopes of 50 and 80 degrees, and a wall: Math.tan(Math.PI / 2), the largest gradient a slope in degrees gives.
const STEEP_GRADIENTS = [Math.tan(50 * Math.PI / 180), Math.tan(80 * Math.PI / 180), -Math.tan(80 * Math.PI / 180), Math.tan(Math.PI / 2)];
const STEEP_ALGORITHMS = ['curves', 'flatcurves'];
const STEEP_SPEEDS = [0, 0.5, 3, 9.5, 24];
const SETUPS = [
  { proportions: 'standard', tuning: { bend: 1, walkRunKmh: 7.5, fullestBendKmh: 24, maxLeanDeg: null, footSlide: 1, standingArmBendDeg: 0, walkClimbDeg: 70 } },
  { proportions: 'human', tuning: { bend: 1.4, walkRunKmh: 7.5, fullestBendKmh: 12, maxLeanDeg: 20.5, footSlide: 1, standingArmBendDeg: 10, walkClimbDeg: 70 } },
  { proportions: 'athletic', tuning: { bend: 0.8, walkRunKmh: 8.5, fullestBendKmh: 18, maxLeanDeg: 8, footSlide: 1.35, standingArmBendDeg: 18, walkClimbDeg: 60 } },
  { proportions: 'icon', tuning: { bend: 1, walkRunKmh: 6.5, fullestBendKmh: 24, maxLeanDeg: null, footSlide: 0.7, standingArmBendDeg: 6, walkClimbDeg: 45 } }
];

function makeCases(F) {
  function points(p) {
    const pt = (q) => ({ x: q.x, y: q.y });
    return {
      hip: pt(p.hip), shoulder: pt(p.shoulder), neckTop: pt(p.neckTop), headCenter: pt(p.headCenter),
      headRadius: p.headRadius, headDirection: pt(p.headDirection),
      legs: p.legs.map((l) => ({ knee: pt(l.knee), ankle: pt(l.ankle), toe: pt(l.toe) })),
      arms: p.arms.map((a) => ({ elbow: pt(a.elbow), hand: pt(a.hand) }))
    };
  }

  const poses = [];
  const modelFor = (algorithm, setup) => new F.FigureModel({
    algorithm, proportions: F.proportionPreset(setup.proportions).proportions, tuning: setup.tuning
  });
  const addPoses = (algorithms, gradients, speeds) => {
    for (const algorithm of algorithms) for (const setup of SETUPS) {
      const model = modelFor(algorithm, setup);
      for (const gradient of gradients) for (const speedKmh of speeds) for (const stridePosition of POSITIONS) {
        const pose = model.pose(speedKmh, stridePosition, gradient);
        poses.push({
          algorithm, proportions: setup.proportions, tuning: setup.tuning, speedKmh, stridePosition, gradient,
          pose, points: points(model.points(pose, gradient))
        });
      }
    }
  };
  addPoses(F.ALGORITHMS.map((a) => a.id), GRADIENTS, SPEEDS);
  addPoses(STEEP_ALGORITHMS, STEEP_GRADIENTS, STEEP_SPEEDS);

  const drawings = [];
  const drawnPose = poses.findIndex((c) => c.algorithm === 'flatcurves' && c.proportions === 'human' && c.speedKmh === 14 &&
    c.stridePosition === 0.44 && c.gradient === 0.2);
  for (const style of F.STYLES) for (const pxPerHeight of [12, 200]) {
    const c = poses[drawnPose];
    const model = new F.FigureModel({ algorithm: c.algorithm, proportions: F.proportionPreset(c.proportions).proportions, tuning: c.tuning });
    drawings.push({ poseCase: drawnPose, style: style.id, pxPerHeight,
      drawing: F.drawFigure(model.points(c.pose, c.gradient), style, pxPerHeight) });
  }

  const stride = [0, 2, 5, 7.5, 9, 12, 16, 20, 24].map((speedKmh) => ({
    speedKmh, stepsPerMinute: F.stepsPerMinute(speedKmh), stridesPerSecond: F.stridesPerSecond(speedKmh),
    strideLength: F.strideLength(speedKmh), stanceShare: F.stanceShare(speedKmh / 3.6),
    effectiveSpeedAt12: F.effectiveSpeed(speedKmh, 12), gaitName: F.gaitName(speedKmh),
    stepsPerMinuteWalkRun9: F.stepsPerMinute(speedKmh, 9), effectiveSpeedAt12WalkRun9: F.effectiveSpeed(speedKmh, 12, 9),
    effectiveSpeedWalkRun6: F.effectiveSpeed(speedKmh, 24, 6)
  }));

  const gaits = [];
  for (const setup of SETUPS) {
    const model = modelFor('curves', setup);
    for (const gradient of [0, ...STEEP_GRADIENTS, -Math.tan(Math.PI / 2)]) for (const speedKmh of [0, 0.5, 3, 9.5, 20]) {
      gaits.push({ proportions: setup.proportions, tuning: setup.tuning, gradient, speedKmh, climbs: model.climbs(gradient),
        stridesPerSecond: model.stridesPerSecond(speedKmh, gradient), strideLength: model.strideLength(speedKmh, gradient) });
    }
  }

  const grounds = [Math.tan(50 * Math.PI / 180), Math.tan(Math.PI / 2), -Math.tan(80 * Math.PI / 180)].map((groundGradient) => {
    const c = poses[drawnPose];
    const model = modelFor(c.algorithm, SETUPS.find((s) => s.proportions === c.proportions));
    return { poseCase: drawnPose, style: F.STYLES[0].id, heightPx: 64, groundGradient,
      svg: F.figureSvg(model.points(c.pose, c.gradient), F.STYLES[0], { heightPx: 64, groundGradient }) };
  });

  const clock = new F.StrideClock(0.9);
  const clockSteps = [[0.1, 12, 1, 7.5], [0.25, 5, 1, 7.5], [1.0, 24, 0.5, 7.5], [0.016, 0, 1, 7.5], [0.4, 8, 1, 9]]
    .map(([seconds, speedKmh, rate, walkRunKmh]) => ({
      seconds, speedKmh, rate, walkRunKmh, position: clock.advance(seconds, speedKmh, rate, walkRunKmh)
    }));

  const bodies = F.PROPORTION_PRESETS.map((p) => ({ preset: p.id, proportions: p.proportions, body: F.bodyFromProportions(p.proportions) }));

  return {
    about: 'Answers of the stick figure libraries, written by make-cases.js from the libraries. Angles in degrees, lengths in standing heights; points y up, drawings in view units y down.',
    tolerance: 1e-6,
    styles: F.STYLES.map((s) => s.id),
    algorithms: F.ALGORITHMS.map((a) => a.id),
    viewBox: F.VIEW_BOX,
    bodies, stride, gaits, clock: { start: 0.9, steps: clockSteps }, poses, drawings, grounds
  };
}

module.exports = { makeCases };

if (require.main === module) {
  const library = path.resolve(process.argv[2] || path.join(__dirname, '..', 'javascript', 'stickfigure.js'));
  const out = makeCases(require(library));
  const file = path.join(__dirname, 'figure-cases.json');
  fs.writeFileSync(file, JSON.stringify(out) + '\n');
  console.log('wrote', path.relative(process.cwd(), file), out.poses.length, 'poses,', out.drawings.length, 'drawings,', fs.statSync(file).size, 'bytes');
}
