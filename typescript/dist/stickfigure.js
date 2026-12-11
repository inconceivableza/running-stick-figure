"use strict";
var StickFigure = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from2, except, desc) => {
    if (from2 && typeof from2 === "object" || typeof from2 === "function") {
      for (let key of __getOwnPropNames(from2))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from2[key], enumerable: !(desc = __getOwnPropDesc(from2, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // src/index.ts
  var src_exports = {};
  __export(src_exports, {
    ALGORITHMS: () => ALGORITHMS,
    CHANGE_KMH: () => CHANGE_KMH,
    DEFAULT_BODY: () => DEFAULT_BODY,
    DEFAULT_TUNING: () => DEFAULT_TUNING,
    FAR: () => FAR,
    FigureAnimation: () => FigureAnimation,
    FigureModel: () => FigureModel,
    HEIGHT_M: () => HEIGHT_M,
    JOINTS: () => JOINTS,
    MIN_HEAD_PX: () => MIN_HEAD_PX,
    MIN_STROKE_PX: () => MIN_STROKE_PX,
    NEAR: () => NEAR,
    PAGE_COLOURS: () => PAGE_COLOURS,
    PROPORTION_KEYS: () => PROPORTION_KEYS,
    PROPORTION_PRESETS: () => PROPORTION_PRESETS,
    STANDARD_PROPORTIONS: () => STANDARD_PROPORTIONS,
    STEEPEST: () => STEEPEST,
    STYLES: () => STYLES,
    StrideClock: () => StrideClock,
    TOP_KMH: () => TOP_KMH,
    VIEW_BOX: () => VIEW_BOX,
    algorithmInfo: () => algorithmInfo,
    animatedFigureSvg: () => animatedFigureSvg,
    assembleApng: () => assembleApng,
    bodyFromProportions: () => bodyFromProportions,
    copyPose: () => copyPose,
    crc32: () => crc32,
    drawFigure: () => drawFigure,
    effectiveSpeed: () => effectiveSpeed,
    figureSvg: () => figureSvg,
    figureSvgMarkup: () => figureSvgMarkup,
    gaitName: () => gaitName,
    pngChunks: () => pngChunks,
    proportionPreset: () => proportionPreset,
    skeleton: () => skeleton,
    stanceShare: () => stanceShare,
    standingPose: () => standingPose,
    stepsPerMinute: () => stepsPerMinute,
    strideLength: () => strideLength,
    stridesPerSecond: () => stridesPerSecond,
    styleById: () => styleById,
    viewBoxAttribute: () => viewBoxAttribute
  });

  // src/pose.ts
  var NEAR = 0;
  var FAR = 1;
  function standingPose() {
    return { lean: 0, neck: 0, lift: 0, shoulder: [0, 0], elbow: [0, 0], hip: [0, 0], knee: [0, 0], ankle: [0, 0] };
  }
  function copyPose(p) {
    return {
      lean: p.lean,
      neck: p.neck,
      lift: p.lift,
      shoulder: [p.shoulder[0], p.shoulder[1]],
      elbow: [p.elbow[0], p.elbow[1]],
      hip: [p.hip[0], p.hip[1]],
      knee: [p.knee[0], p.knee[1]],
      ankle: [p.ankle[0], p.ankle[1]]
    };
  }
  var JOINTS = [
    { key: "ankle", name: "Ankle", sided: true, min: -50, max: 45, unit: "degrees" },
    { key: "knee", name: "Knee", sided: true, min: 0, max: 150, unit: "degrees" },
    { key: "hip", name: "Hip", sided: true, min: -45, max: 110, unit: "degrees" },
    { key: "neck", name: "Neck", sided: false, min: -30, max: 30, unit: "degrees" },
    { key: "shoulder", name: "Shoulder", sided: true, min: -90, max: 90, unit: "degrees" },
    { key: "elbow", name: "Elbow", sided: true, min: 0, max: 150, unit: "degrees" },
    { key: "lean", name: "Lean", sided: false, min: -10, max: 30, unit: "degrees" },
    { key: "lift", name: "Lift", sided: false, min: 0, max: 0.15, unit: "heights" }
  ];

  // src/proportions.ts
  var PROPORTION_KEYS = ["head", "neck", "upperArm", "forearm", "trunk", "thigh", "shank", "foot"];
  var PROPORTION_PRESETS = [
    {
      id: "standard",
      name: "Standard",
      note: "About seven heads tall, legs half the height.",
      proportions: { head: 17, neck: 3.5, upperArm: 17, forearm: 17.5, trunk: 30, thigh: 24.5, shank: 24.5, foot: 11.5 }
    },
    {
      id: "athletic",
      name: "Athletic",
      note: "A small head, long legs and a longer reach: a runner's build.",
      proportions: { head: 14, neck: 4, upperArm: 18, forearm: 17, trunk: 29, thigh: 26.5, shank: 27, foot: 11 }
    },
    {
      id: "classical",
      name: "Eight heads",
      note: "The classical figure drawing canon: a head an eighth of the height.",
      proportions: { head: 12.5, neck: 3, upperArm: 19, forearm: 16, trunk: 31, thigh: 25, shank: 25, foot: 13 }
    },
    {
      id: "icon",
      name: "Icon",
      note: "A large head and short limbs, so the figure reads at text size.",
      proportions: { head: 26, neck: 2, upperArm: 15, forearm: 15, trunk: 27, thigh: 22, shank: 22, foot: 13 }
    },
    {
      id: "human",
      name: "Human",
      note: "A longer neck and long arms, the hands reaching to mid-thigh.",
      proportions: { head: 18.5, neck: 5, upperArm: 20, forearm: 19.5, trunk: 29.5, thigh: 24.5, shank: 24.5, foot: 10.5 }
    }
  ];
  function proportionPreset(id) {
    return PROPORTION_PRESETS.find((p) => p.id === id);
  }
  function bodyFromProportions(p) {
    const height = p.head + p.neck + p.trunk + p.thigh + p.shank;
    const k = height > 0 ? 1 / height : 1;
    return {
      thigh: p.thigh * k,
      shank: p.shank * k,
      foot: p.foot * k,
      trunk: p.trunk * k,
      neck: p.neck * k,
      headRadius: p.head * k / 2,
      upperArm: p.upperArm * k,
      forearm: p.forearm * k
    };
  }
  var STANDARD_PROPORTIONS = PROPORTION_PRESETS[0].proportions;
  var DEFAULT_BODY = bodyFromProportions(STANDARD_PROPORTIONS);

  // src/math.ts
  var DEG = Math.PI / 180;
  function clamp(x, low, high) {
    return x < low ? low : x > high ? high : x;
  }
  function lerp(a, b, t) {
    return a + (b - a) * t;
  }
  function smoothstep(edge0, edge1, x) {
    const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }
  function wrap(x) {
    return x - Math.floor(x);
  }
  function wave(x) {
    return Math.cos(2 * Math.PI * x);
  }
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
  function throughKeys(keys, position) {
    const n = keys.length;
    const x = wrap(position) * n;
    const i = Math.floor(x) % n;
    const t = x - Math.floor(x);
    const p0 = keys[(i + n - 1) % n], p1 = keys[i], p2 = keys[(i + 1) % n], p3 = keys[(i + 2) % n];
    return 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t);
  }

  // src/stride.ts
  var HEIGHT_M = 1.75;
  var TOP_KMH = 24;
  var CHANGE_KMH = 7.5;
  function runShare(v) {
    return smoothstep(1.9, 2.4, v);
  }
  function movingShare(v) {
    return smoothstep(0, 0.8, v);
  }
  function stepsPerMinute(speedKmh) {
    const v = speedKmh / 3.6;
    return lerp(60 + 40 * v, 148 + 7 * v, runShare(v));
  }
  function stridesPerSecond(speedKmh) {
    return stepsPerMinute(speedKmh) / 120;
  }
  function strideLength(speedKmh) {
    return speedKmh / 3.6 / HEIGHT_M / stridesPerSecond(speedKmh);
  }
  function walkStance(v) {
    return clamp(0.68 - 0.045 * v, 0.5, 0.7);
  }
  function runStance(v) {
    const vr = Math.max(v, 1.5);
    const contactS = 0.8 * 0.915 / Math.pow(vr, 0.87);
    return clamp(contactS * (148 + 7 * vr) / 120, 0.2, 0.5);
  }
  function stanceShare(v) {
    return lerp(walkStance(v), runStance(v), runShare(v));
  }
  function effectiveSpeed(speedKmh, fullestBendKmh) {
    if (!fullestBendKmh || fullestBendKmh >= TOP_KMH || speedKmh <= CHANGE_KMH) {
      return speedKmh;
    }
    return Math.min(TOP_KMH, CHANGE_KMH + (speedKmh - CHANGE_KMH) * (TOP_KMH - CHANGE_KMH) / (fullestBendKmh - CHANGE_KMH));
  }
  function gaitName(speedKmh) {
    if (speedKmh < 0.5) {
      return "Standing";
    }
    if (speedKmh < 7) {
      return "Walk";
    }
    if (speedKmh < 10) {
      return "Jog";
    }
    if (speedKmh < 15) {
      return "Run";
    }
    if (speedKmh < 19.5) {
      return "Fast run";
    }
    return "Sprint";
  }
  var StrideClock = class {
    constructor(position = 0) {
      this.position = wrap(position);
    }
    /** Moves on by seconds at a speed (rate 0.5 plays at half speed) and gives the new position. */
    advance(seconds, speedKmh, rate = 1) {
      this.position = wrap(this.position + seconds * stridesPerSecond(speedKmh) * rate);
      return this.position;
    }
    reset(position = 0) {
      this.position = wrap(position);
    }
  };

  // src/algorithms.ts
  var ALGORITHMS = [
    {
      id: "eased",
      name: "Eased bend",
      note: "One stride shape, with every joint's bend rising quickly at low speeds and levelling off towards a sprint."
    },
    {
      id: "keys",
      name: "Key poses",
      note: "A walk, a jog, a run and a sprint, each set by hand as eight poses, blended by speed."
    },
    {
      id: "curves",
      name: "Gait curves",
      note: "Each joint follows a curve of its own shaped on measured strides. Walking and running are different strides, changing over near 7.5 km/h."
    },
    {
      id: "flatcurves",
      name: "Curves, flatter",
      note: "Gait curves, with each foot held flat on the ground after it lands for about half as long as Foot path holds it."
    },
    {
      id: "footpath",
      name: "Foot path",
      note: "The feet are placed first: still on the ground while down, lifted higher behind as the speed rises. Hips and knees follow."
    }
  ];
  function algorithmInfo(id) {
    return ALGORITHMS.find((a) => a.id === id);
  }
  function slid(leg, footSlide) {
    return leg.thigh < 0 ? { thigh: leg.thigh * footSlide, knee: leg.knee, ankle: leg.ankle } : leg;
  }
  function buildPose(position, lean, neck, lift, leg, arm) {
    const p0 = wrap(position), p1 = wrap(position + 0.5);
    const l0 = leg(p0), l1 = leg(p1), a0 = arm(p0), a1 = arm(p1);
    return {
      lean,
      neck,
      lift: Math.max(0, lift),
      shoulder: [a0.shoulder, a1.shoulder],
      elbow: [Math.max(0, a0.elbow), Math.max(0, a1.elbow)],
      hip: [l0.thigh + lean, l1.thigh + lean],
      knee: [Math.max(0, l0.knee), Math.max(0, l1.knee)],
      ankle: [l0.ankle, l1.ankle]
    };
  }
  function easedPose(speedKmh, position, footSlide) {
    const b = clamp(Math.pow(Math.max(speedKmh, 0) / TOP_KMH, 0.6), 0, 1.1);
    const leg = (p) => {
      const kick = (1 + wave(p - 0.66)) / 2;
      return slid({
        thigh: b * (14 + 46 * wave(p - 0.86)),
        knee: b * (20 + 105 * kick * kick),
        ankle: b * (-6 + 12 * wave(2 * (p - 0.12)) + 10 * wave(p - 0.05))
      }, footSlide);
    };
    const arm = (p) => ({ shoulder: b * (-6 + 50 * wave(p - 0.36)), elbow: b * (92 + 16 * wave(p - 0.36)) });
    const lean = 16 * b;
    const lift = 0.045 * smoothstep(7, 20, speedKmh) * Math.max(0, wave(2 * (position - 0.43)));
    return buildPose(position, lean, -0.5 * lean, lift, leg, arm);
  }
  var GAITS = [
    {
      kmh: 0,
      lean: 0,
      neck: 0,
      thigh: [0, 0, 0, 0, 0, 0, 0, 0],
      knee: [0, 0, 0, 0, 0, 0, 0, 0],
      ankle: [0, 0, 0, 0, 0, 0, 0, 0],
      shoulder: [0, 0, 0, 0, 0, 0, 0, 0],
      elbow: [0, 0, 0, 0, 0, 0, 0, 0],
      lift: [0, 0, 0, 0]
    },
    {
      kmh: 5,
      lean: 3,
      neck: -2,
      thigh: [24, 14, 0, -12, -20, -12, 10, 26],
      knee: [5, 18, 10, 5, 12, 42, 62, 28],
      ankle: [0, 4, 10, 12, 0, -18, -5, 3],
      shoulder: [-22, -16, -4, 10, 18, 12, -2, -16],
      elbow: [12, 10, 12, 20, 28, 24, 16, 12],
      lift: [0, 0, 0, 0]
    },
    {
      kmh: 8.5,
      lean: 6,
      neck: -3,
      thigh: [24, 10, -6, -18, -20, -4, 18, 28],
      knee: [15, 36, 28, 18, 45, 78, 70, 32],
      ankle: [3, 24, 10, -15, -20, -10, 0, 5],
      shoulder: [-32, -22, -5, 12, 20, 12, -6, -24],
      elbow: [78, 80, 85, 92, 95, 90, 84, 78],
      lift: [0, 0, 0, 0.01]
    },
    {
      kmh: 13,
      lean: 9,
      neck: -4,
      thigh: [28, 8, -14, -26, -18, 8, 32, 38],
      knee: [18, 42, 26, 22, 70, 100, 84, 40],
      ankle: [5, 26, 8, -22, -18, -8, 0, 6],
      shoulder: [-42, -30, -8, 16, 28, 18, -6, -30],
      elbow: [80, 84, 90, 98, 102, 96, 88, 80],
      lift: [0, 0, 4e-3, 0.028]
    },
    {
      kmh: 22,
      lean: 14,
      neck: -7,
      thigh: [30, 2, -24, -30, -8, 30, 58, 56],
      knee: [22, 40, 18, 45, 105, 128, 95, 50],
      ankle: [-2, 20, -20, -28, -15, -5, 0, 0],
      shoulder: [-60, -40, -5, 30, 48, 32, -5, -42],
      elbow: [72, 80, 95, 108, 112, 102, 88, 74],
      lift: [0, 0, 0.03, 0.05]
    }
  ];
  function keyPose(speedKmh, position, footSlide) {
    let i = 0;
    while (i < GAITS.length - 2 && speedKmh > GAITS[i + 1].kmh) {
      i++;
    }
    const g0 = GAITS[i], g1 = GAITS[i + 1];
    const t = clamp((speedKmh - g0.kmh) / (g1.kmh - g0.kmh), 0, 1);
    const mix = (keys, p) => lerp(throughKeys(keys(g0), p), throughKeys(keys(g1), p), t);
    const leg = (p) => slid({
      thigh: mix((g) => g.thigh, p),
      knee: mix((g) => g.knee, p),
      ankle: mix((g) => g.ankle, p)
    }, footSlide);
    const arm = (p) => ({ shoulder: mix((g) => g.shoulder, p), elbow: mix((g) => g.elbow, p) });
    return buildPose(position, lerp(g0.lean, g1.lean, t), lerp(g0.neck, g1.neck, t), mix((g) => g.lift, position * 2), leg, arm);
  }
  function leanFor(v) {
    return movingShare(v) * lerp(1 + 2 * Math.min(v, 2.4), 5 + 1.6 * (Math.max(v, 1.9) - 2), runShare(v));
  }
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
  function slidRunStance(v, footSlide) {
    const d = runStance(v);
    return footSlide === 1 ? d : clamp(d * footSlide, 0.1, 0.6);
  }
  function curvePose(speedKmh, position, footSlide) {
    const v = speedKmh / 3.6, run = runShare(v), move = movingShare(v);
    const vw = Math.min(v, 2.4), vr = Math.max(v, 1.9) - 2, d = slidRunStance(v, footSlide);
    const walk = {
      thigh: [[0.52, -(6 + 9 * vw) * footSlide], [0.87, 14 + 9 * vw]],
      knee: [[0.13, 8 + 7 * vw], [0.4, 4], [0.73, 56 + 9 * vw], [0.97, 3]],
      ankle: [[0.08, -5], [0.46, 11], [0.63, -(12 + 5 * vw)], [0.73, 3]]
    };
    const running = {
      thigh: [[d + 0.04, -(16 + 2.6 * vr) * footSlide], [d + 0.72 * (1 - d), Math.min(66, 22 + 6.5 * vr)]],
      knee: [[0.4 * d, 38 + vr], [0.95 * d, 14 + vr], [d + 0.47 * (1 - d), Math.min(135, 72 + 11 * vr)], [0.97, 12 + 1.5 * vr]],
      ankle: [[0, 8 - 2.5 * vr], [0.5 * d, 22 + 0.8 * vr], [d + 0.02, -(16 + 2.5 * vr)], [d + 0.5 * (1 - d), 3]]
    };
    const mix = (name, p) => move * lerp(throughTurns(walk[name], p), throughTurns(running[name], p), run);
    const leg = (p) => ({ thigh: mix("thigh", p), knee: mix("knee", p), ankle: mix("ankle", p) });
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
  function heelDownShare(v) {
    return lerp(0.58, lerp(0.5, 0.3, smoothstep(2.4, 6.2, v)), runShare(v));
  }
  function footPathStance(v, footSlide) {
    const d = stanceShare(v);
    return footSlide === 1 ? d : clamp(d * footSlide, 0.1, 0.85);
  }
  function footPathFlatShare(v, footSlide) {
    const h = heelDownShare(v);
    return footPathStance(v, footSlide) * (h + 0.25 * (1 - h));
  }
  var MAX_BACK = 0.8;
  function footPathPose(speedKmh, position, body, footSlide) {
    const T = body.thigh, S = body.shank, LEG = T + S;
    const v = speedKmh / 3.6, move = movingShare(v);
    const fast = smoothstep(2.4, 6.2, v);
    const foot = body.foot;
    const reach = LEG * (1 - 3e-3 * move);
    const run = runShare(v);
    const perStance = v / HEIGHT_M / stridesPerSecond(speedKmh);
    const coveredUnslid = perStance * stanceShare(v);
    const landX = Math.min(coveredUnslid * lerp(0.33, 0.24, run), reach * 0.6);
    let d = footPathStance(v, footSlide);
    const longest = Math.max(coveredUnslid, landX + MAX_BACK * reach);
    if (perStance * d > longest) {
      d = longest / perStance;
    }
    const covered = perStance * d;
    const landPitch = move * lerp(-18, lerp(-10, 0, fast), run);
    const leavePitch = move * lerp(50, lerp(64, 72, fast), run);
    const heelOff = heelDownShare(v);
    const midPitch = move * lerp(8, 25, run);
    const peak = move * lerp(0.085 + 0.01 * v, 0.15 + 0.036 * (Math.max(v, 1.9) - 2), run);
    const leaveX = landX - covered + foot - foot * Math.cos(leavePitch * DEG);
    const leaveY = foot * Math.sin(leavePitch * DEG);
    const walkBounce = (p) => 0.015 * wave(2 * (p - 0.29));
    const runBounce = (p) => -lerp(0.016, 0.024, fast) * wave(2 * (p - 0.4 * d));
    const bounce = (p) => move * lerp(walkBounce(p), runBounce(p), run);
    let hipBase = LEG * (1 - 0.012 * move);
    hipBase = Math.min(hipBase, Math.sqrt(reach * reach - landX * landX) - bounce(0));
    const back = Math.min(Math.abs(leaveX), reach * 0.95);
    hipBase = Math.min(hipBase, leaveY + Math.sqrt(reach * reach - back * back) - bounce(d));
    const footAt = (p) => {
      let pitch;
      if (p < d) {
        const s = p / d, heelX = landX - covered * s;
        if (s < 0.14) {
          pitch = landPitch * (1 - smoothstep(0, 0.14, s));
        } else {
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
    const leg = (p) => {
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
  function algorithmPose(id, speedKmh, position, body, footSlide) {
    switch (id) {
      case "eased":
        return easedPose(speedKmh, position, footSlide);
      case "keys":
        return keyPose(speedKmh, position, footSlide);
      case "footpath":
        return footPathPose(speedKmh, position, body, footSlide);
      case "curves":
      case "flatcurves":
      default:
        return curvePose(speedKmh, position, footSlide);
    }
  }

  // src/skeleton.ts
  function down(angle) {
    return { x: Math.sin(angle * DEG), y: -Math.cos(angle * DEG) };
  }
  function from(p, direction, length) {
    return { x: p.x + direction.x * length, y: p.y + direction.y * length };
  }
  function skeleton(pose, body = DEFAULT_BODY, gradient = 0) {
    const hip = { x: 0, y: 0 };
    const shoulder = from(hip, { x: Math.sin(pose.lean * DEG), y: Math.cos(pose.lean * DEG) }, body.trunk);
    const headAngle = pose.lean + pose.neck;
    const headDirection = { x: Math.sin(headAngle * DEG), y: Math.cos(headAngle * DEG) };
    const legs = [];
    const arms = [];
    let lowest = Infinity;
    for (let i = 0; i < 2; i++) {
      const thighAngle = pose.hip[i] - pose.lean;
      const shankAngle = thighAngle - pose.knee[i];
      const knee = from(hip, down(thighAngle), body.thigh);
      const ankle = from(knee, down(shankAngle), body.shank);
      const toe = from(ankle, down(shankAngle + 90 + pose.ankle[i]), body.foot);
      lowest = Math.min(lowest, ankle.y - gradient * ankle.x, toe.y - gradient * toe.x);
      legs.push({ knee, ankle, toe });
      const upperArmAngle = pose.shoulder[i] - pose.lean;
      const elbow = from(shoulder, down(upperArmAngle), body.upperArm);
      arms.push({ elbow, hand: from(elbow, down(upperArmAngle + pose.elbow[i]), body.forearm) });
    }
    const raise = pose.lift - lowest;
    const lifted = (p) => ({ x: p.x, y: p.y + raise });
    const neckTop = from(shoulder, headDirection, body.neck);
    const headCenter = from(neckTop, headDirection, body.headRadius);
    return {
      hip: lifted(hip),
      shoulder: lifted(shoulder),
      neckTop: lifted(neckTop),
      headCenter: lifted(headCenter),
      headRadius: body.headRadius,
      headDirection,
      legs: [0, 1].map((i) => ({ knee: lifted(legs[i].knee), ankle: lifted(legs[i].ankle), toe: lifted(legs[i].toe) })),
      arms: [0, 1].map((i) => ({ elbow: lifted(arms[i].elbow), hand: lifted(arms[i].hand) }))
    };
  }

  // src/model.ts
  var DEFAULT_TUNING = { bend: 1, fullestBendKmh: TOP_KMH, maxLeanDeg: null, footSlide: 1, standingArmBendDeg: 0 };
  var STEEPEST = 0.2;
  var FigureModel = class {
    constructor(setup = {}) {
      var _a, _b, _c;
      this.algorithm = (_a = setup.algorithm) != null ? _a : "curves";
      this.proportions = (_b = setup.proportions) != null ? _b : STANDARD_PROPORTIONS;
      this.tuning = { ...DEFAULT_TUNING, ...(_c = setup.tuning) != null ? _c : {} };
      this.body = bodyFromProportions(this.proportions);
    }
    /** The joint angles at a speed (km/h), stride position (0..1, 0 = the near foot lands) and gradient
     * (rise over run, uphill positive). */
    pose(speedKmh, stridePosition, gradient = 0) {
      const t = this.tuning;
      const drawnKmh = effectiveSpeed(Math.max(0, speedKmh), t.fullestBendKmh);
      const position = wrap(stridePosition);
      const pose = algorithmPose(this.algorithm, drawnKmh, position, this.body, t.footSlide);
      const g = t.bend;
      if (g !== 1) {
        pose.lean *= g;
        pose.neck *= g;
        for (const key of ["shoulder", "elbow", "hip", "knee", "ankle"]) {
          pose[key] = [pose[key][0] * g, pose[key][1] * g];
        }
      }
      if (t.maxLeanDeg !== null) {
        const top = algorithmPose(this.algorithm, TOP_KMH, 0, this.body, t.footSlide).lean * g;
        changeLean(pose, (top > 0.01 ? pose.lean * t.maxLeanDeg / top : 0) - pose.lean);
      }
      standingArms(pose, drawnKmh, t.standingArmBendDeg);
      onSlope(pose, gradient, drawnKmh);
      if (this.algorithm === "flatcurves") {
        holdFlat(pose, drawnKmh, position, gradient, t.footSlide);
      }
      return landingFlat(pose, this.body, gradient);
    }
    /** The figure's points for a pose: one from pose(), or one set by hand. */
    points(pose, gradient = 0) {
      return skeleton(pose, this.body, gradient);
    }
    pointsAt(speedKmh, stridePosition, gradient = 0) {
      return this.points(this.pose(speedKmh, stridePosition, gradient), gradient);
    }
  };
  function standingArms(pose, speedKmh, bendDeg) {
    const still = bendDeg * (1 - movingShare(speedKmh / 3.6));
    if (still === 0) {
      return;
    }
    pose.shoulder = [pose.shoulder[0] + still, pose.shoulder[1] - 0.5 * still];
    pose.elbow = [pose.elbow[0] + still, pose.elbow[1] + still];
  }
  function changeLean(pose, change) {
    pose.lean += change;
    pose.neck -= 0.5 * change;
    pose.hip = [pose.hip[0] + change, pose.hip[1] + change];
  }
  function onSlope(pose, gradient, speedKmh) {
    if (!gradient) {
      return pose;
    }
    const slope = Math.atan(gradient) / DEG;
    const move = movingShare(speedKmh / 3.6);
    const up = clamp(gradient / STEEPEST, 0, 1) * move, down2 = clamp(-gradient / STEEPEST, 0, 1) * move;
    const turned = 0.5 * move * slope;
    changeLean(pose, 9 * up - 6 * down2);
    for (let i = 0; i < 2; i++) {
      let thigh = pose.hip[i] - pose.lean;
      const foot = thigh - pose.knee[i] + pose.ankle[i] + slope;
      thigh += turned;
      if (thigh > 0) {
        thigh *= 1 + 0.3 * up + 0.1 * down2;
      }
      pose.hip[i] = thigh + pose.lean;
      pose.knee[i] = pose.knee[i] * (1 + 0.2 * up) + 8 * down2;
      pose.ankle[i] = foot - (thigh - pose.knee[i]);
    }
    return pose;
  }
  var touchdowns = /* @__PURE__ */ new Map();
  function curvesTouchdown(speedKmh, gradient, footSlide) {
    const key = Math.round(speedKmh * 20) + ":" + Math.round(gradient * 1e3) + ":" + Math.round(footSlide * 100);
    const known = touchdowns.get(key);
    if (known !== void 0) {
      return known;
    }
    let found = 0;
    for (let k = 0; k < 90; k++) {
      const p = -0.15 + k * 5e-3;
      const pose = onSlope(curvePose(speedKmh, wrap(p), footSlide), gradient, speedKmh);
      const leg = skeleton(pose, DEFAULT_BODY, gradient).legs[0];
      if (Math.min(leg.ankle.y - gradient * leg.ankle.x, leg.toe.y - gradient * leg.toe.x) < 3e-3) {
        found = p;
        break;
      }
    }
    touchdowns.set(key, found);
    return found;
  }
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

  // src/animation.ts
  var FigureAnimation = class {
    constructor(model, speedKmh, gradient = 0, restingPosition = 0) {
      /** 1 = real time, 0.5 = half speed. */
      this.rate = 1;
      this.playing = false;
      this.model = model;
      this.speedKmh = speedKmh;
      this.gradient = gradient;
      this.restingPosition = restingPosition;
      this.clock = new StrideClock(restingPosition);
    }
    get stridePosition() {
      return this.clock.position;
    }
    set stridePosition(position) {
      this.clock.reset(position);
    }
    play() {
      this.playing = true;
    }
    pause() {
      this.playing = false;
    }
    stop() {
      this.playing = false;
      this.clock.reset(this.restingPosition);
    }
    /** The pose shown after seconds more of the animation (none move it while paused). */
    poseAfter(seconds) {
      if (this.playing) {
        this.clock.advance(seconds, this.speedKmh, this.rate);
      }
      return this.model.pose(this.speedKmh, this.clock.position, this.gradient);
    }
    /** The points shown after seconds more of the animation. */
    frame(seconds) {
      return this.model.points(this.poseAfter(seconds), this.gradient);
    }
    /** The points at count evenly spaced stride positions of one stride, from the current one: the frames of a
     * looped animation lasting 1 / stridesPerSecond(speedKmh) seconds. */
    loopFrames(count) {
      const start = this.clock.position;
      const out = [];
      for (let i = 0; i < count; i++) {
        out.push(this.model.pointsAt(this.speedKmh, start + i / count, this.gradient));
      }
      return out;
    }
  };

  // src/drawing.ts
  var STYLES = [
    {
      id: "line",
      name: "Line",
      note: "One round stroke, solid head.",
      strokeWidth: 0.07,
      openHead: false,
      farOpacity: 1,
      outline: 0,
      nearAccent: false
    },
    {
      id: "depth",
      name: "Line with depth",
      note: "The far arm and leg are drawn fainter, so the two sides read apart.",
      strokeWidth: 0.07,
      openHead: false,
      farOpacity: 0.45,
      outline: 0,
      nearAccent: false
    },
    {
      id: "fine",
      name: "Fine line",
      note: "A thinner stroke and an open head.",
      strokeWidth: 0.045,
      openHead: true,
      farOpacity: 1,
      outline: 0,
      nearAccent: false
    },
    {
      id: "pictogram",
      name: "Pictogram",
      note: "The Line style, with the near arm and leg outlined in black.",
      strokeWidth: 0.07,
      openHead: false,
      farOpacity: 1,
      outline: 0.035,
      nearAccent: false
    },
    {
      id: "finedepth",
      name: "Fine line depth",
      note: "The Fine line style, with the far arm and leg drawn fainter.",
      strokeWidth: 0.045,
      openHead: true,
      farOpacity: 0.45,
      outline: 0,
      nearAccent: false
    },
    {
      id: "twotone",
      name: "Two colours",
      note: "The near arm and leg take the second colour, the far ones are fainter.",
      strokeWidth: 0.07,
      openHead: false,
      farOpacity: 0.5,
      outline: 0,
      nearAccent: true
    }
  ];
  function styleById(id) {
    var _a;
    return (_a = STYLES.find((s) => s.id === id)) != null ? _a : STYLES[0];
  }
  var VIEW_BOX = { x: -0.62, y: -1.1, width: 1.18, height: 1.16 };
  var MIN_STROKE_PX = 1.3;
  var MIN_HEAD_PX = 1.5;
  function view(p) {
    return { x: p.x, y: -p.y };
  }
  function drawFigure(points, style, pxPerHeight2) {
    const px = Math.max(pxPerHeight2 || 100, 1);
    const width = Math.max(style.strokeWidth, MIN_STROKE_PX / px);
    const items = [];
    const stroke = (layer, ink, w, pts) => {
      items.push({ kind: "stroke", layer, ink, width: w, points: pts.map(view) });
    };
    const legPoints = (i) => [points.hip, points.legs[i].knee, points.legs[i].ankle, points.legs[i].toe];
    const armPoints = (i) => [points.shoulder, points.arms[i].elbow, points.arms[i].hand];
    stroke("far", "main", width, armPoints(1));
    stroke("far", "main", width, legPoints(1));
    stroke("body", "main", width, [points.hip, points.shoulder]);
    stroke("body", "main", width, [points.shoulder, points.neckTop]);
    const r = Math.max(points.headRadius, MIN_HEAD_PX / px);
    const center = { x: points.neckTop.x + points.headDirection.x * r, y: points.neckTop.y + points.headDirection.y * r };
    items.push(style.openHead ? { kind: "circle", layer: "body", ink: "main", center: view(center), radius: r - width / 2, strokeWidth: width } : { kind: "circle", layer: "body", ink: "main", center: view(center), radius: r, strokeWidth: null });
    const near = style.nearAccent ? "accent" : "main";
    if (style.outline > 0) {
      stroke("near", "outline", width + 2 * style.outline, legPoints(0));
    }
    stroke("near", near, width, legPoints(0));
    if (style.outline > 0) {
      stroke("near", "outline", width + 2 * style.outline, armPoints(0));
    }
    stroke("near", near, width, armPoints(0));
    return { viewBox: VIEW_BOX, farOpacity: style.farOpacity, items };
  }

  // src/svg.ts
  var PAGE_COLOURS = {
    main: "currentColor",
    accent: "var(--fig-accent, currentColor)",
    outline: "#000",
    background: null
  };
  function viewBoxAttribute() {
    return [VIEW_BOX.x, VIEW_BOX.y, VIEW_BOX.width, VIEW_BOX.height].join(" ");
  }
  function num(n) {
    return String(Math.round(n * 1e3) / 1e3);
  }
  function pathData(points) {
    return "M" + points.map((p) => num(p.x) + " " + num(p.y)).join("L");
  }
  function figureSvgMarkup(drawing, colours = {}) {
    const c = { ...PAGE_COLOURS, ...colours };
    const ink = (i) => i === "main" ? c.main : i === "accent" ? c.accent : c.outline;
    let far = "", rest = "";
    for (const item of drawing.items) {
      let s;
      if (item.kind === "stroke") {
        s = '<path d="' + pathData(item.points) + '" stroke="' + ink(item.ink) + '" stroke-width="' + num(item.width) + '"/>';
      } else if (item.strokeWidth === null) {
        s = '<circle cx="' + num(item.center.x) + '" cy="' + num(item.center.y) + '" r="' + num(item.radius) + '" fill="' + ink(item.ink) + '" stroke="none"/>';
      } else {
        s = '<circle cx="' + num(item.center.x) + '" cy="' + num(item.center.y) + '" r="' + num(item.radius) + '" stroke="' + ink(item.ink) + '" stroke-width="' + num(item.strokeWidth) + '"/>';
      }
      if (item.layer === "far") {
        far += s;
      } else {
        rest += s;
      }
    }
    if (far && drawing.farOpacity < 1) {
      far = '<g opacity="' + drawing.farOpacity + '">' + far + "</g>";
    }
    return '<g fill="none" stroke-linecap="round" stroke-linejoin="round">' + far + rest + "</g>";
  }
  function pxPerHeight(heightPx) {
    return heightPx / VIEW_BOX.height;
  }
  function groundMarkup(gradient, px, main) {
    const x0 = VIEW_BOX.x, x1 = VIEW_BOX.x + VIEW_BOX.width;
    return '<path d="M' + num(x0) + " " + num(-gradient * x0) + "L" + num(x1) + " " + num(-gradient * x1) + '" fill="none" stroke="' + main + '" stroke-opacity="0.5" stroke-width="' + num(Math.max(8e-3, 1 / px)) + '"/>';
  }
  function svgFile(options, inner) {
    var _a;
    const c = { ...PAGE_COLOURS, ...(_a = options.colours) != null ? _a : {} };
    const width = Math.round(options.heightPx * VIEW_BOX.width / VIEW_BOX.height);
    const back = c.background ? '<rect x="' + num(VIEW_BOX.x) + '" y="' + num(VIEW_BOX.y) + '" width="' + num(VIEW_BOX.width) + '" height="' + num(VIEW_BOX.height) + '" fill="' + c.background + '"/>' : "";
    const ground = options.groundGradient == null ? "" : groundMarkup(options.groundGradient, pxPerHeight(options.heightPx), c.main);
    return '<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="' + width + '" height="' + options.heightPx + '" viewBox="' + viewBoxAttribute() + '">' + back + ground + inner + "</svg>\n";
  }
  function figureSvg(points, style, options) {
    const drawing = drawFigure(points, style, pxPerHeight(options.heightPx));
    return svgFile(options, figureSvgMarkup(drawing, options.colours));
  }
  function animatedFigureSvg(frames, style, durationSeconds, options) {
    const px = pxPerHeight(options.heightPx), n = frames.length;
    const keyTimes = frames.map((_, i) => num(i / n)).join(";");
    let inner = "";
    frames.forEach((points, i) => {
      const values = frames.map((_, j) => j === i ? "inline" : "none").join(";");
      inner += "<g" + (i === 0 ? "" : ' display="none"') + '><animate attributeName="display" values="' + values + '" keyTimes="' + keyTimes + '" dur="' + num(durationSeconds) + 's" calcMode="discrete" repeatCount="indefinite"/>' + figureSvgMarkup(drawFigure(points, style, px), options.colours) + "</g>";
    });
    return svgFile(options, inner);
  }

  // src/apng.ts
  var CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) {
        c = c & 1 ? 3988292384 ^ c >>> 1 : c >>> 1;
      }
      t[n] = c >>> 0;
    }
    return t;
  })();
  function crc32(bytes) {
    let c = 4294967295;
    for (let i = 0; i < bytes.length; i++) {
      c = CRC_TABLE[(c ^ bytes[i]) & 255] ^ c >>> 8;
    }
    return (c ^ 4294967295) >>> 0;
  }
  function u32(n) {
    return [n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255];
  }
  function u16(n) {
    return [n >>> 8 & 255, n & 255];
  }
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
  function pngChunks(png) {
    const out = [];
    const view2 = new DataView(png.buffer, png.byteOffset, png.byteLength);
    let at = 8;
    while (at + 8 <= png.length) {
      const length = view2.getUint32(at);
      const type = String.fromCharCode(png[at + 4], png[at + 5], png[at + 6], png[at + 7]);
      out.push({ type, data: png.subarray(at + 8, at + 8 + length) });
      at += 12 + length;
    }
    return out;
  }
  function assembleApng(pngs, delayMs) {
    const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])];
    const ihdr = pngChunks(pngs[0]).filter((c) => c.type === "IHDR")[0].data;
    const header = new DataView(ihdr.buffer, ihdr.byteOffset, ihdr.byteLength);
    const width = header.getUint32(0), height = header.getUint32(4);
    parts.push(chunk("IHDR", ihdr));
    parts.push(chunk("acTL", new Uint8Array(u32(pngs.length).concat(u32(0)))));
    let sequence = 0;
    const delay = Math.max(1, Math.round(delayMs));
    pngs.forEach((png, i) => {
      parts.push(chunk("fcTL", new Uint8Array([].concat(
        u32(sequence++),
        u32(width),
        u32(height),
        u32(0),
        u32(0),
        u16(delay),
        u16(1e3),
        [0, 0]
      ))));
      for (const c of pngChunks(png)) {
        if (c.type !== "IDAT") {
          continue;
        }
        if (i === 0) {
          parts.push(chunk("IDAT", c.data));
        } else {
          const data = new Uint8Array(4 + c.data.length);
          data.set(u32(sequence++), 0);
          data.set(c.data, 4);
          parts.push(chunk("fdAT", data));
        }
      }
    });
    parts.push(chunk("IEND", new Uint8Array(0)));
    const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
    let at = 0;
    for (const p of parts) {
      out.set(p, at);
      at += p.length;
    }
    return out;
  }
  return __toCommonJS(src_exports);
})();
