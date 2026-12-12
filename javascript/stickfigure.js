// The stick figure runner, in plain JavaScript: pose (level 1), algorithms and tuning (level 2), points,
// drawing and SVG. One classic script with no build step: in a page it sets the global StickFigure (it works
// from a file:// page, where modules do not load); in Node, require() returns the same object. Kept in step
// with the TypeScript library in ../typescript, and held to the same cases (../cases).
(function (factory) {
  if (typeof module === 'object' && module && module.exports) {
    module.exports = factory();
  } else {
    globalThis.StickFigure = factory();
  }
}(function () {
  'use strict';

  // ---- math: Small numeric helpers shared by the model. Angles are in degrees unless a name says otherwise.
  const DEG = Math.PI / 180;

  /**
   * @param {number} x
   * @param {number} low
   * @param {number} high
   * @returns {number}
   */
  function clamp(x, low, high) {
    return x < low ? low : x > high ? high : x;
  }

  /**
   * @param {number} a
   * @param {number} b
   * @param {number} t
   * @returns {number}
   */
  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  /**
   * @param {number} edge0
   * @param {number} edge1
   * @param {number} x
   * @returns {number}
   */
  function smoothstep(edge0, edge1, x) {
    const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  /**
   * x wrapped into [0, 1).
   * @param {number} x
   * @returns {number}
   */
  function wrap(x) {
    return x - Math.floor(x);
  }

  /**
   * One cosine cycle per unit of x.
   * @param {number} x
   * @returns {number}
   */
  function wave(x) {
    return Math.cos(2 * Math.PI * x);
  }

  /**
   * A turning point of a periodic curve: [position in the stride, value].
   * @typedef {readonly [number, number]} Turn
   */

  /**
   * A periodic curve through turning points, eased between them by half cosines.
   * @param {readonly Turn[]} turns
   * @param {number} position
   * @returns {number}
   */
  function throughTurns(turns, position) {
    const points = turns.map((t) => [wrap(t[0]), t[1]]);
    points.sort((a, b) => a[0] - b[0]);
    const n = points.length;
    let p = wrap(position);
    if (p < points[0][0]) {
      p += 1;
    }
    for (let i = 0; i < n; i++) {
      const a = points[i];
      const b = points[(i + 1) % n];
      const end = b[0] + (i === n - 1 ? 1 : 0);
      if (p <= end) {
        const s = end > a[0] ? (p - a[0]) / (end - a[0]) : 0;
        return a[1] + (b[1] - a[1]) * (1 - Math.cos(Math.PI * s)) / 2;
      }
    }
    return points[0][1];
  }

  /**
   * A periodic smooth curve through evenly spaced keys (Catmull-Rom).
   * @param {readonly number[]} keys
   * @param {number} position
   * @returns {number}
   */
  function throughKeys(keys, position) {
    const n = keys.length;
    const x = wrap(position) * n;
    const i = Math.floor(x) % n;
    const t = x - Math.floor(x);
    const p0 = keys[(i + n - 1) % n], p1 = keys[i], p2 = keys[(i + 1) % n], p3 = keys[(i + 2) % n];
    return 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t +
      (3 * p1 - p0 - 3 * p2 + p3) * t * t * t);
  }

  // ---- pose: Level 1: a pose is the bend of each joint, in degrees, 0 = standing straight with the arms hanging.
  /** Index of the side nearer the viewer in a pair of joint angles. */
  const NEAR = 0;

  /** Index of the side further from the viewer in a pair of joint angles. */
  const FAR = 1;

  /**
   * A joint's angle on each side: [near, far].
   * @typedef {[number, number]} Sides
   */

  /**
   * @typedef {Object} Pose
   * @property {number} lean Trunk forward of upright.
   * @property {number} neck Head forward of the trunk's line (negative: held back).
   * @property {number} lift How far the lowest foot is off the ground, square to it, in standing heights (the flight of a running stride).
   * @property {Sides} shoulder Upper arm forward of the trunk's line.
   * @property {Sides} elbow Forearm bent up from the upper arm's line.
   * @property {Sides} hip Thigh forward of the trunk's line.
   * @property {Sides} knee Shank bent back from the thigh's line.
   * @property {Sides} ankle Toes raised from square to the shank.
   */

  /** @returns {Pose} */
  function standingPose() {
    return { lean: 0, neck: 0, lift: 0, shoulder: [0, 0], elbow: [0, 0], hip: [0, 0], knee: [0, 0], ankle: [0, 0] };
  }

  /**
   * @param {Pose} p
   * @returns {Pose}
   */
  function copyPose(p) {
    return {
      lean: p.lean, neck: p.neck, lift: p.lift,
      shoulder: [p.shoulder[0], p.shoulder[1]], elbow: [p.elbow[0], p.elbow[1]],
      hip: [p.hip[0], p.hip[1]], knee: [p.knee[0], p.knee[1]], ankle: [p.ankle[0], p.ankle[1]]
    };
  }

  /**
   * @typedef {keyof Pose} JointKey
   */

  /**
   * A pose's parameters, for a screen that sets them by hand: the range a control should offer.
   * @typedef {Object} JointInfo
   * @property {JointKey} key
   * @property {string} name
   * @property {boolean} sided True for a pair of angles, near and far.
   * @property {number} min
   * @property {number} max
   * @property {'degrees' | 'heights'} unit
   */

  /** @type {readonly JointInfo[]} */
  const JOINTS = [
    { key: 'ankle', name: 'Ankle', sided: true, min: -50, max: 45, unit: 'degrees' },
    { key: 'knee', name: 'Knee', sided: true, min: 0, max: 150, unit: 'degrees' },
    { key: 'hip', name: 'Hip', sided: true, min: -45, max: 110, unit: 'degrees' },
    { key: 'neck', name: 'Neck', sided: false, min: -30, max: 30, unit: 'degrees' },
    { key: 'shoulder', name: 'Shoulder', sided: true, min: -90, max: 90, unit: 'degrees' },
    { key: 'elbow', name: 'Elbow', sided: true, min: 0, max: 150, unit: 'degrees' },
    { key: 'lean', name: 'Lean', sided: false, min: -10, max: 30, unit: 'degrees' },
    { key: 'lift', name: 'Lift', sided: false, min: 0, max: 0.15, unit: 'heights' }
  ];

  // ---- proportions: How long each part of the body is.
  /**
   * Segment lengths on any common scale (the presets use percent of the height). The head is given by its
   * height (diameter). Head, neck, trunk, thigh and shank together make the standing height; the arms and
   * feet are on the same scale but not part of the height.
   * @typedef {Object} Proportions
   * @property {number} head
   * @property {number} neck
   * @property {number} upperArm
   * @property {number} forearm
   * @property {number} trunk
   * @property {number} thigh
   * @property {number} shank
   * @property {number} foot
   */

  /** @type {readonly (keyof Proportions)[]} */
  const PROPORTION_KEYS = ['head', 'neck', 'upperArm', 'forearm', 'trunk', 'thigh', 'shank', 'foot'];

  /**
   * @typedef {Object} ProportionPreset
   * @property {string} id
   * @property {string} name
   * @property {string} note
   * @property {Proportions} proportions
   */

  /** @type {readonly ProportionPreset[]} */
  const PROPORTION_PRESETS = [
    { id: 'standard', name: 'Standard', note: 'About seven heads tall, legs half the height.',
      proportions: { head: 17, neck: 3.5, upperArm: 17, forearm: 17.5, trunk: 30, thigh: 24.5, shank: 24.5, foot: 11.5 } },
    { id: 'athletic', name: 'Athletic', note: 'A small head, long legs and a longer reach: a runner\'s build.',
      proportions: { head: 14, neck: 4, upperArm: 18, forearm: 17, trunk: 29, thigh: 26.5, shank: 27, foot: 11 } },
    { id: 'classical', name: 'Eight heads', note: 'The classical figure drawing canon: a head an eighth of the height.',
      proportions: { head: 12.5, neck: 3, upperArm: 19, forearm: 16, trunk: 31, thigh: 25, shank: 25, foot: 13 } },
    { id: 'icon', name: 'Icon', note: 'A large head and short limbs, so the figure reads at text size.',
      proportions: { head: 26, neck: 2, upperArm: 15, forearm: 15, trunk: 27, thigh: 22, shank: 22, foot: 13 } },
    { id: 'human', name: 'Human', note: 'A longer neck and long arms, the hands reaching to mid-thigh.',
      proportions: { head: 18.5, neck: 5, upperArm: 20, forearm: 19.5, trunk: 29.5, thigh: 24.5, shank: 24.5, foot: 10.5 } }
  ];

  /**
   * @param {string} id
   * @returns {ProportionPreset | undefined}
   */
  function proportionPreset(id) {
    return PROPORTION_PRESETS.find((p) => p.id === id);
  }

  /**
   * Segment lengths as fractions of the standing height.
   * @typedef {Object} Body
   * @property {number} thigh
   * @property {number} shank
   * @property {number} foot
   * @property {number} trunk
   * @property {number} neck
   * @property {number} headRadius
   * @property {number} upperArm
   * @property {number} forearm
   */

  /**
   * @param {Proportions} p
   * @returns {Body}
   */
  function bodyFromProportions(p) {
    const height = p.head + p.neck + p.trunk + p.thigh + p.shank;
    const k = height > 0 ? 1 / height : 1;
    return {
      thigh: p.thigh * k, shank: p.shank * k, foot: p.foot * k,
      trunk: p.trunk * k, neck: p.neck * k, headRadius: p.head * k / 2,
      upperArm: p.upperArm * k, forearm: p.forearm * k
    };
  }

  /** @type {Proportions} */
  const STANDARD_PROPORTIONS = PROPORTION_PRESETS[0].proportions;

  /** @type {Body} */
  const DEFAULT_BODY = bodyFromProportions(STANDARD_PROPORTIONS);

  // ---- stride: Stride timing: how fast the legs turn over at a speed, and a clock to animate the stride with.
  /** The runner the speeds are scaled to, in metres. */
  const HEIGHT_M = 1.75;

  /** The speed of the fullest bend, in km/h. */
  const TOP_KMH = 24;

  /** About where walking becomes running, in km/h. */
  const CHANGE_KMH = 7.5;

  /**
   * 0 = walking, 1 = running (v in m/s).
   * @param {number} v
   * @returns {number}
   */
  function runShare(v) { return smoothstep(1.9, 2.4, v); }

  /**
   * 0 = standing, 1 = moving (v in m/s).
   * @param {number} v
   * @returns {number}
   */
  function movingShare(v) { return smoothstep(0, 0.8, v); }

  /**
   * A walk's steps a minute, changing to a run's where walking becomes running (walkRunKmh).
   * @param {number} speedKmh
   * @param {number} [walkRunKmh]
   * @returns {number}
   */
  function stepsPerMinute(speedKmh, walkRunKmh = CHANGE_KMH) {
    const v = speedKmh / 3.6;
    return lerp(60 + 40 * v, 148 + 7 * v, runShare(v * CHANGE_KMH / (walkRunKmh > 0 ? walkRunKmh : CHANGE_KMH)));
  }

  /**
   * Strides (two steps) a second: how fast the stride position goes round.
   * @param {number} speedKmh
   * @param {number} [walkRunKmh]
   * @returns {number}
   */
  function stridesPerSecond(speedKmh, walkRunKmh = CHANGE_KMH) {
    return stepsPerMinute(speedKmh, walkRunKmh) / 120;
  }

  /**
   * Ground covered in one stride, in standing heights.
   * @param {number} speedKmh
   * @param {number} [walkRunKmh]
   * @returns {number}
   */
  function strideLength(speedKmh, walkRunKmh = CHANGE_KMH) {
    return speedKmh / 3.6 / HEIGHT_M / stridesPerSecond(speedKmh, walkRunKmh);
  }

  /**
   * @param {number} v
   * @returns {number}
   */
  function walkStance(v) { return clamp(0.68 - 0.045 * v, 0.5, 0.7); }

  /**
   * @param {number} v
   * @returns {number}
   */
  function runStance(v) {
    const vr = Math.max(v, 1.5);
    const contactS = 0.8 * 0.915 / Math.pow(vr, 0.87);
    return clamp(contactS * (148 + 7 * vr) / 120, 0.2, 0.5);
  }

  /**
   * The share of a stride for which one foot is on the ground (v in m/s).
   * @param {number} v
   * @returns {number}
   */
  function stanceShare(v) {
    return lerp(walkStance(v), runStance(v), runShare(v));
  }

  /**
   * The speed drawn for a speed: walking speeds are stretched so that walkRunKmh is drawn as CHANGE_KMH, where
   * the algorithms change from walking to running, and running speeds so that fullestBendKmh is drawn as TOP_KMH
   * (a fullestBendKmh of 0, or of TOP_KMH or more, stretches nothing beyond the walk).
   * @param {number} speedKmh
   * @param {number} fullestBendKmh
   * @param {number} [walkRunKmh]
   * @returns {number}
   */
  function effectiveSpeed(speedKmh, fullestBendKmh, walkRunKmh = CHANGE_KMH) {
    const walkRun = walkRunKmh > 0 ? walkRunKmh : CHANGE_KMH;
    if (speedKmh <= walkRun) {
      return speedKmh * CHANGE_KMH / walkRun;
    }
    const stretched = fullestBendKmh > 0 && fullestBendKmh < TOP_KMH;
    const fullest = Math.max(stretched ? fullestBendKmh : TOP_KMH, walkRun + 0.5);
    const drawn = CHANGE_KMH + (speedKmh - walkRun) * (TOP_KMH - CHANGE_KMH) / (fullest - walkRun);
    return stretched ? Math.min(TOP_KMH, drawn) : drawn;
  }

  /**
   * @param {number} speedKmh
   * @returns {string}
   */
  function gaitName(speedKmh) {
    if (speedKmh < 0.5) {
      return 'Standing';
    }
    if (speedKmh < 7) {
      return 'Walk';
    }
    if (speedKmh < 10) {
      return 'Jog';
    }
    if (speedKmh < 15) {
      return 'Run';
    }
    if (speedKmh < 19.5) {
      return 'Fast run';
    }
    return 'Sprint';
  }

  /**
   * The stride position of an animation: advance it by each frame's elapsed time at the speed shown.
   * Position 0 is the near foot landing; the far foot lands at 0.5.
   */
  class StrideClock {
    /** @type {number} */
    position;

    /** @param {number} [position] */
    constructor(position = 0) {
      this.position = wrap(position);
    }

    /**
     * Moves on by seconds at a speed (rate 0.5 plays at half speed) and gives the new position.
     * @param {number} seconds
     * @param {number} speedKmh
     * @param {number} [rate]
     * @param {number} [walkRunKmh]
     * @returns {number}
     */
    advance(seconds, speedKmh, rate = 1, walkRunKmh = CHANGE_KMH) {
      this.position = wrap(this.position + seconds * stridesPerSecond(speedKmh, walkRunKmh) * rate);
      return this.position;
    }

    /** @param {number} [position] */
    reset(position = 0) {
      this.position = wrap(position);
    }
  }

  // ---- skeleton: From a pose to the figure's points.
  /**
   * A point in standing heights: x forward, y up.
   * @typedef {Object} Point
   * @property {number} x
   * @property {number} y
   */

  /**
   * @typedef {Object} LegPoints
   * @property {Point} knee
   * @property {Point} ankle
   * @property {Point} toe
   */

  /**
   * @typedef {Object} ArmPoints
   * @property {Point} elbow
   * @property {Point} hand
   */

  /**
   * The figure's points, in standing heights, x forward and y up. The ground is the line through (0, 0) at the
   * gradient's slope (y = gradient * x, or x = 0 for a wall), with the lowest point of the feet on it (or the
   * pose's lift off it, square to it). On slopes up to 30 degrees the figure is raised straight up to it, so the hip is above
   * x = 0; from 60 degrees it is moved square to the slope and then along it until the hip is as high as a standing
   * figure's (thigh and shank), so that a figure climbing a wall is in the same view as one walking. Between the two
   * it goes from the one to the other.
   * @typedef {Object} FigurePoints
   * @property {Point} hip
   * @property {Point} shoulder
   * @property {Point} neckTop
   * @property {Point} headCenter
   * @property {number} headRadius
   * @property {Point} headDirection Unit vector from the neck to the head's centre.
   * @property {[LegPoints, LegPoints]} legs [near, far].
   * @property {[ArmPoints, ArmPoints]} arms [near, far].
   */

  /**
   * @param {number} angle
   * @returns {Point}
   */
  function down(angle) {
    return { x: Math.sin(angle * DEG), y: -Math.cos(angle * DEG) };
  }

  /**
   * @param {Point} p
   * @param {Point} direction
   * @param {number} length
   * @returns {Point}
   */
  function from(p, direction, length) {
    return { x: p.x + direction.x * length, y: p.y + direction.y * length };
  }

  /**
   * @param {Pose} pose
   * @param {Body} [body]
   * @param {number} [gradient]
   * @returns {FigurePoints}
   */
  function skeleton(pose, body = DEFAULT_BODY, gradient = 0) {
    /** @type {Point} */
    const hip = { x: 0, y: 0 };
    const shoulder = from(hip, { x: Math.sin(pose.lean * DEG), y: Math.cos(pose.lean * DEG) }, body.trunk);
    const headAngle = pose.lean + pose.neck;

    /** @type {Point} */
    const headDirection = { x: Math.sin(headAngle * DEG), y: Math.cos(headAngle * DEG) };

    /** @type {LegPoints[]} */
    const legs = [];

    /** @type {ArmPoints[]} */
    const arms = [];
    const slope = Math.atan(gradient), cos = Math.cos(slope), sin = Math.sin(slope);
    let lowest = Infinity;                          // the feet's lowest point square to the ground line through the hip
    for (let i = 0; i < 2; i++) {
      const thighAngle = pose.hip[i] - pose.lean;
      const shankAngle = thighAngle - pose.knee[i];
      const knee = from(hip, down(thighAngle), body.thigh);
      const ankle = from(knee, down(shankAngle), body.shank);
      const toe = from(ankle, down(shankAngle + 90 + pose.ankle[i]), body.foot);
      lowest = Math.min(lowest, ankle.y * cos - ankle.x * sin, toe.y * cos - toe.x * sin);
      legs.push({ knee, ankle, toe });
      const upperArmAngle = pose.shoulder[i] - pose.lean;
      const elbow = from(shoulder, down(upperArmAngle), body.upperArm);
      arms.push({ elbow, hand: from(elbow, down(upperArmAngle + pose.elbow[i]), body.forearm) });
    }
    const square = pose.lift - lowest;                // how far the figure moves square to the slope
    const steep = smoothstep(30, 60, Math.abs(slope) / DEG);
    let along = 0;                                    // and how far up it
    if (steep < 1) {
      along += (1 - steep) * square * sin / cos;
    }
    if (steep > 0) {
      along += steep * (body.thigh + body.shank - square * cos) / sin;
    }
    const forward = along * cos - square * sin, raise = square * cos + along * sin;
    const lifted = (/** @type {Point} */ p) => ({ x: p.x + forward, y: p.y + raise });
    const neckTop = from(shoulder, headDirection, body.neck);
    const headCenter = from(neckTop, headDirection, body.headRadius);
    return {
      hip: lifted(hip), shoulder: lifted(shoulder), neckTop: lifted(neckTop), headCenter: lifted(headCenter),
      headRadius: body.headRadius, headDirection,
      legs: /** @type {[LegPoints, LegPoints]} */ ([0, 1].map((i) => ({ knee: lifted(legs[i].knee), ankle: lifted(legs[i].ankle), toe: lifted(legs[i].toe) }))),
      arms: /** @type {[ArmPoints, ArmPoints]} */ ([0, 1].map((i) => ({ elbow: lifted(arms[i].elbow), hand: lifted(arms[i].hand) })))
    };
  }

  // ---- algorithms: Level 2: the algorithms that give a pose for a speed and a stride position, on level ground.
  /**
   * @typedef {'eased' | 'keys' | 'curves' | 'flatcurves' | 'footpath'} AlgorithmId
   */

  /**
   * @typedef {Object} AlgorithmInfo
   * @property {AlgorithmId} id
   * @property {string} name
   * @property {string} note
   */

  /** @type {readonly AlgorithmInfo[]} */
  const ALGORITHMS = [
    { id: 'eased', name: 'Eased bend',
      note: 'One stride shape, with every joint\'s bend rising quickly at low speeds and levelling off towards a sprint.' },
    { id: 'keys', name: 'Key poses',
      note: 'A walk, a jog, a run and a sprint, each set by hand as eight poses, blended by speed.' },
    { id: 'curves', name: 'Gait curves',
      note: 'Each joint follows a curve of its own shaped on measured strides. Walking and running are different strides, changing over near 7.5 km/h.' },
    { id: 'flatcurves', name: 'Curves, flatter',
      note: 'Gait curves, with each foot held flat on the ground after it lands for about half as long as Foot path holds it.' },
    { id: 'footpath', name: 'Foot path',
      note: 'The feet are placed first: still on the ground while down, lifted higher behind as the speed rises. Hips and knees follow.' }
  ];

  /**
   * @param {string} id
   * @returns {AlgorithmInfo | undefined}
   */
  function algorithmInfo(id) {
    return ALGORITHMS.find((a) => a.id === id);
  }

  /**
   * @typedef {Object} LegAngles
   * @property {number} thigh
   * @property {number} knee
   * @property {number} ankle
   */

  /**
   * @typedef {Object} ArmAngles
   * @property {number} shoulder
   * @property {number} elbow
   */

  /**
   * A leg's thigh angle is from straight down, forward positive. A thigh behind (negative) goes further
   * back by footSlide, so the foot slides further back before it lifts.
   * @param {LegAngles} leg
   * @param {number} footSlide
   * @returns {LegAngles}
   */
  function slid(leg, footSlide) {
    return leg.thigh < 0 ? { thigh: leg.thigh * footSlide, knee: leg.knee, ankle: leg.ankle } : leg;
  }

  // The far side does what the near side does, half a stride later. leg(p) gives the thigh's angle from
  // straight down with the knee and ankle bends; arm(p) is given its own side's leg position.
  /**
   * @param {number} position
   * @param {number} lean
   * @param {number} neck
   * @param {number} lift
   * @param {(p: number) => LegAngles} leg
   * @param {(p: number) => ArmAngles} arm
   * @returns {Pose}
   */
  function buildPose(position, lean, neck, lift, leg, arm) {
    const p0 = wrap(position), p1 = wrap(position + 0.5);
    const l0 = leg(p0), l1 = leg(p1), a0 = arm(p0), a1 = arm(p1);
    return {
      lean, neck, lift: Math.max(0, lift),
      shoulder: [a0.shoulder, a1.shoulder],
      elbow: [Math.max(0, a0.elbow), Math.max(0, a1.elbow)],
      hip: [l0.thigh + lean, l1.thigh + lean],
      knee: [Math.max(0, l0.knee), Math.max(0, l1.knee)],
      ankle: [l0.ankle, l1.ankle]
    };
  }

  // ---- Eased bend: one stride, scaled by a single bend factor ----
  /**
   * @param {number} speedKmh
   * @param {number} position
   * @param {number} footSlide
   * @returns {Pose}
   */
  function easedPose(speedKmh, position, footSlide) {
    const b = clamp(Math.pow(Math.max(speedKmh, 0) / TOP_KMH, 0.6), 0, 1.1);
    const leg = (/** @type {number} */ p) => {
      const kick = (1 + wave(p - 0.66)) / 2;
      return slid({
        thigh: b * (14 + 46 * wave(p - 0.86)),
        knee: b * (20 + 105 * kick * kick),
        ankle: b * (-6 + 12 * wave(2 * (p - 0.12)) + 10 * wave(p - 0.05))
      }, footSlide);
    };
    const arm = (/** @type {number} */ p) => ({ shoulder: b * (-6 + 50 * wave(p - 0.36)), elbow: b * (92 + 16 * wave(p - 0.36)) });
    const lean = 16 * b;
    const lift = 0.045 * smoothstep(7, 20, speedKmh) * Math.max(0, wave(2 * (position - 0.43)));
    return buildPose(position, lean, -0.5 * lean, lift, leg, arm);
  }

  // ---- Key poses: four gaits, blended by speed ----
  // Eight poses a stride for one leg and its own side's arm, from that foot's landing.
  /**
   * @typedef {Object} Gait
   * @property {number} kmh
   * @property {number} lean
   * @property {number} neck
   * @property {number[]} thigh
   * @property {number[]} knee
   * @property {number[]} ankle
   * @property {number[]} shoulder
   * @property {number[]} elbow
   * @property {number[]} lift
   */

  /** @type {readonly Gait[]} */
  const GAITS = [
    { kmh: 0, lean: 0, neck: 0,
      thigh: [0, 0, 0, 0, 0, 0, 0, 0], knee: [0, 0, 0, 0, 0, 0, 0, 0], ankle: [0, 0, 0, 0, 0, 0, 0, 0],
      shoulder: [0, 0, 0, 0, 0, 0, 0, 0], elbow: [0, 0, 0, 0, 0, 0, 0, 0], lift: [0, 0, 0, 0] },
    { kmh: 5, lean: 3, neck: -2,
      thigh: [24, 14, 0, -12, -20, -12, 10, 26], knee: [5, 18, 10, 5, 12, 42, 62, 28],
      ankle: [0, 4, 10, 12, 0, -18, -5, 3], shoulder: [-22, -16, -4, 10, 18, 12, -2, -16],
      elbow: [12, 10, 12, 20, 28, 24, 16, 12], lift: [0, 0, 0, 0] },
    { kmh: 8.5, lean: 6, neck: -3,
      thigh: [24, 10, -6, -18, -20, -4, 18, 28], knee: [15, 36, 28, 18, 45, 78, 70, 32],
      ankle: [3, 24, 10, -15, -20, -10, 0, 5], shoulder: [-32, -22, -5, 12, 20, 12, -6, -24],
      elbow: [78, 80, 85, 92, 95, 90, 84, 78], lift: [0, 0, 0, 0.01] },
    { kmh: 13, lean: 9, neck: -4,
      thigh: [28, 8, -14, -26, -18, 8, 32, 38], knee: [18, 42, 26, 22, 70, 100, 84, 40],
      ankle: [5, 26, 8, -22, -18, -8, 0, 6], shoulder: [-42, -30, -8, 16, 28, 18, -6, -30],
      elbow: [80, 84, 90, 98, 102, 96, 88, 80], lift: [0, 0, 0.004, 0.028] },
    { kmh: 22, lean: 14, neck: -7,
      thigh: [30, 2, -24, -30, -8, 30, 58, 56], knee: [22, 40, 18, 45, 105, 128, 95, 50],
      ankle: [-2, 20, -20, -28, -15, -5, 0, 0], shoulder: [-60, -40, -5, 30, 48, 32, -5, -42],
      elbow: [72, 80, 95, 108, 112, 102, 88, 74], lift: [0, 0, 0.03, 0.05] }
  ];

  /**
   * @param {number} speedKmh
   * @param {number} position
   * @param {number} footSlide
   * @returns {Pose}
   */
  function keyPose(speedKmh, position, footSlide) {
    let i = 0;
    while (i < GAITS.length - 2 && speedKmh > GAITS[i + 1].kmh) {
      i++;
    }
    const g0 = GAITS[i], g1 = GAITS[i + 1];
    const t = clamp((speedKmh - g0.kmh) / (g1.kmh - g0.kmh), 0, 1);
    const mix = (/** @type {(g: Gait) => number[]} */ keys, /** @type {number} */ p) => lerp(throughKeys(keys(g0), p), throughKeys(keys(g1), p), t);
    const leg = (/** @type {number} */ p) => slid({
      thigh: mix((g) => g.thigh, p), knee: mix((g) => g.knee, p), ankle: mix((g) => g.ankle, p)
    }, footSlide);
    const arm = (/** @type {number} */ p) => ({ shoulder: mix((g) => g.shoulder, p), elbow: mix((g) => g.elbow, p) });
    return buildPose(position, lerp(g0.lean, g1.lean, t), lerp(g0.neck, g1.neck, t), mix((g) => g.lift, position * 2), leg, arm);
  }

  // ---- Gait curves: a curve of its own for each joint, walking and running apart ----
  /**
   * @param {number} v
   * @returns {number}
   */
  function leanFor(v) {
    return movingShare(v) * lerp(1 + 2 * Math.min(v, 2.4), 5 + 1.6 * (Math.max(v, 1.9) - 2), runShare(v));
  }

  // The arm swings against its own side's leg: furthest back as that foot lands.
  /**
   * @param {number} v
   * @returns {(p: number) => ArmAngles}
   */
  function armCurves(v) {
    const run = runShare(v), move = movingShare(v);
    const vw = Math.min(v, 2.4), vr = Math.max(v, 1.9) - 2;
    const back = move * lerp(-(6 + 12 * vw), -(28 + 6 * vr), run);
    const fwd = move * lerp(12 * vw - 2, 8 + 7 * vr, run);
    const bentBack = move * lerp(6 + 5 * vw, 78 - 3 * vr, run);
    const bentFwd = move * lerp(14 + 14 * vw, 88 + 4 * vr, run);
    return (p) => ({
      shoulder: throughTurns([[0.02, back], [0.52, fwd]], p),
      elbow: throughTurns([[0.02, bentBack], [0.52, bentFwd]], p)
    });
  }

  /**
   * @param {number} speedKmh
   * @param {number} position
   * @param {number} footSlide
   * @returns {Pose}
   */
  function curvePose(speedKmh, position, footSlide) {
    const v = speedKmh / 3.6, run = runShare(v), move = movingShare(v);
    const vw = Math.min(v, 2.4), vr = Math.max(v, 1.9) - 2, d = runStance(v);

    /** @type {Record<'thigh' | 'knee' | 'ankle', Turn[]>} */
    const walk = {
      thigh: [[0.52, -(6 + 9 * vw) * footSlide], [0.87, 14 + 9 * vw]],
      knee: [[0.13, 8 + 7 * vw], [0.40, 4], [0.73, 56 + 9 * vw], [0.97, 3]],
      ankle: [[0.08, -5], [0.46, 11], [0.63, -(12 + 5 * vw)], [0.73, 3]]
    };

    /** @type {Record<'thigh' | 'knee' | 'ankle', Turn[]>} */
    const running = {
      thigh: [[d + 0.04, -(16 + 2.6 * vr) * footSlide], [d + 0.72 * (1 - d), Math.min(66, 22 + 6.5 * vr)]],
      knee: [[0.4 * d, 38 + vr], [0.95 * d, 14 + vr], [d + 0.47 * (1 - d), Math.min(135, 72 + 11 * vr)], [0.97, 12 + 1.5 * vr]],
      ankle: [[0, 8 - 2.5 * vr], [0.5 * d, 22 + 0.8 * vr], [d + 0.02, -(16 + 2.5 * vr)], [d + 0.5 * (1 - d), 3]]
    };
    const mix = (/** @type {'thigh' | 'knee' | 'ankle'} */ name, /** @type {number} */ p) => move * lerp(throughTurns(walk[name], p), throughTurns(running[name], p), run);
    const leg = (/** @type {number} */ p) => ({ thigh: mix('thigh', p), knee: mix('knee', p), ankle: mix('ankle', p) });
    // Both feet are off the ground between one foot leaving and the other landing.
    let lift = 0;
    const inStep = wrap(position * 2) / 2;
    if (run > 0 && d < 0.5 && inStep > d) {
      const flightS = (0.5 - d) / stridesPerSecond(speedKmh);
      const s = (inStep - d) / (0.5 - d);
      lift = run * 2.5 * (9.81 * flightS * flightS / 8 / HEIGHT_M) * 4 * s * (1 - s);
    }
    const lean = leanFor(v);
    return buildPose(position, lean, -0.5 * lean, lift, leg, armCurves(v));
  }

  // ---- Foot path: the feet are placed, the hips and knees follow ----
  /**
   * The share of a foot's stance for which Foot path keeps its heel down.
   * @param {number} v
   * @returns {number}
   */
  function heelDownShare(v) {
    return lerp(0.58, lerp(0.5, 0.3, smoothstep(2.4, 6.2, v)), runShare(v));
  }

  /**
   * Foot path's stance share with the foot slide.
   * @param {number} v
   * @param {number} footSlide
   * @returns {number}
   */
  function footPathStance(v, footSlide) {
    const d = stanceShare(v);
    return footSlide === 1 ? d : clamp(d * footSlide, 0.1, 0.85);
  }

  /**
   * The share of the stride for which Foot path's foot lies flat: from its landing until its heel has
   * risen visibly, a quarter of the way through the rest of the stance (the heel rises slowly at first).
   * @param {number} v
   * @param {number} footSlide
   * @returns {number}
   */
  function footPathFlatShare(v, footSlide) {
    const h = heelDownShare(v);
    return footPathStance(v, footSlide) * (h + 0.25 * (1 - h));
  }

  /** How far behind the hip a foot may leave the ground, as a share of the leg's reach. */
  const MAX_BACK = 0.8;

  /**
   * @param {number} speedKmh
   * @param {number} position
   * @param {Body} body
   * @param {number} footSlide
   * @returns {Pose}
   */
  function footPathPose(speedKmh, position, body, footSlide) {
    const T = body.thigh, S = body.shank, LEG = T + S;
    const v = speedKmh / 3.6, move = movingShare(v);
    const fast = smoothstep(2.4, 6.2, v);
    const foot = body.foot;
    const reach = LEG * (1 - 0.003 * move); // the knee never quite locks on the move
    const run = runShare(v);
    // The ground a foot covers while it is down: speed x time on the ground. The landing is placed from the
    // stance without the slide, so a longer slide takes the foot further back, not further forward; and no
    // further back than MAX_BACK of the leg, beyond which the hip would have to sink to reach it.
    const perStance = v / HEIGHT_M / stridesPerSecond(speedKmh);
    const coveredUnslid = perStance * stanceShare(v);
    const landX = Math.min(coveredUnslid * lerp(0.33, 0.24, run), reach * 0.6);
    let d = footPathStance(v, footSlide);
    const longest = Math.max(coveredUnslid, landX + MAX_BACK * reach);
    if (perStance * d > longest) {
      d = longest / perStance;
    }
    const covered = perStance * d;
    const landPitch = move * lerp(-18, lerp(-10, 0, fast), run); // toes up as the heel lands
    const leavePitch = move * lerp(50, lerp(64, 72, fast), run); // heel up as the toe leaves
    const heelOff = heelDownShare(v); // share of the stance with the heel down
    const midPitch = move * lerp(8, 25, run);
    const peak = move * lerp(0.085 + 0.01 * v, 0.15 + 0.036 * (Math.max(v, 1.9) - 2), run);
    const leaveX = landX - covered + foot - foot * Math.cos(leavePitch * DEG);
    const leaveY = foot * Math.sin(leavePitch * DEG);
    // The hip rises over the standing leg when walking, and between the steps when running.
    const walkBounce = (/** @type {number} */ p) => 0.015 * wave(2 * (p - 0.29));
    const runBounce = (/** @type {number} */ p) => -lerp(0.016, 0.024, fast) * wave(2 * (p - 0.4 * d));
    const bounce = (/** @type {number} */ p) => move * lerp(walkBounce(p), runBounce(p), run);
    // The hip is carried low enough for the leg to reach its landing and its leaving.
    let hipBase = LEG * (1 - 0.012 * move);
    hipBase = Math.min(hipBase, Math.sqrt(reach * reach - landX * landX) - bounce(0));
    const back = Math.min(Math.abs(leaveX), reach * 0.95);
    hipBase = Math.min(hipBase, leaveY + Math.sqrt(reach * reach - back * back) - bounce(d));
    // The ankle's place and the foot's pitch (toes down positive) at a position of that leg's stride.
    const footAt = (/** @type {number} */ p) => {
      /** @type {number} */
      let pitch;
      if (p < d) {
        const s = p / d, heelX = landX - covered * s;
        if (s < 0.14) {
          pitch = landPitch * (1 - smoothstep(0, 0.14, s));
        }
        else {
          const up = smoothstep(heelOff, 1, s);
          pitch = leavePitch * up * up;
        }
        if (pitch <= 0) {
          return { x: heelX, y: 0, pitch };
        }
        return { x: heelX + foot - foot * Math.cos(pitch * DEG), y: foot * Math.sin(pitch * DEG), pitch };
      }
      const u = (p - d) / (1 - d);
      const m = -0.5 * covered * (1 - d) / d;
      const u2 = u * u, u3 = u2 * u;
      const x = (2 * u3 - 3 * u2 + 1) * leaveX + (u3 - 2 * u2 + u) * m + (3 * u2 - 2 * u3) * landX + (u3 - u2) * m;
      const rise = Math.pow(Math.sin(Math.PI * Math.pow(u, 0.8)), 1.3);
      const y = leaveY * (1 - u) * (1 - u) + Math.max(0, peak - leaveY * 0.34) * rise;
      pitch = u < 0.5 ? lerp(leavePitch, midPitch, smoothstep(0, 0.5, u)) : lerp(midPitch, landPitch, smoothstep(0.5, 1, u));
      return { x, y, pitch };
    };
    const hipY = hipBase + bounce(position);
    let lowest = Infinity;
    const leg = (/** @type {number} */ p) => {
      const f = footAt(p);
      lowest = Math.min(lowest, f.y, f.y - foot * Math.sin(f.pitch * DEG));
      const dx = f.x, dy = f.y - hipY;
      const r = clamp(Math.sqrt(dx * dx + dy * dy), Math.abs(T - S) + 0.02, reach);
      const toFoot = Math.atan2(dx, -dy) / DEG;
      const atHip = Math.acos(clamp((T * T + r * r - S * S) / (2 * T * r), -1, 1)) / DEG;
      const atKnee = Math.acos(clamp((T * T + S * S - r * r) / (2 * T * S), -1, 1)) / DEG;
      const thigh = toFoot + atHip, knee = 180 - atKnee;
      return { thigh, knee, ankle: -f.pitch - (thigh - knee) };
    };
    const lean = leanFor(v);
    const pose = buildPose(position, lean, -0.5 * lean, 0, leg, armCurves(v));
    pose.lift = Math.max(0, lowest);
    return pose;
  }

  /**
   * An algorithm's pose on level ground, before the tuning's bend and lean.
   * @param {AlgorithmId} id
   * @param {number} speedKmh
   * @param {number} position
   * @param {Body} body
   * @param {number} footSlide
   * @returns {Pose}
   */
  function algorithmPose(id, speedKmh, position, body, footSlide) {
    switch (id) {
      case 'eased': return easedPose(speedKmh, position, footSlide);
      case 'keys': return keyPose(speedKmh, position, footSlide);
      case 'footpath': return footPathPose(speedKmh, position, body, footSlide);
      case 'curves':
      case 'flatcurves':
      default: return curvePose(speedKmh, position, footSlide);
    }
  }

  // ---- climb: The climbing gait: on a slope too steep to walk, the figure climbs on its hands and feet.
  /**
   * The climb's shape. The hip is held hipOff of the leg's length off the slope and the shoulders shoulderOff of
   * the arm's length; at the middle of its hold a leg reaches legReach of its length and an arm armReach of its.
   * Each hold moves travel (standing heights) either side of its middle while the limb is on it, and a limb is
   * lifted lift (standing heights) off the slope on its way to the next. A limb is on the slope for stance of the
   * stride at a slow climb, so that three are on it at any time, down to fastStance from fastFromMs to fastAtMs
   * (m/s), so that the strides lengthen as a run's do. Below fullTravelMs the holds move less far.
   */
  const CLIMB = Object.freeze({
    hipOff: 0.6, shoulderOff: 0.7, legReach: 0.78, armReach: 0.75, travel: 0.1, lift: 0.07,
    stance: 0.75, fastStance: 0.4, fastFromMs: 1, fastAtMs: 3.5, fullTravelMs: 0.3
  });

  /** Where in the stride each limb lands on its next hold: [near, far]. Each foot is followed by the other hand. */
  const FOOT_LANDS = [0, 0.5], HAND_LANDS = [0.75, 0.25];

  /**
   * The share of the stride for which a hand or foot holds on, at a speed.
   * @param {number} speedKmh
   * @returns {number}
   */
  function climbStance(speedKmh) {
    return lerp(CLIMB.stance, CLIMB.fastStance, smoothstep(CLIMB.fastFromMs, CLIMB.fastAtMs, speedKmh / 3.6));
  }

  /**
   * The share of its travel a hold makes at a speed: none standing still, all from fullTravelMs.
   * @param {number} speedKmh
   * @returns {number}
   */
  function travelShare(speedKmh) {
    return clamp(speedKmh / 3.6 / CLIMB.fullTravelMs, 0, 1);
  }

  /**
   * Ground covered in one climbing stride, along the slope, in standing heights: a hold's travel over the
   * share of the stride it is held for.
   * @param {number} speedKmh
   * @returns {number}
   */
  function climbStrideLength(speedKmh) {
    return 2 * CLIMB.travel * travelShare(speedKmh) / climbStance(speedKmh);
  }

  /**
   * Climbing strides (four moves, one of each limb) a second: as many as cover the ground at the speed, as a walk
   * or run does, and below fullTravelMs as many as at it.
   * @param {number} speedKmh
   * @returns {number}
   */
  function climbStridesPerSecond(speedKmh) {
    const v = Math.max(speedKmh / 3.6, CLIMB.fullTravelMs);
    return v / HEIGHT_M * climbStance(speedKmh) / (2 * CLIMB.travel);
  }

  /**
   * A limb's hold at its own share of the stride (0: it lands): along the slope from the middle, and off it.
   * @param {number} p
   * @param {number} share
   * @param {number} stance
   * @returns {{ along: number, off: number }}
   */
  function holdAt(p, share, stance) {
    if (p < stance) {
      return { along: CLIMB.travel * (1 - 2 * p / stance) * share, off: 0 };
    }
    const u = (p - stance) / (1 - stance), e = smoothstep(0, 1, u);
    return { along: CLIMB.travel * (2 * e - 1) * share, off: CLIMB.lift * 4 * u * (1 - u) * share };
  }

  /**
   * A two-part limb from its root to a point: the first part's angle from straight down (forward positive) and
   * the bend between the parts, with the joint forward of the line (a knee) or behind it (an elbow).
   * @param {number} dx
   * @param {number} dy
   * @param {number} a
   * @param {number} b
   * @param {boolean} jointForward
   * @returns {{ first: number, bend: number }}
   */
  function reachFor(dx, dy, a, b, jointForward) {
    const r = clamp(Math.sqrt(dx * dx + dy * dy), Math.abs(a - b) + 1e-9, a + b);
    const toward = Math.atan2(dx, -dy) / DEG;
    const atRoot = Math.acos(clamp((a * a + r * r - b * b) / (2 * a * r), -1, 1)) / DEG;
    const atJoint = Math.acos(clamp((a * a + b * b - r * r) / (2 * a * b), -1, 1)) / DEG;
    return { first: jointForward ? toward + atRoot : toward - atRoot, bend: 180 - atJoint };
  }

  /**
   * The pose seen from the other side: facing back, every angle turned the other way.
   * @param {Pose} p
   * @returns {Pose}
   */
  function mirrored(p) {
    return {
      lean: -p.lean, neck: -p.neck, lift: p.lift,
      shoulder: [-p.shoulder[0], -p.shoulder[1]], elbow: [-p.elbow[0], -p.elbow[1]],
      hip: [-p.hip[0], -p.hip[1]], knee: [-p.knee[0], -p.knee[1]], ankle: [-180 - p.ankle[0], -180 - p.ankle[1]]
    };
  }

  /**
   * The climbing pose on a slope (degrees, uphill positive) at a speed (km/h; standing still, it holds on) and a
   * stride position. Going up, the trunk leans along the slope so the hands reach it ahead of the head, the feet
   * below the hip, toes into the slope. Going down, the figure faces the slope: the climb up seen from the other
   * side, its stride run backwards.
   * @param {Body} body
   * @param {number} slopeDeg
   * @param {number} speedKmh
   * @param {number} position
   * @returns {Pose}
   */
  function climbPose(body, slopeDeg, speedKmh, position) {
    if (slopeDeg < 0) {
      return mirrored(climbPose(body, -slopeDeg, speedKmh, wrap(1 - position)));
    }
    const share = travelShare(speedKmh), stance = climbStance(speedKmh);
    const c = Math.cos(slopeDeg * DEG), s = Math.sin(slopeDeg * DEG);
    const leg = body.thigh + body.shank, arm = body.upperArm + body.forearm;
    const hipOff = CLIMB.hipOff * leg, shoulderOff = CLIMB.shoulderOff * arm;
    const lean = Math.acos(clamp((shoulderOff - hipOff) / body.trunk, -1, 1)) / DEG - slopeDeg;
    const shoulderX = body.trunk * Math.sin(lean * DEG), shoulderY = body.trunk * Math.cos(lean * DEG);
    const footOff = body.foot * s;                                       // toes square to the fall line, into the slope
    const feetAt = -Math.sqrt(Math.max(0, (CLIMB.legReach * leg) ** 2 - (hipOff - footOff) ** 2));
    const handsAt = shoulderX * c + shoulderY * s + Math.sqrt(Math.max(0, (CLIMB.armReach * arm) ** 2 - shoulderOff ** 2));
    // A point along the slope from the hip's foot on it, and off it; the hip is at (0, 0).
    const onSlope = (/** @type {number} */ along, /** @type {number} */ off) =>
      ({ x: along * c - (off - hipOff) * s, y: along * s + (off - hipOff) * c });

    /** @type {Pose} */
    const pose = { lean, neck: -0.5 * lean, lift: 0, shoulder: [0, 0], elbow: [0, 0], hip: [0, 0], knee: [0, 0], ankle: [0, 0] };
    for (let i = 0; i < 2; i++) {
      const f = holdAt(wrap(position - FOOT_LANDS[i]), share, stance);
      pose.lift = i === 0 ? f.off : Math.min(pose.lift, f.off);    // both feet may be between holds
      const ankle = onSlope(feetAt + f.along, footOff + f.off);
      const l = reachFor(ankle.x, ankle.y, body.thigh, body.shank, true);
      pose.hip[i] = l.first + lean;
      pose.knee[i] = l.bend;
      pose.ankle[i] = l.bend - l.first;
      const h = holdAt(wrap(position - HAND_LANDS[i]), share, stance);
      const hand = onSlope(handsAt + h.along, h.off);
      const a = reachFor(hand.x - shoulderX, hand.y - shoulderY, body.upperArm, body.forearm, false);
      pose.shoulder[i] = a.first + lean;
      pose.elbow[i] = a.bend;
    }
    return pose;
  }

  // ---- model: A figure's setup (algorithm, proportions, tuning) and the pose it takes at a speed, stride position
  // and gradient.
  /**
   * @typedef {Object} Tuning
   * @property {number} bend Scales every joint's angle (1 = as the algorithm gives).
   * @property {number} walkRunKmh The pace at which walking changes to running: walking speeds are stretched so that this one is drawn where the algorithms change from walking to running (CHANGE_KMH), and the step rate changes with it.
   * @property {number} fullestBendKmh The pace drawn as a sprint: running speeds are stretched so that this one gets the fullest bend.
   * @property {number | null} maxLeanDeg The trunk's forward lean at the fullest bend on level ground, in degrees; null keeps the algorithm's own.
   * @property {number} footSlide How far a foot slides back on the ground before it lifts, as a share of the algorithm's own (1).
   * @property {number} standingArmBendDeg How far the arms are held away from the body when standing still, in degrees (0: hanging straight).
   * @property {number} walkClimbDeg The slope, in degrees up or down, from which the figure climbs on its hands and feet rather than walks.
   */

  /** @type {Tuning} */
  const DEFAULT_TUNING = {
    bend: 1, walkRunKmh: CHANGE_KMH, fullestBendKmh: TOP_KMH, maxLeanDeg: null, footSlide: 1, standingArmBendDeg: 0,
    walkClimbDeg: 70
  };

  /** The gradient of the fullest uphill or downhill change of gait. */
  const STEEPEST = 0.2;

  /**
   * @typedef {Object} FigureSetup
   * @property {AlgorithmId} [algorithm]
   * @property {Proportions} [proportions]
   * @property {Partial<Tuning>} [tuning]
   */

  /**
   * A figure with its algorithm, proportions and tuning. pose() gives the joint angles (level 1) for a
   * speed, stride position and gradient; points() turns a pose into the figure's points. Both are pure: an
   * animation calls them each frame with the stride position of a StrideClock.
   */
  class FigureModel {
    /**
     * @readonly
     * @type {AlgorithmId}
     */
    algorithm;

    /**
     * @readonly
     * @type {Proportions}
     */
    proportions;

    /**
     * @readonly
     * @type {Tuning}
     */
    tuning;

    /**
     * @readonly
     * @type {Body}
     */
    body;

    /** @param {FigureSetup} [setup] */
    constructor(setup = {}) {
      this.algorithm = setup.algorithm ?? 'curves';
      this.proportions = setup.proportions ?? STANDARD_PROPORTIONS;
      this.tuning = { ...DEFAULT_TUNING, ...(setup.tuning ?? {}) };
      this.body = bodyFromProportions(this.proportions);
    }

    /**
     * Whether the figure climbs on a gradient (rise over run, uphill positive; a wall is any very large one or
     * Infinity): from walkClimbDeg up or down.
     * @param {number} gradient
     * @returns {boolean}
     */
    climbs(gradient) {
      return Math.abs(Math.atan(gradient) / DEG) >= this.tuning.walkClimbDeg - 1e-9;
    }

    /**
     * Strides a second at a speed on a gradient: how fast the stride position goes round. A climbing stride is
     * four moves, one of each hand and foot.
     * @param {number} speedKmh
     * @param {number} [gradient]
     * @returns {number}
     */
    stridesPerSecond(speedKmh, gradient = 0) {
      return this.climbs(gradient) ? climbStridesPerSecond(speedKmh) : stridesPerSecond(speedKmh, this.tuning.walkRunKmh);
    }

    /**
     * Ground covered in one stride, along the ground, in standing heights. Climbing or not, strides a second
     * times the stride length is the speed.
     * @param {number} speedKmh
     * @param {number} [gradient]
     * @returns {number}
     */
    strideLength(speedKmh, gradient = 0) {
      return this.climbs(gradient) ? climbStrideLength(speedKmh) : strideLength(speedKmh, this.tuning.walkRunKmh);
    }

    /**
     * The joint angles at a speed (km/h), stride position (0..1, 0 = the near foot lands) and gradient
     * (rise over run, uphill positive; a wall is any very large one or Infinity).
     * @param {number} speedKmh
     * @param {number} stridePosition
     * @param {number} [gradient]
     * @returns {Pose}
     */
    pose(speedKmh, stridePosition, gradient = 0) {
      const t = this.tuning;
      const drawnKmh = effectiveSpeed(Math.max(0, speedKmh), t.fullestBendKmh, t.walkRunKmh);
      const position = wrap(stridePosition);
      if (this.climbs(gradient)) {
        return climbPose(this.body, Math.atan(gradient) / DEG, Math.max(0, speedKmh), position);
      }
      const pose = this.tunedPose(drawnKmh, position, t.footSlide);
      if (t.footSlide !== 1 && this.algorithm !== 'footpath') {
        keepFeetDown(pose, this.tunedPose(drawnKmh, position, 1), this.body);
      }
      standingArms(pose, drawnKmh, t.standingArmBendDeg, this.body);
      onSlope(pose, gradient, drawnKmh);
      if (this.algorithm === 'flatcurves') {
        holdFlat(pose, drawnKmh, position, gradient, t.footSlide);
      }
      return landingFlat(pose, this.body, gradient);
    }

    /**
     * The algorithm's pose with the bend and the forward lean.
     * @private
     * @param {number} drawnKmh
     * @param {number} position
     * @param {number} footSlide
     * @returns {Pose}
     */
    tunedPose(drawnKmh, position, footSlide) {
      const t = this.tuning;
      const pose = algorithmPose(this.algorithm, drawnKmh, position, this.body, footSlide);
      const g = t.bend;
      if (g !== 1) {
        pose.lean *= g;
        pose.neck *= g;
        for (const key of /** @type {const} */ (['shoulder', 'elbow', 'hip', 'knee', 'ankle'])) {
          pose[key] = [pose[key][0] * g, pose[key][1] * g];
        }
      }
      if (t.maxLeanDeg !== null) {
        const top = algorithmPose(this.algorithm, TOP_KMH, 0, this.body, 1).lean * g;
        changeLean(pose, (top > 0.01 ? pose.lean * t.maxLeanDeg / top : 0) - pose.lean);
      }
      return pose;
    }

    /**
     * The figure's points for a pose: one from pose(), or one set by hand.
     * @param {Pose} pose
     * @param {number} [gradient]
     * @returns {FigurePoints}
     */
    points(pose, gradient = 0) {
      return skeleton(pose, this.body, gradient);
    }

    /**
     * @param {number} speedKmh
     * @param {number} stridePosition
     * @param {number} [gradient]
     * @returns {FigurePoints}
     */
    pointsAt(speedKmh, stridePosition, gradient = 0) {
      return this.points(this.pose(speedKmh, stridePosition, gradient), gradient);
    }
  }

  /**
   * How far a foot is held by keepFeetDown, as shares of the leg's length: fully while it is no higher than
   * the first above the ground and not at all from the second; and from not at all with the ankle under the
   * hip to fully this far behind it.
   */
  const HOLD_LIFT = [0.05, 0.25], HOLD_BEHIND = 0.15;

  /**
   * The foot slide on a pose whose feet follow no path of their own: a thigh turned further back (or less far)
   * by the slide keeps its foot at the height under the hip it has with no slide, at the same angle, by the
   * bend of its knee. So a foot stays on the ground for as long as it does with no slide, and lifts further
   * back (or nearer). Where even a straight leg cannot reach that far back, the thigh turns back only as far as
   * a straight leg reaches. The hold is for a foot down behind the hip: it fades out as the foot lifts and as
   * it comes forward under the hip, so a foot in the air or in front follows the slide alone.
   * @param {Pose} pose
   * @param {Pose} unslid
   * @param {Body} body
   */
  function keepFeetDown(pose, unslid, body) {
    const T = body.thigh, S = body.shank;
    const low = skeleton(unslid, body).legs.map((leg) => Math.min(leg.ankle.y, leg.toe.y));
    for (let i = 0; i < 2; i++) {
      const unslidThigh = unslid.hip[i] - unslid.lean;
      const unslidShank = unslidThigh - unslid.knee[i];
      const ankleX = T * Math.sin(unslidThigh * DEG) + S * Math.sin(unslidShank * DEG);
      const hold = (1 - smoothstep(HOLD_LIFT[0] * (T + S), HOLD_LIFT[1] * (T + S), low[i]))
        * smoothstep(0, -HOLD_BEHIND * (T + S), ankleX);
      if (hold === 0) {
        continue;
      }
      const thigh = pose.hip[i] - pose.lean;
      const footAngle = unslidShank + 90 + unslid.ankle[i];
      const ankleY = -T * Math.cos(unslidThigh * DEG) - S * Math.cos(unslidShank * DEG);
      // The shank's angle that puts the ankle at that height, turned back.
      let leg = thigh, shank = -Math.acos(clamp((-ankleY - T * Math.cos(thigh * DEG)) / S, -1, 1)) / DEG;
      if (shank > thigh) {
        leg = -Math.acos(clamp(-ankleY / (T + S), -1, 1)) / DEG;
        shank = leg;
      }
      pose.hip[i] = lerp(pose.hip[i], leg + pose.lean, hold);
      pose.knee[i] = lerp(pose.knee[i], leg - shank, hold);
      pose.ankle[i] = lerp(pose.ankle[i], footAngle - 90 - shank, hold);
    }
  }

  /**
   * The arms held a little away from the body when standing, so they show: the front upper arm turned a quarter
   * of the bend forward and its elbow bent by the bend, and the back upper arm turned back until its elbow is
   * two thirds as far behind the body as the front hand is in front of it, with the back hand in front of that
   * elbow, half as far behind the body. It fades out as the figure starts to move.
   * @param {Pose} pose
   * @param {number} speedKmh
   * @param {number} bendDeg
   * @param {Body} body
   */
  function standingArms(pose, speedKmh, bendDeg, body) {
    const share = 1 - movingShare(speedKmh / 3.6);
    const still = bendDeg * share;
    if (still === 0) {
      return;
    }
    const front = pose.shoulder[0] + 0.25 * still, frontElbow = pose.elbow[0] + still;
    const ahead = body.upperArm * Math.sin(front * DEG) + body.forearm * Math.sin((front + frontElbow) * DEG);
    const behind = 2 * ahead / 3;
    const back = -Math.asin(clamp(behind / body.upperArm, -1, 1)) / DEG;
    const backForearm = Math.asin(clamp(behind / 2 / body.forearm, -1, 1)) / DEG;
    pose.shoulder = [front, lerp(pose.shoulder[1], back, share)];
    pose.elbow = [frontElbow, lerp(pose.elbow[1], backForearm - back, share)];
  }

  /**
   * Changes a pose's lean, keeping the legs' angle to the ground and the head as upright as before.
   * @param {Pose} pose
   * @param {number} change
   */
  function changeLean(pose, change) {
    pose.lean += change;
    pose.neck -= 0.5 * change;
    pose.hip = [pose.hip[0] + change, pose.hip[1] + change];
  }

  /**
   * The stride on a slope. The legs' stride turns half way towards the slope, and the ankles keep each foot
   * at its level-ground angle to the ground, so a foot that lies flat on level ground lies flat on the slope.
   * Uphill the trunk leans into the hill and the knees drive higher; downhill the trunk is more upright and
   * the knees are softer as the foot lands.
   * @param {Pose} pose
   * @param {number} gradient
   * @param {number} speedKmh
   * @returns {Pose}
   */
  function onSlope(pose, gradient, speedKmh) {
    if (!gradient) {
      return pose;
    }
    const slope = Math.atan(gradient) / DEG;
    const move = movingShare(speedKmh / 3.6);
    const up = clamp(gradient / STEEPEST, 0, 1) * move, down = clamp(-gradient / STEEPEST, 0, 1) * move;
    const turned = 0.5 * move * slope;
    changeLean(pose, 9 * up - 6 * down);
    for (let i = 0; i < 2; i++) {
      let thigh = pose.hip[i] - pose.lean;
      const foot = thigh - pose.knee[i] + pose.ankle[i] + slope; // the foot's angle, turned to the slope
      thigh += turned;
      if (thigh > 0) {
        thigh *= 1 + 0.3 * up + 0.1 * down;
      }
      pose.hip[i] = thigh + pose.lean;
      pose.knee[i] = pose.knee[i] * (1 + 0.2 * up) + 8 * down;
      pose.ankle[i] = foot - (thigh - pose.knee[i]);
    }
    return pose;
  }

  // Where in its stride the near foot of the Gait curves first touches the ground, found by stepping
  // through the stride (walking, the other foot is still on the ground just after the curves' landing).
  const touchdowns = new Map();

  /**
   * @param {number} speedKmh
   * @param {number} gradient
   * @param {number} footSlide
   * @returns {number}
   */
  function curvesTouchdown(speedKmh, gradient, footSlide) {
    const key = Math.round(speedKmh * 20) + ':' + Math.round(gradient * 1000) + ':' + Math.round(footSlide * 100);
    const known = touchdowns.get(key);
    if (known !== undefined) {
      return known;
    }
    let found = 0;
    for (let k = 0; k < 90; k++) {
      const p = -0.15 + k * 0.005;
      const pose = onSlope(curvePose(speedKmh, wrap(p), footSlide), gradient, speedKmh);
      const leg = skeleton(pose, DEFAULT_BODY, gradient).legs[0];
      if (Math.min(leg.ankle.y - gradient * leg.ankle.x, leg.toe.y - gradient * leg.toe.x) < 0.003) {
        found = p;
        break;
      }
    }
    touchdowns.set(key, found);
    return found;
  }

  /**
   * Gait curves, with each foot held flat on the ground from its touchdown for half as long as Foot path's
   * lies flat: the ankle turns the foot flat to the slope as it comes down, then eases back into the curves'
   * roll onto the toes.
   * @param {Pose} pose
   * @param {number} speedKmh
   * @param {number} position
   * @param {number} gradient
   * @param {number} footSlide
   * @returns {Pose}
   */
  function holdFlat(pose, speedKmh, position, gradient, footSlide) {
    const v = speedKmh / 3.6, move = movingShare(v);
    if (move <= 0) {
      return pose;
    }
    const hold = 0.5 * footPathFlatShare(v, footSlide), touch = curvesTouchdown(speedKmh, gradient, footSlide);
    const slope = Math.atan(gradient) / DEG;
    for (let i = 0; i < 2; i++) {
      let p = wrap(position + 0.5 * i);
      if (p > 0.75) {
        p -= 1;
      }
      const w = move * smoothstep(touch - 0.05, touch, p) * (1 - smoothstep(touch + hold, touch + hold + 0.05, p));
      const flat = slope + pose.knee[i] - (pose.hip[i] - pose.lean);
      pose.ankle[i] = lerp(pose.ankle[i], flat, w);
    }
    return pose;
  }

  /**
   * A foot comes down flat: as its heel nears the ground, toes raised to the slope are brought down to it.
   * A heel raised behind (the push-off) is left as it is.
   * @param {Pose} pose
   * @param {Body} body
   * @param {number} gradient
   * @returns {Pose}
   */
  function landingFlat(pose, body, gradient) {
    const points = skeleton(pose, body, gradient);
    const slope = Math.atan(gradient) / DEG;
    for (let i = 0; i < 2; i++) {
      const leg = points.legs[i];
      const pitch = Math.atan2(leg.toe.y - leg.ankle.y, leg.toe.x - leg.ankle.x) / DEG - slope;
      const heel = leg.ankle.y - gradient * leg.ankle.x;
      if (pitch > 0) {
        pose.ankle[i] -= pitch * (1 - smoothstep(0.01, 0.06, heel));
      }
    }
    return pose;
  }

  // ---- drawing: From the figure's points to what a display draws: strokes and circles in view units, in a style.
  /**
   * @typedef {Object} Style
   * @property {string} id
   * @property {string} name
   * @property {string} note
   * @property {number} strokeWidth Stroke width, in standing heights.
   * @property {boolean} openHead An open (ringed) head rather than a solid one.
   * @property {number} farOpacity Opacity of the far arm and leg, drawn as one layer.
   * @property {number} outline Width of the outline drawn on each side of the near arm and leg, in standing heights (0: none).
   * @property {boolean} nearAccent The near arm and leg take the accent colour.
   */

  /** @type {readonly Style[]} */
  const STYLES = [
    { id: 'line', name: 'Line', note: 'One round stroke, solid head.',
      strokeWidth: 0.07, openHead: false, farOpacity: 1, outline: 0, nearAccent: false },
    { id: 'depth', name: 'Line with depth', note: 'The far arm and leg are drawn fainter, so the two sides read apart.',
      strokeWidth: 0.07, openHead: false, farOpacity: 0.45, outline: 0, nearAccent: false },
    { id: 'fine', name: 'Fine line', note: 'A thinner stroke and an open head.',
      strokeWidth: 0.045, openHead: true, farOpacity: 1, outline: 0, nearAccent: false },
    { id: 'pictogram', name: 'Pictogram', note: 'The Line style, with the near arm and leg outlined in black.',
      strokeWidth: 0.07, openHead: false, farOpacity: 1, outline: 0.035, nearAccent: false },
    { id: 'finedepth', name: 'Fine line depth', note: 'The Fine line style, with the far arm and leg drawn fainter.',
      strokeWidth: 0.045, openHead: true, farOpacity: 0.45, outline: 0, nearAccent: false },
    { id: 'twotone', name: 'Two colours', note: 'The near arm and leg take the second colour, the far ones are fainter.',
      strokeWidth: 0.07, openHead: false, farOpacity: 0.5, outline: 0, nearAccent: true }
  ];

  /**
   * @param {string} id
   * @returns {Style}
   */
  function styleById(id) {
    return STYLES.find((s) => s.id === id) ?? STYLES[0];
  }

  /**
   * The box a figure is drawn in, in view units: standing heights, x forward, y DOWN, the ground at the
   * hip's foot at y = 0. A display scales it to its own pixels.
   * @typedef {Object} ViewBox
   * @property {number} x
   * @property {number} y
   * @property {number} width
   * @property {number} height
   */

  /** @type {ViewBox} */
  const VIEW_BOX = { x: -0.62, y: -1.1, width: 1.18, height: 1.16 };

  /** No stroke is drawn thinner than this many pixels, and no head smaller than MIN_HEAD_PX in radius. */
  const MIN_STROKE_PX = 1.3;
  const MIN_HEAD_PX = 1.5;

  /**
   * Which colour an item takes: the figure's, its second colour, or the outline's (black).
   * @typedef {'main' | 'accent' | 'outline'} Ink
   */

  /**
   * The far layer is drawn first, as one layer at the style's farOpacity; then the body, then the near side.
   * @typedef {'far' | 'body' | 'near'} Layer
   */

  /**
   * A polyline with round caps and joins, in view units (y down).
   * @typedef {Object} StrokeItem
   * @property {'stroke'} kind
   * @property {Layer} layer
   * @property {Ink} ink
   * @property {number} width
   * @property {Point[]} points
   */

  /**
   * A circle in view units (y down): filled when strokeWidth is null, else a ring of that width.
   * @typedef {Object} CircleItem
   * @property {'circle'} kind
   * @property {Layer} layer
   * @property {Ink} ink
   * @property {Point} center
   * @property {number} radius
   * @property {number | null} strokeWidth
   */

  /**
   * @typedef {StrokeItem | CircleItem} DrawItem
   */

  /**
   * @typedef {Object} FigureDrawing
   * @property {ViewBox} viewBox
   * @property {number} farOpacity
   * @property {DrawItem[]} items In drawing order.
   */

  /**
   * A figure's points in view units (y down).
   * @param {Point} p
   * @returns {Point}
   */
  function view(p) {
    return { x: p.x, y: -p.y };
  }

  /**
   * What to draw for the points, in a style. pxPerHeight is the pixels a standing height is drawn at, so
   * that strokes stay at least MIN_STROKE_PX wide at small sizes.
   * @param {FigurePoints} points
   * @param {Style} style
   * @param {number} pxPerHeight
   * @returns {FigureDrawing}
   */
  function drawFigure(points, style, pxPerHeight) {
    const px = Math.max(pxPerHeight || 100, 1);
    const width = Math.max(style.strokeWidth, MIN_STROKE_PX / px);

    /** @type {DrawItem[]} */
    const items = [];
    const stroke = (/** @type {Layer} */ layer, /** @type {Ink} */ ink, /** @type {number} */ w, /** @type {Point[]} */ pts) => {
      items.push({ kind: 'stroke', layer, ink, width: w, points: pts.map(view) });
    };
    const legPoints = (/** @type {number} */ i) => [points.hip, points.legs[i].knee, points.legs[i].ankle, points.legs[i].toe];
    const armPoints = (/** @type {number} */ i) => [points.shoulder, points.arms[i].elbow, points.arms[i].hand];
    stroke('far', 'main', width, armPoints(1));
    stroke('far', 'main', width, legPoints(1));
    stroke('body', 'main', width, [points.hip, points.shoulder]);
    stroke('body', 'main', width, [points.shoulder, points.neckTop]);
    const r = Math.max(points.headRadius, MIN_HEAD_PX / px);
    const center = { x: points.neckTop.x + points.headDirection.x * r, y: points.neckTop.y + points.headDirection.y * r };
    items.push(style.openHead
      ? { kind: 'circle', layer: 'body', ink: 'main', center: view(center), radius: r - width / 2, strokeWidth: width }
      : { kind: 'circle', layer: 'body', ink: 'main', center: view(center), radius: r, strokeWidth: null });

    /** @type {Ink} */
    const near = style.nearAccent ? 'accent' : 'main';
    if (style.outline > 0) {
      stroke('near', 'outline', width + 2 * style.outline, legPoints(0));
    }
    stroke('near', near, width, legPoints(0));
    if (style.outline > 0) {
      stroke('near', 'outline', width + 2 * style.outline, armPoints(0));
    }
    stroke('near', near, width, armPoints(0));
    return { viewBox: VIEW_BOX, farOpacity: style.farOpacity, items };
  }

  // ---- svg: SVG of a figure drawing: markup for a page, a still file, and a looped stride as an animated file.
  /**
   * @typedef {Object} SvgColours
   * @property {string} main
   * @property {string} accent
   * @property {string} outline
   * @property {string | null} background A background filling the view box, or null for none.
   */

  /**
   * Colours for markup inside a page: the element's color, and the CSS variable --fig-accent.
   * @type {SvgColours}
   */
  const PAGE_COLOURS = {
    main: 'currentColor', accent: 'var(--fig-accent, currentColor)', outline: '#000', background: null
  };

  /** @returns {string} */
  function viewBoxAttribute() {
    return [VIEW_BOX.x, VIEW_BOX.y, VIEW_BOX.width, VIEW_BOX.height].join(' ');
  }

  /**
   * @param {number} n
   * @returns {string}
   */
  function num(n) {
    return String(Math.round(n * 1000) / 1000);
  }

  /**
   * @param {Point[]} points
   * @returns {string}
   */
  function pathData(points) {
    return 'M' + points.map((p) => num(p.x) + ' ' + num(p.y)).join('L');
  }

  /**
   * The markup of a drawing, for an <svg> whose viewBox is viewBoxAttribute().
   * @param {FigureDrawing} drawing
   * @param {Partial<SvgColours>} [colours]
   * @returns {string}
   */
  function figureSvgMarkup(drawing, colours = {}) {
    /** @type {SvgColours} */
    const c = { ...PAGE_COLOURS, ...colours };
    const ink = (/** @type {Ink} */ i) => (i === 'main' ? c.main : i === 'accent' ? c.accent : c.outline);
    let far = '', rest = '';
    for (const item of drawing.items) {
      /** @type {string} */
      let s;
      if (item.kind === 'stroke') {
        s = '<path d="' + pathData(item.points) + '" stroke="' + ink(item.ink) + '" stroke-width="' + num(item.width) + '"/>';
      }
      else if (item.strokeWidth === null) {
        s = '<circle cx="' + num(item.center.x) + '" cy="' + num(item.center.y) + '" r="' + num(item.radius) +
          '" fill="' + ink(item.ink) + '" stroke="none"/>';
      }
      else {
        s = '<circle cx="' + num(item.center.x) + '" cy="' + num(item.center.y) + '" r="' + num(item.radius) +
          '" stroke="' + ink(item.ink) + '" stroke-width="' + num(item.strokeWidth) + '"/>';
      }
      if (item.layer === 'far') {
        far += s;
      }
      else {
        rest += s;
      }
    }
    if (far && drawing.farOpacity < 1) {
      far = '<g opacity="' + drawing.farOpacity + '">' + far + '</g>';
    }
    return '<g fill="none" stroke-linecap="round" stroke-linejoin="round">' + far + rest + '</g>';
  }

  /**
   * @typedef {Object} SvgOptions
   * @property {number} heightPx The file's height in pixels; its width follows the view box.
   * @property {Partial<SvgColours>} [colours]
   * @property {number | null} [groundGradient] Draws the ground line at this gradient (rise over run; a wall is any very large one or Infinity), or none when null or left out.
   */

  /**
   * @param {number} heightPx
   * @returns {number}
   */
  function pxPerHeight(heightPx) {
    return heightPx / VIEW_BOX.height;
  }

  /**
   * @param {number} gradient
   * @param {number} px
   * @param {string} main
   * @returns {string}
   */
  function groundMarkup(gradient, px, main) {
    let x0 = VIEW_BOX.x, x1 = VIEW_BOX.x + VIEW_BOX.width, y0 = -gradient * x0, y1 = -gradient * x1;
    if (Math.abs(gradient) > 1) {                  // steeper than 45 degrees: across the box from top to bottom
      y0 = VIEW_BOX.y; y1 = VIEW_BOX.y + VIEW_BOX.height; x0 = -y0 / gradient; x1 = -y1 / gradient;
    }
    return '<path d="M' + num(x0) + ' ' + num(y0) + 'L' + num(x1) + ' ' + num(y1) +
      '" fill="none" stroke="' + main + '" stroke-opacity="0.5" stroke-width="' + num(Math.max(0.008, 1 / px)) + '"/>';
  }

  /**
   * @param {SvgOptions} options
   * @param {string} inner
   * @returns {string}
   */
  function svgFile(options, inner) {
    /** @type {SvgColours} */
    const c = { ...PAGE_COLOURS, ...(options.colours ?? {}) };
    const width = Math.round(options.heightPx * VIEW_BOX.width / VIEW_BOX.height);
    const back = c.background
      ? '<rect x="' + num(VIEW_BOX.x) + '" y="' + num(VIEW_BOX.y) + '" width="' + num(VIEW_BOX.width) + '" height="' +
        num(VIEW_BOX.height) + '" fill="' + c.background + '"/>'
      : '';
    const ground = options.groundGradient == null ? '' : groundMarkup(options.groundGradient, pxPerHeight(options.heightPx), c.main);
    return '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<svg xmlns="http://www.w3.org/2000/svg" width="' + width + '" height="' + options.heightPx + '" viewBox="' +
      viewBoxAttribute() + '">' + back + ground + inner + '</svg>\n';
  }

  /**
   * A still SVG file of the points. Give colours: a file has no page CSS to take currentColor from.
   * @param {FigurePoints} points
   * @param {Style} style
   * @param {SvgOptions} options
   * @returns {string}
   */
  function figureSvg(points, style, options) {
    const drawing = drawFigure(points, style, pxPerHeight(options.heightPx));
    return svgFile(options, figureSvgMarkup(drawing, options.colours));
  }

  /**
   * An SVG file of a looped stride: frames are the points at evenly spaced stride positions, shown one at a
   * time over durationSeconds by SMIL. Where SMIL does not run, the first frame is shown.
   * @param {FigurePoints[]} frames
   * @param {Style} style
   * @param {number} durationSeconds
   * @param {SvgOptions} options
   * @returns {string}
   */
  function animatedFigureSvg(frames, style, durationSeconds, options) {
    const px = pxPerHeight(options.heightPx), n = frames.length;
    const keyTimes = frames.map((_, i) => num(i / n)).join(';');
    let inner = '';
    frames.forEach((points, i) => {
      const values = frames.map((_, j) => (j === i ? 'inline' : 'none')).join(';');
      inner += '<g' + (i === 0 ? '' : ' display="none"') + '>' +
        '<animate attributeName="display" values="' + values + '" keyTimes="' + keyTimes + '" dur="' + num(durationSeconds) +
        's" calcMode="discrete" repeatCount="indefinite"/>' +
        figureSvgMarkup(drawFigure(points, style, px), options.colours) + '</g>';
    });
    return svgFile(options, inner);
  }

  // ---- apng: An animated PNG from PNG frames of one size: the frames' image data, each with its own frame control.
  /** @type {Uint32Array} */
  const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) {
        c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
      }
      t[n] = c >>> 0;
    }
    return t;
  })();

  /**
   * @param {Uint8Array} bytes
   * @returns {number}
   */
  function crc32(bytes) {
    let c = 0xFFFFFFFF;
    for (let i = 0; i < bytes.length; i++) {
      c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    }
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  /**
   * @param {number} n
   * @returns {number[]}
   */
  function u32(n) { return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]; }

  /**
   * @param {number} n
   * @returns {number[]}
   */
  function u16(n) { return [(n >>> 8) & 255, n & 255]; }

  /**
   * @param {string} type
   * @param {Uint8Array} data
   * @returns {Uint8Array}
   */
  function chunk(type, data) {
    const body = new Uint8Array(4 + data.length);
    for (let i = 0; i < 4; i++) {
      body[i] = type.charCodeAt(i);
    }
    body.set(data, 4);
    const out = new Uint8Array(12 + data.length);
    out.set(u32(data.length), 0);
    out.set(body, 4);
    out.set(u32(crc32(body)), 8 + data.length);
    return out;
  }

  /**
   * @typedef {Object} PngChunk
   * @property {string} type
   * @property {Uint8Array} data
   */

  /**
   * @param {Uint8Array} png
   * @returns {PngChunk[]}
   */
  function pngChunks(png) {
    /** @type {PngChunk[]} */
    const out = [];
    const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
    let at = 8;
    while (at + 8 <= png.length) {
      const length = view.getUint32(at);
      const type = String.fromCharCode(png[at + 4], png[at + 5], png[at + 6], png[at + 7]);
      out.push({ type, data: png.subarray(at + 8, at + 8 + length) });
      at += 12 + length;
    }
    return out;
  }

  /**
   * PNG frames of one size joined into an APNG, each shown for delayMs, looped for ever.
   * @param {Uint8Array[]} pngs
   * @param {number} delayMs
   * @returns {Uint8Array}
   */
  function assembleApng(pngs, delayMs) {
    /** @type {Uint8Array[]} */
    const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])];
    const ihdr = pngChunks(pngs[0]).filter((c) => c.type === 'IHDR')[0].data;
    const header = new DataView(ihdr.buffer, ihdr.byteOffset, ihdr.byteLength);
    const width = header.getUint32(0), height = header.getUint32(4);
    parts.push(chunk('IHDR', ihdr));
    parts.push(chunk('acTL', new Uint8Array(u32(pngs.length).concat(u32(0)))));
    let sequence = 0;
    const delay = Math.max(1, Math.round(delayMs));
    pngs.forEach((png, i) => {
      parts.push(chunk('fcTL', new Uint8Array(( /** @type {number[]} */([])).concat(u32(sequence++), u32(width), u32(height), u32(0), u32(0), u16(delay), u16(1000), [0, 0]))));
      for (const c of pngChunks(png)) {
        if (c.type !== 'IDAT') {
          continue;
        }
        if (i === 0) {
          parts.push(chunk('IDAT', c.data));
        }
        else {
          const data = new Uint8Array(4 + c.data.length);
          data.set(u32(sequence++), 0);
          data.set(c.data, 4);
          parts.push(chunk('fdAT', data));
        }
      }
    });
    parts.push(chunk('IEND', new Uint8Array(0)));
    const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
    let at = 0;
    for (const p of parts) {
      out.set(p, at);
      at += p.length;
    }
    return out;
  }

  // ---- animation: A figure in motion: a model, a stride clock and what is shown, for a display's frame callback.
  /**
   * Call frame(seconds since the last frame) from the display's frame callback (requestAnimationFrame,
   * Choreographer, CADisplayLink, a server's frame loop) and draw the points it gives. While paused the
   * figure holds its stride position, which may still be set by hand (a slider); stop() goes back to the
   * resting position.
   */
  class FigureAnimation {
    /** @type {FigureModel} */
    model;

    /** @type {number} */
    speedKmh;

    /** @type {number} */
    gradient;

    /** 1 = real time, 0.5 = half speed. */
    rate = 1;
    playing = false;

    /**
     * @readonly
     * @type {number}
     */
    restingPosition;

    /**
     * @readonly
     * @type {StrideClock}
     */
    clock;

    /**
     * @param {FigureModel} model
     * @param {number} speedKmh
     * @param {number} [gradient]
     * @param {number} [restingPosition]
     */
    constructor(model, speedKmh, gradient = 0, restingPosition = 0) {
      this.model = model;
      this.speedKmh = speedKmh;
      this.gradient = gradient;
      this.restingPosition = restingPosition;
      this.clock = new StrideClock(restingPosition);
    }
    get stridePosition() { return this.clock.position; }
    set stridePosition(position) { this.clock.reset(position); }
    play() { this.playing = true; }
    pause() { this.playing = false; }
    stop() { this.playing = false; this.clock.reset(this.restingPosition); }

    /**
     * The pose shown after seconds more of the animation (none move it while paused).
     * @param {number} seconds
     * @returns {Pose}
     */
    poseAfter(seconds) {
      if (this.playing) {
        this.clock.reset(this.clock.position + seconds * this.model.stridesPerSecond(this.speedKmh, this.gradient) * this.rate);
      }
      return this.model.pose(this.speedKmh, this.clock.position, this.gradient);
    }

    /**
     * The points shown after seconds more of the animation.
     * @param {number} seconds
     * @returns {FigurePoints}
     */
    frame(seconds) {
      return this.model.points(this.poseAfter(seconds), this.gradient);
    }

    /**
     * The points at count evenly spaced stride positions of one stride, from the current one: the frames of a
     * looped animation lasting 1 / model.stridesPerSecond(speedKmh, gradient) seconds.
     * @param {number} count
     * @returns {FigurePoints[]}
     */
    loopFrames(count) {
      const start = this.clock.position;

      /** @type {FigurePoints[]} */
      const out = [];
      for (let i = 0; i < count; i++) {
        out.push(this.model.pointsAt(this.speedKmh, start + i / count, this.gradient));
      }
      return out;
    }
  }

  return {
    NEAR,
    FAR,
    JOINTS,
    standingPose,
    copyPose,
    PROPORTION_KEYS,
    PROPORTION_PRESETS,
    STANDARD_PROPORTIONS,
    DEFAULT_BODY,
    proportionPreset,
    bodyFromProportions,
    HEIGHT_M,
    TOP_KMH,
    CHANGE_KMH,
    StrideClock,
    stepsPerMinute,
    stridesPerSecond,
    strideLength,
    stanceShare,
    effectiveSpeed,
    gaitName,
    ALGORITHMS,
    algorithmInfo,
    FigureModel,
    DEFAULT_TUNING,
    STEEPEST,
    CLIMB,
    climbStance,
    climbStrideLength,
    climbStridesPerSecond,
    FigureAnimation,
    skeleton,
    STYLES,
    VIEW_BOX,
    MIN_STROKE_PX,
    MIN_HEAD_PX,
    styleById,
    drawFigure,
    PAGE_COLOURS,
    viewBoxAttribute,
    figureSvgMarkup,
    figureSvg,
    animatedFigureSvg,
    assembleApng,
    pngChunks,
    crc32
  };
}));
