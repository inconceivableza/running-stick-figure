/*
 * Stick figure runner, seen from the side and facing right.
 *
 * Level 1: a pose is the bend of each joint, in degrees, 0 = standing straight with the arms hanging.
 *   lean      trunk forward of upright
 *   neck      head forward of the trunk's line (negative = head held back)
 *   shoulder  upper arm forward of the trunk's line        [near, far]
 *   elbow     forearm bent up from the upper arm's line    [near, far]
 *   hip       thigh forward of the trunk's line            [near, far]
 *   knee      shank bent back from the thigh's line        [near, far]
 *   ankle     toes raised from square to the shank         [near, far]
 *   lift      height of the lowest foot above the ground, as a fraction of standing height
 *
 * Level 2: speed (km/h) and stride position (0..1, 0 = the near foot lands) give a pose,
 * by one of the ALGORITHMS below.
 *
 * Drawing: skeleton() turns a pose into points, markup() draws the points in one of the STYLES.
 */
(function (global) {
  'use strict';

  var DEG = Math.PI / 180;

  // Segment lengths as fractions of the standing height.
  var BODY = {
    thigh: 0.245, shank: 0.245, foot: 0.115,
    trunk: 0.30, neck: 0.035, headR: 0.085,
    upperArm: 0.17, forearm: 0.175
  };

  // Proportions as given on the page: each segment as a share of the standing height, the head by its
  // height (diameter). bodyFrom() scales them so that head, neck, trunk, thigh and shank make one height.
  var PROPORTIONS = [
    { id: 'standard', name: 'Standard',
      note: 'About seven heads tall, legs half the height.',
      ratios: { head: 17, neck: 3.5, upperArm: 17, forearm: 17.5, trunk: 30, thigh: 24.5, shank: 24.5, foot: 11.5 } },
    { id: 'athletic', name: 'Athletic',
      note: 'A small head, long legs and a longer reach: a runner\'s build.',
      ratios: { head: 14, neck: 4, upperArm: 18, forearm: 17, trunk: 29, thigh: 26.5, shank: 27, foot: 11 } },
    { id: 'classical', name: 'Eight heads',
      note: 'The classical figure drawing canon: a head an eighth of the height.',
      ratios: { head: 12.5, neck: 3, upperArm: 19, forearm: 16, trunk: 31, thigh: 25, shank: 25, foot: 13 } },
    { id: 'icon', name: 'Icon',
      note: 'A large head and short limbs, so the figure reads at text size.',
      ratios: { head: 26, neck: 2, upperArm: 15, forearm: 15, trunk: 27, thigh: 22, shank: 22, foot: 13 } },
    { id: 'human', name: 'Human',
      note: 'A longer neck and long arms, the hands reaching to mid-thigh.',
      ratios: { head: 18.5, neck: 5, upperArm: 20, forearm: 19.5, trunk: 29.5, thigh: 24.5, shank: 24.5, foot: 10.5 } }
  ];
  var RATIO_KEYS = ['head', 'neck', 'upperArm', 'forearm', 'trunk', 'thigh', 'shank', 'foot'];

  function bodyFrom(ratios) {
    var r = ratios || PROPORTIONS[0].ratios;
    var height = r.head + r.neck + r.trunk + r.thigh + r.shank;
    var k = height > 0 ? 1 / height : 1;
    return {
      thigh: r.thigh * k, shank: r.shank * k, foot: r.foot * k,
      trunk: r.trunk * k, neck: r.neck * k, headR: r.head * k / 2,
      upperArm: r.upperArm * k, forearm: r.forearm * k
    };
  }
  var HEIGHT_M = 1.75;      // the runner the speeds are scaled to
  var TOP_KMH = 24;         // the speed of the fullest bend
  var CHANGE_KMH = 7.5;     // about where walking becomes running

  function clamp(x, a, b) { return x < a ? a : (x > b ? b : x); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smoothstep(a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  function wrap(x) { return x - Math.floor(x); }
  function wave(x) { return Math.cos(2 * Math.PI * x); }

  // A periodic curve through turning points [[position, value], ...], eased by half cosines.
  function throughTurns(turns, position) {
    var pts = turns.map(function (t) { return [wrap(t[0]), t[1]]; });
    pts.sort(function (a, b) { return a[0] - b[0]; });
    var n = pts.length, p = wrap(position);
    if (p < pts[0][0]) { p += 1; }
    for (var i = 0; i < n; i++) {
      var a = pts[i], b = pts[(i + 1) % n];
      var end = b[0] + (i === n - 1 ? 1 : 0);
      if (p <= end) {
        var s = end > a[0] ? (p - a[0]) / (end - a[0]) : 0;
        return a[1] + (b[1] - a[1]) * (1 - Math.cos(Math.PI * s)) / 2;
      }
    }
    return pts[0][1];
  }

  // A periodic smooth curve through evenly spaced keys (Catmull-Rom).
  function throughKeys(keys, position) {
    var n = keys.length, x = wrap(position) * n, i = Math.floor(x) % n, t = x - Math.floor(x);
    var p0 = keys[(i + n - 1) % n], p1 = keys[i], p2 = keys[(i + 1) % n], p3 = keys[(i + 2) % n];
    return 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t +
      (3 * p1 - p0 - 3 * p2 + p3) * t * t * t);
  }

  // ---- Stride timing ----

  function runShare(v) { return smoothstep(1.9, 2.4, v); }       // 0 = walking, 1 = running (v in m/s)
  function movingShare(v) { return smoothstep(0, 0.8, v); }      // 0 = standing

  function stepsPerMinute(kmh) {
    var v = kmh / 3.6;
    return lerp(60 + 40 * v, 148 + 7 * v, runShare(v));
  }
  function stridesPerSecond(kmh) { return stepsPerMinute(kmh) / 120; }

  // Ground covered in one stride (two steps), in standing heights.
  function strideLength(kmh) { return kmh / 3.6 / HEIGHT_M / stridesPerSecond(kmh); }

  function walkStance(v) { return clamp(0.68 - 0.045 * v, 0.5, 0.7); }
  function runStance(v) {
    var vr = Math.max(v, 1.5);
    var contactS = 0.8 * 0.915 / Math.pow(vr, 0.87);
    return clamp(contactS * (148 + 7 * vr) / 120, 0.2, 0.5);
  }
  // The share of a stride for which one foot is on the ground.
  function stanceShare(v) { return lerp(walkStance(v), runStance(v), runShare(v)); }

  // Stretches the running range so that topKmh draws the fullest bend; walking is left as it is.
  function effectiveSpeed(kmh, topKmh) {
    if (!topKmh || topKmh >= TOP_KMH || kmh <= CHANGE_KMH) { return kmh; }
    return Math.min(TOP_KMH, CHANGE_KMH + (kmh - CHANGE_KMH) * (TOP_KMH - CHANGE_KMH) / (topKmh - CHANGE_KMH));
  }

  function gaitName(kmh) {
    if (kmh < 0.5) { return 'Standing'; }
    if (kmh < 7) { return 'Walk'; }
    if (kmh < 10) { return 'Jog'; }
    if (kmh < 15) { return 'Run'; }
    if (kmh < 19.5) { return 'Fast run'; }
    return 'Sprint';
  }

  // ---- Pose building ----

  // The far side does what the near side does, half a stride later. leg(p) gives the thigh's angle
  // from straight down with the knee and ankle bends; arm(p) is given its own side's leg position.
  function buildPose(position, lean, neck, lift, leg, arm) {
    var p0 = wrap(position), p1 = wrap(position + 0.5);
    var l0 = leg(p0), l1 = leg(p1), a0 = arm(p0), a1 = arm(p1);
    return {
      lean: lean, neck: neck, lift: Math.max(0, lift),
      shoulder: [a0.shoulder, a1.shoulder],
      elbow: [Math.max(0, a0.elbow), Math.max(0, a1.elbow)],
      hip: [l0.thigh + lean, l1.thigh + lean],
      knee: [Math.max(0, l0.knee), Math.max(0, l1.knee)],
      ankle: [l0.ankle, l1.ankle]
    };
  }

  // ---- Algorithms 1 and 2: one stride, scaled by a single bend factor ----

  function bendPose(bend, kmh, position) {
    var b = clamp(bend, 0, 1.1);
    function leg(p) {
      var kick = (1 + wave(p - 0.66)) / 2;
      return {
        thigh: b * (14 + 46 * wave(p - 0.86)),
        knee: b * (20 + 105 * kick * kick),
        ankle: b * (-6 + 12 * wave(2 * (p - 0.12)) + 10 * wave(p - 0.05))
      };
    }
    function arm(p) {
      return { shoulder: b * (-6 + 50 * wave(p - 0.36)), elbow: b * (92 + 16 * wave(p - 0.36)) };
    }
    var lean = 16 * b;
    var lift = 0.045 * smoothstep(7, 20, kmh) * Math.max(0, wave(2 * (position - 0.43)));
    return buildPose(position, lean, -0.5 * lean, lift, leg, arm);
  }

  // ---- Algorithm 3: key poses of four gaits, blended by speed ----
  // Eight poses a stride for one leg and its own side's arm, from that foot's landing.

  var GAITS = [
    { kmh: 0, lean: 0, neck: 0,
      thigh: [0, 0, 0, 0, 0, 0, 0, 0], knee: [0, 0, 0, 0, 0, 0, 0, 0], ankle: [0, 0, 0, 0, 0, 0, 0, 0],
      shoulder: [0, 0, 0, 0, 0, 0, 0, 0], elbow: [0, 0, 0, 0, 0, 0, 0, 0], lift: [0, 0, 0, 0] },
    { kmh: 5, lean: 3, neck: -2,
      thigh: [24, 14, 0, -12, -20, -12, 10, 26],
      knee: [5, 18, 10, 5, 12, 42, 62, 28],
      ankle: [0, 4, 10, 12, 0, -18, -5, 3],
      shoulder: [-22, -16, -4, 10, 18, 12, -2, -16],
      elbow: [12, 10, 12, 20, 28, 24, 16, 12],
      lift: [0, 0, 0, 0] },
    { kmh: 8.5, lean: 6, neck: -3,
      thigh: [24, 10, -6, -18, -20, -4, 18, 28],
      knee: [15, 36, 28, 18, 45, 78, 70, 32],
      ankle: [3, 24, 10, -15, -20, -10, 0, 5],
      shoulder: [-32, -22, -5, 12, 20, 12, -6, -24],
      elbow: [78, 80, 85, 92, 95, 90, 84, 78],
      lift: [0, 0, 0, 0.01] },
    { kmh: 13, lean: 9, neck: -4,
      thigh: [28, 8, -14, -26, -18, 8, 32, 38],
      knee: [18, 42, 26, 22, 70, 100, 84, 40],
      ankle: [5, 26, 8, -22, -18, -8, 0, 6],
      shoulder: [-42, -30, -8, 16, 28, 18, -6, -30],
      elbow: [80, 84, 90, 98, 102, 96, 88, 80],
      lift: [0, 0, 0.004, 0.028] },
    { kmh: 22, lean: 14, neck: -7,
      thigh: [30, 2, -24, -30, -8, 30, 58, 56],
      knee: [22, 40, 18, 45, 105, 128, 95, 50],
      ankle: [-2, 20, -20, -28, -15, -5, 0, 0],
      shoulder: [-60, -40, -5, 30, 48, 32, -5, -42],
      elbow: [72, 80, 95, 108, 112, 102, 88, 74],
      lift: [0, 0, 0.03, 0.05] }
  ];

  function keyPose(kmh, position) {
    var i = 0;
    while (i < GAITS.length - 2 && kmh > GAITS[i + 1].kmh) { i++; }
    var g0 = GAITS[i], g1 = GAITS[i + 1];
    var t = clamp((kmh - g0.kmh) / (g1.kmh - g0.kmh), 0, 1);
    function mix(name, p) { return lerp(throughKeys(g0[name], p), throughKeys(g1[name], p), t); }
    function leg(p) { return { thigh: mix('thigh', p), knee: mix('knee', p), ankle: mix('ankle', p) }; }
    function arm(p) { return { shoulder: mix('shoulder', p), elbow: mix('elbow', p) }; }
    return buildPose(position, lerp(g0.lean, g1.lean, t), lerp(g0.neck, g1.neck, t),
      mix('lift', position * 2), leg, arm);
  }

  // ---- Algorithm 4: a curve of its own for each joint, walking and running apart ----

  function leanFor(v) {
    return movingShare(v) * lerp(1 + 2 * Math.min(v, 2.4), 5 + 1.6 * (Math.max(v, 1.9) - 2), runShare(v));
  }

  // The arm swings against its own side's leg: furthest back as that foot lands.
  function armCurves(v) {
    var run = runShare(v), move = movingShare(v);
    var vw = Math.min(v, 2.4), vr = Math.max(v, 1.9) - 2;
    var back = move * lerp(-(6 + 12 * vw), -(28 + 6 * vr), run);
    var fwd = move * lerp(12 * vw - 2, 8 + 7 * vr, run);
    var bentBack = move * lerp(6 + 5 * vw, 78 - 3 * vr, run);
    var bentFwd = move * lerp(14 + 14 * vw, 88 + 4 * vr, run);
    return function (p) {
      return {
        shoulder: throughTurns([[0.02, back], [0.52, fwd]], p),
        elbow: throughTurns([[0.02, bentBack], [0.52, bentFwd]], p)
      };
    };
  }

  function curvePose(kmh, position) {
    var v = kmh / 3.6, run = runShare(v), move = movingShare(v);
    var vw = Math.min(v, 2.4), vr = Math.max(v, 1.9) - 2, d = runStance(v);
    var walk = {
      thigh: [[0.52, -(6 + 9 * vw)], [0.87, 14 + 9 * vw]],
      knee: [[0.13, 8 + 7 * vw], [0.40, 4], [0.73, 56 + 9 * vw], [0.97, 3]],
      ankle: [[0.08, -5], [0.46, 11], [0.63, -(12 + 5 * vw)], [0.73, 3]]
    };
    var running = {
      thigh: [[d + 0.04, -(16 + 2.6 * vr)], [d + 0.72 * (1 - d), Math.min(66, 22 + 6.5 * vr)]],
      knee: [[0.4 * d, 38 + vr], [0.95 * d, 14 + vr],
        [d + 0.47 * (1 - d), Math.min(135, 72 + 11 * vr)], [0.97, 12 + 1.5 * vr]],
      ankle: [[0, 8 - 2.5 * vr], [0.5 * d, 22 + 0.8 * vr], [d + 0.02, -(16 + 2.5 * vr)],
        [d + 0.5 * (1 - d), 3]]
    };
    function mix(name, p) {
      return move * lerp(throughTurns(walk[name], p), throughTurns(running[name], p), run);
    }
    function leg(p) { return { thigh: mix('thigh', p), knee: mix('knee', p), ankle: mix('ankle', p) }; }

    // Both feet are off the ground between one foot leaving and the other landing.
    var lift = 0, inStep = wrap(position * 2) / 2;
    if (run > 0 && d < 0.5 && inStep > d) {
      var flightS = (0.5 - d) / stridesPerSecond(kmh);
      var s = (inStep - d) / (0.5 - d);
      lift = run * 2.5 * (9.81 * flightS * flightS / 8 / HEIGHT_M) * 4 * s * (1 - s);
    }
    var lean = leanFor(v);
    return buildPose(position, lean, -0.5 * lean, lift, leg, armCurves(v));
  }

  // ---- Gait curves with the foot held flat ----

  // The share of a foot's stance for which Foot path keeps its heel down.
  function heelDownShare(v) {
    return lerp(0.58, lerp(0.5, 0.3, smoothstep(2.4, 6.2, v)), runShare(v));
  }

  // The share of the stride for which Foot path's foot lies flat: from its landing until its heel has
  // risen visibly, a quarter of the way through the rest of the stance (the heel rises slowly at first).
  function footPathFlatShare(v) {
    var h = heelDownShare(v);
    return stanceShare(v) * (h + 0.25 * (1 - h));
  }

  // Where in its stride the near foot of the Gait curves first touches the ground, found by stepping
  // through the stride (walking, the other foot is still on the ground just after the curves' landing).
  var touchdowns = {};
  function curvesTouchdown(kmh, gradient) {
    var key = Math.round(kmh * 20) + ':' + Math.round(gradient * 1000);
    if (touchdowns[key] != null) { return touchdowns[key]; }
    var found = 0;
    for (var p = -0.15; p < 0.3; p += 0.005) {
      var pose = onSlope(curvePose(kmh, wrap(p)), gradient, kmh);
      var L = skeleton(pose, null, gradient).legs[0];
      if (Math.min(L.ankle[1] - gradient * L.ankle[0], L.toe[1] - gradient * L.toe[0]) < 0.003) { found = p; break; }
    }
    touchdowns[key] = found;
    return found;
  }

  // Gait curves, with each foot held flat on the ground from its touchdown for half as long as Foot
  // path's lies flat: the ankle turns the foot flat to the slope as it comes down, then eases back into
  // the curves' roll onto the toes. Done after the slope has changed the stride, so that the foot lies
  // flat on the slope.
  function holdFlat(pose, kmh, position, gradient) {
    var v = kmh / 3.6, move = movingShare(v);
    if (move <= 0) { return pose; }
    var hold = 0.5 * footPathFlatShare(v), touch = curvesTouchdown(kmh, gradient);
    var slope = Math.atan(gradient) / DEG;
    for (var i = 0; i < 2; i++) {
      var p = wrap(position + 0.5 * i);
      if (p > 0.75) { p -= 1; }
      var w = move * smoothstep(touch - 0.05, touch, p) * (1 - smoothstep(touch + hold, touch + hold + 0.05, p));
      var flat = slope + pose.knee[i] - (pose.hip[i] - pose.lean);
      pose.ankle[i] = lerp(pose.ankle[i], flat, w);
    }
    return pose;
  }

  // ---- Algorithm 5: the feet are placed, the hips and knees follow ----

  function footPathPose(kmh, position, body) {
    var B = body || BODY, T = B.thigh, S = B.shank, LEG = T + S;
    var v = kmh / 3.6, run = runShare(v), move = movingShare(v);
    var fast = smoothstep(2.4, 6.2, v);
    var d = stanceShare(v), foot = B.foot;
    var reach = LEG * (1 - 0.003 * move);                           // the knee never quite locks on the move
    // The ground a foot covers while it is down: speed x time on the ground.
    var covered = v / HEIGHT_M * d / stridesPerSecond(kmh);
    var landPitch = move * lerp(-18, lerp(-10, 0, fast), run);      // toes up as the heel lands
    var leavePitch = move * lerp(50, lerp(64, 72, fast), run);      // heel up as the toe leaves
    var heelOff = heelDownShare(v);                                  // share of the stance with the heel down
    var midPitch = move * lerp(8, 25, run);
    var peak = move * lerp(0.085 + 0.01 * v, 0.15 + 0.036 * (Math.max(v, 1.9) - 2), run);
    var landX = Math.min(covered * lerp(0.33, 0.24, run), reach * 0.6);
    var leaveX = landX - covered + foot - foot * Math.cos(leavePitch * DEG);
    var leaveY = foot * Math.sin(leavePitch * DEG);

    // The hip rises over the standing leg when walking, and between the steps when running.
    var walkBounce = function (p) { return 0.015 * wave(2 * (p - 0.29)); };
    var runBounce = function (p) { return -lerp(0.016, 0.024, fast) * wave(2 * (p - 0.4 * d)); };
    function bounce(p) { return move * lerp(walkBounce(p), runBounce(p), run); }

    // The hip is carried low enough for the leg to reach its landing and its leaving.
    var hipBase = LEG * (1 - 0.012 * move);
    hipBase = Math.min(hipBase, Math.sqrt(reach * reach - landX * landX) - bounce(0));
    var back = Math.min(Math.abs(leaveX), reach * 0.95);
    hipBase = Math.min(hipBase, leaveY + Math.sqrt(reach * reach - back * back) - bounce(d));

    // The ankle's place and the foot's pitch (toes down positive) at a position of that leg's stride.
    function footAt(p) {
      var pitch;
      if (p < d) {
        var s = p / d, heelX = landX - covered * s;
        if (s < 0.14) {
          pitch = landPitch * (1 - smoothstep(0, 0.14, s));
        } else {
          var up = smoothstep(heelOff, 1, s);
          pitch = leavePitch * up * up;
        }
        if (pitch <= 0) { return { x: heelX, y: 0, pitch: pitch }; }
        return { x: heelX + foot - foot * Math.cos(pitch * DEG), y: foot * Math.sin(pitch * DEG), pitch: pitch };
      }
      var u = (p - d) / (1 - d);
      var m = -0.5 * covered * (1 - d) / d;
      var u2 = u * u, u3 = u2 * u;
      var x = (2 * u3 - 3 * u2 + 1) * leaveX + (u3 - 2 * u2 + u) * m + (3 * u2 - 2 * u3) * landX + (u3 - u2) * m;
      var rise = Math.pow(Math.sin(Math.PI * Math.pow(u, 0.8)), 1.3);
      var y = leaveY * (1 - u) * (1 - u) + Math.max(0, peak - leaveY * 0.34) * rise;
      pitch = u < 0.5 ? lerp(leavePitch, midPitch, smoothstep(0, 0.5, u))
        : lerp(midPitch, landPitch, smoothstep(0.5, 1, u));
      return { x: x, y: y, pitch: pitch };
    }

    var hipY = hipBase + bounce(position);
    var lowest = Infinity;
    function leg(p) {
      var f = footAt(p);
      lowest = Math.min(lowest, f.y, f.y - foot * Math.sin(f.pitch * DEG));
      var dx = f.x, dy = f.y - hipY;
      var r = clamp(Math.sqrt(dx * dx + dy * dy), Math.abs(T - S) + 0.02, reach);
      var toFoot = Math.atan2(dx, -dy) / DEG;
      var atHip = Math.acos(clamp((T * T + r * r - S * S) / (2 * T * r), -1, 1)) / DEG;
      var atKnee = Math.acos(clamp((T * T + S * S - r * r) / (2 * T * S), -1, 1)) / DEG;
      var thigh = toFoot + atHip, knee = 180 - atKnee;
      return { thigh: thigh, knee: knee, ankle: -f.pitch - (thigh - knee) };
    }
    var lean = leanFor(v);
    var pose = buildPose(position, lean, -0.5 * lean, 0, leg, armCurves(v));
    pose.lift = Math.max(0, lowest);
    return pose;
  }

  var ALGORITHMS = [
    { id: 'eased', name: 'Eased bend',
      note: 'One stride shape, with every joint\'s bend rising quickly at low speeds and levelling off towards a sprint.',
      pose: function (kmh, p) { return bendPose(Math.pow(Math.max(kmh, 0) / TOP_KMH, 0.6), kmh, p); } },
    { id: 'keys', name: 'Key poses',
      note: 'A walk, a jog, a run and a sprint, each set by hand as eight poses, blended by speed.',
      pose: keyPose },
    { id: 'curves', name: 'Gait curves',
      note: 'Each joint follows a curve of its own shaped on measured strides. Walking and running are different strides, changing over near 7.5 km/h.',
      pose: curvePose },
    { id: 'flatcurves', name: 'Curves, flat foot',
      note: 'Gait curves, with each foot held flat on the ground after it lands for about half as long as Foot path holds it.',
      pose: curvePose, holdFlat: true },
    { id: 'footpath', name: 'Foot path',
      note: 'The feet are placed first: still on the ground while down, lifted higher behind as the speed rises. Hips and knees follow.',
      pose: footPathPose }
  ];

  function algorithm(id) {
    for (var i = 0; i < ALGORITHMS.length; i++) { if (ALGORITHMS[i].id === id) { return ALGORITHMS[i]; } }
    return ALGORITHMS[0];
  }

  // Changes a pose's lean, keeping the legs' angle to the ground and the head as upright as before.
  function changeLean(pose, change) {
    pose.lean += change;
    pose.neck -= 0.5 * change;
    pose.hip = [pose.hip[0] + change, pose.hip[1] + change];
  }

  var STEEPEST = 0.2;       // the gradient of the fullest uphill or downhill change of gait

  // The stride on a slope (gradient = rise over run, uphill positive). The legs' stride turns half way
  // towards the slope, and the ankles keep each foot at its level-ground angle to the ground, so a foot
  // that lies flat on level ground lies flat on the slope. Uphill the trunk leans into the hill and the knees drive higher;
  // downhill the trunk is more upright and the knees are softer as the foot lands.
  function onSlope(pose, gradient, kmh) {
    if (!gradient) { return pose; }
    var slope = Math.atan(gradient) / DEG;
    var move = movingShare(kmh / 3.6);
    var up = clamp(gradient / STEEPEST, 0, 1) * move, down = clamp(-gradient / STEEPEST, 0, 1) * move;
    var turned = 0.5 * move * slope;
    changeLean(pose, 9 * up - 6 * down);
    for (var i = 0; i < 2; i++) {
      var thigh = pose.hip[i] - pose.lean;
      var foot = thigh - pose.knee[i] + pose.ankle[i] + slope;     // the foot's angle, turned to the slope
      thigh += turned;
      if (thigh > 0) { thigh *= 1 + 0.3 * up + 0.1 * down; }
      pose.hip[i] = thigh + pose.lean;
      pose.knee[i] = pose.knee[i] * (1 + 0.2 * up) + 8 * down;
      pose.ankle[i] = foot - (thigh - pose.knee[i]);
    }
    return pose;
  }

  // The pose of a setup at a speed and stride position. options: { bend, topKmh, body, maxLean, gradient }.
  // maxLean (degrees) is the trunk's forward lean at the fullest bend on level ground; the lean at other
  // speeds keeps its share of it. gradient is the ground's rise over run (see onSlope).
  function poseFor(algorithmId, kmh, position, options) {
    var o = options || {};
    var algo = algorithm(algorithmId);
    var drawnKmh = effectiveSpeed(Math.max(0, kmh), o.topKmh);
    var pose = algo.pose(drawnKmh, wrap(position), o.body);
    var g = o.bend == null ? 1 : o.bend;
    if (g !== 1) {
      pose.lean *= g; pose.neck *= g;
      ['shoulder', 'elbow', 'hip', 'knee', 'ankle'].forEach(function (k) {
        pose[k] = [pose[k][0] * g, pose[k][1] * g];
      });
    }
    if (o.maxLean != null) {
      var top = algo.pose(TOP_KMH, 0, o.body).lean * g;
      changeLean(pose, (top > 0.01 ? pose.lean * o.maxLean / top : 0) - pose.lean);
    }
    onSlope(pose, o.gradient || 0, drawnKmh);
    if (algo.holdFlat) { holdFlat(pose, drawnKmh, wrap(position), o.gradient || 0); }
    return landingFlat(pose, o.body, o.gradient || 0);
  }

  // A foot comes down flat on the ground: as its heel nears the ground, toes raised to the slope are
  // brought down to it. A heel raised behind (the push-off) is left as it is.
  function landingFlat(pose, body, gradient) {
    var points = skeleton(pose, body, gradient);
    var slope = Math.atan(gradient) / DEG;
    for (var i = 0; i < 2; i++) {
      var L = points.legs[i];
      var pitch = Math.atan2(L.toe[1] - L.ankle[1], L.toe[0] - L.ankle[0]) / DEG - slope;
      var heel = L.ankle[1] - gradient * L.ankle[0];
      if (pitch > 0) { pose.ankle[i] -= pitch * (1 - smoothstep(0.01, 0.06, heel)); }
    }
    return pose;
  }

  function standingPose() {
    return { lean: 0, neck: 0, lift: 0, shoulder: [0, 0], elbow: [0, 0], hip: [0, 0], knee: [0, 0], ankle: [0, 0] };
  }

  // ---- Level 1 to points ----

  // Points are [x, y] in standing heights: x forward, y up, the hip above x = 0, and the ground the line
  // y = gradient * x through the origin, with the lowest point of the feet on it (or lift above it).
  // body (from bodyFrom) gives the segment lengths; the points carry it for the drawing.
  function skeleton(pose, body, gradient) {
    var g = gradient || 0;
    var BODY_ = body || BODY;
    function down(angle) { return [Math.sin(angle * DEG), -Math.cos(angle * DEG)]; }
    function from(p, dir, len) { return [p[0] + dir[0] * len, p[1] + dir[1] * len]; }
    var hip = [0, 0];
    var up = [Math.sin(pose.lean * DEG), Math.cos(pose.lean * DEG)];
    var shoulder = from(hip, up, BODY_.trunk);
    var headAngle = pose.lean + pose.neck;
    var headDir = [Math.sin(headAngle * DEG), Math.cos(headAngle * DEG)];
    var legs = [], arms = [], lowest = Infinity, i;
    for (i = 0; i < 2; i++) {
      var thighA = pose.hip[i] - pose.lean;
      var shankA = thighA - pose.knee[i];
      var knee = from(hip, down(thighA), BODY_.thigh);
      var ankle = from(knee, down(shankA), BODY_.shank);
      var toe = from(ankle, down(shankA + 90 + pose.ankle[i]), BODY_.foot);
      lowest = Math.min(lowest, ankle[1] - g * ankle[0], toe[1] - g * toe[0]);
      legs.push({ knee: knee, ankle: ankle, toe: toe });
      var upperA = pose.shoulder[i] - pose.lean;
      var elbow = from(shoulder, down(upperA), BODY_.upperArm);
      arms.push({ elbow: elbow, hand: from(elbow, down(upperA + pose.elbow[i]), BODY_.forearm) });
    }
    var raise = (pose.lift || 0) - lowest;
    function lifted(p) { return [p[0], p[1] + raise]; }
    return {
      body: BODY_, hip: lifted(hip), shoulder: lifted(shoulder), headDir: headDir,
      legs: legs.map(function (l) { return { knee: lifted(l.knee), ankle: lifted(l.ankle), toe: lifted(l.toe) }; }),
      arms: arms.map(function (a) { return { elbow: lifted(a.elbow), hand: lifted(a.hand) }; })
    };
  }

  // ---- Styles ----
  // Widths and sizes are fractions of the standing height. far = how strongly the far limbs are drawn.

  var STYLES = [
    { id: 'line', name: 'Line',
      note: 'One round stroke, solid head.',
      width: { trunk: 0.07, thigh: 0.07, shank: 0.07, foot: 0.07, upper: 0.07, fore: 0.07 },
      head: { r: 0.085, open: false, gap: BODY.neck }, neck: true, far: 1 },
    { id: 'depth', name: 'Line with depth',
      note: 'The far arm and leg are drawn fainter, so the two sides read apart.',
      width: { trunk: 0.07, thigh: 0.07, shank: 0.07, foot: 0.07, upper: 0.07, fore: 0.07 },
      head: { r: 0.085, open: false, gap: BODY.neck }, neck: true, far: 0.45 },
    { id: 'fine', name: 'Fine line',
      note: 'A thinner stroke and an open head.',
      width: { trunk: 0.045, thigh: 0.045, shank: 0.045, foot: 0.045, upper: 0.045, fore: 0.045 },
      head: { r: 0.085, open: true, gap: BODY.neck }, neck: true, far: 1 },
    { id: 'pictogram', name: 'Pictogram',
      note: 'The Line style, with the near arm and leg outlined in black.',
      width: { trunk: 0.07, thigh: 0.07, shank: 0.07, foot: 0.07, upper: 0.07, fore: 0.07 },
      head: { r: 0.085, open: false, gap: BODY.neck }, neck: true, far: 1, halo: 0.035 },
    { id: 'finedepth', name: 'Fine line depth',
      note: 'The Fine line style, with the far arm and leg drawn fainter.',
      width: { trunk: 0.045, thigh: 0.045, shank: 0.045, foot: 0.045, upper: 0.045, fore: 0.045 },
      head: { r: 0.085, open: true, gap: BODY.neck }, neck: true, far: 0.45 },
    { id: 'twotone', name: 'Two colours',
      note: 'The near arm and leg take the second colour, the far ones are fainter.',
      width: { trunk: 0.07, thigh: 0.07, shank: 0.07, foot: 0.07, upper: 0.07, fore: 0.07 },
      head: { r: 0.085, open: false, gap: BODY.neck }, neck: true, far: 0.5, nearAccent: true }
  ];

  function style(id) {
    for (var i = 0; i < STYLES.length; i++) { if (STYLES[i].id === id) { return STYLES[i]; } }
    return STYLES[0];
  }

  // The box a figure is drawn in, in standing heights, with y measured down from the ground.
  var VIEW = { x: -0.62, y: -1.1, w: 1.18, h: 1.16 };
  function viewBox() { return [VIEW.x, VIEW.y, VIEW.w, VIEW.h].join(' '); }

  function num(n) { return String(Math.round(n * 1000) / 1000); }
  function pathData(points) {
    return 'M' + points.map(function (p) { return num(p[0]) + ' ' + num(-p[1]); }).join('L');
  }

  // The inside of an <svg viewBox=viewBox()> for the points, in a style. px is the drawn height in
  // pixels of one standing height: strokes are never thinner than options.minStrokePx (1.3) pixels.
  // The colour is the element's currentColor; --fig-accent gives the second colour.
  function markup(points, styleId, px, options) {
    var s = typeof styleId === 'string' ? style(styleId) : styleId;
    var o = options || {};
    var least = (o.minStrokePx == null ? 1.3 : o.minStrokePx) / Math.max(px || 100, 1);
    var main = 'currentColor', accent = 'var(--fig-accent, currentColor)';
    function w(x) { return Math.max(x, least); }

    // A run of segments, one stroke when they are all as wide; extra widens them (for an outline).
    function chain(pts, widths, colour, extra) {
      var same = widths.every(function (x) { return x === widths[0]; });
      if (same) {
        return '<path d="' + pathData(pts) + '" stroke="' + colour + '" stroke-width="' + num(w(widths[0]) + (extra || 0)) + '"/>';
      }
      var out = '';
      for (var i = 0; i < pts.length - 1; i++) {
        out += '<path d="' + pathData([pts[i], pts[i + 1]]) + '" stroke="' + colour + '" stroke-width="' + num(w(widths[i]) + (extra || 0)) + '"/>';
      }
      return out;
    }

    var W = s.width, P = points;
    function leg(i, colour, extra) {
      var L = P.legs[i];
      return chain([P.hip, L.knee, L.ankle, L.toe], [W.thigh, W.shank, W.foot], colour, extra);
    }
    function arm(i, colour, extra) {
      var A = P.arms[i];
      return chain([P.shoulder, A.elbow, A.hand], [W.upper, W.fore], colour, extra);
    }
    function group(inner, opacity) {
      return opacity < 1 ? '<g opacity="' + opacity + '">' + inner + '</g>' : inner;
    }

    var B = P.body || BODY;
    var r = Math.max(s.head.r * B.headR / BODY.headR, 1.5 / Math.max(px || 100, 1));
    var gap = s.neck ? B.neck : Math.max(0.02, s.head.gap + B.neck - BODY.neck);
    var headAt = [P.shoulder[0] + P.headDir[0] * (gap + r), P.shoulder[1] + P.headDir[1] * (gap + r)];
    var trunk = chain([P.hip, P.shoulder], [W.trunk], main);
    if (s.neck) {
      var neckTop = [P.shoulder[0] + P.headDir[0] * gap, P.shoulder[1] + P.headDir[1] * gap];
      trunk += '<path d="' + pathData([P.shoulder, neckTop]) + '" stroke="' + main + '" stroke-width="' + num(w(W.trunk)) + '"/>';
    }
    var head = s.head.open
      ? '<circle cx="' + num(headAt[0]) + '" cy="' + num(-headAt[1]) + '" r="' + num(r - w(W.trunk) / 2) +
        '" stroke="' + main + '" stroke-width="' + num(w(W.trunk)) + '"/>'
      : '<circle cx="' + num(headAt[0]) + '" cy="' + num(-headAt[1]) + '" r="' + num(r) + '" fill="' + main + '" stroke="none"/>';

    var near = s.nearAccent ? accent : main;
    var out = group(arm(1, main) + leg(1, main), s.far);
    out += trunk + head;
    if (s.halo) { out += leg(0, '#000', 2 * s.halo); }
    out += leg(0, near);
    if (s.halo) { out += arm(0, '#000', 2 * s.halo); }
    out += arm(0, near);
    return '<g fill="none" stroke-linecap="round" stroke-linejoin="round">' + out + '</g>';
  }

  global.StickFigure = {
    BODY: BODY, TOP_KMH: TOP_KMH, CHANGE_KMH: CHANGE_KMH, STEEPEST: STEEPEST,
    PROPORTIONS: PROPORTIONS, RATIO_KEYS: RATIO_KEYS, bodyFrom: bodyFrom,
    ALGORITHMS: ALGORITHMS, STYLES: STYLES, VIEW: VIEW,
    poseFor: poseFor, standingPose: standingPose, skeleton: skeleton, markup: markup, viewBox: viewBox,
    stepsPerMinute: stepsPerMinute, stridesPerSecond: stridesPerSecond, strideLength: strideLength,
    effectiveSpeed: effectiveSpeed, gaitName: gaitName
  };
})(typeof window !== 'undefined' ? window : globalThis);
