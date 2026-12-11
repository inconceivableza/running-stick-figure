// Level 2: the algorithms that give a pose for a speed and a stride position, on level ground.

import { DEG, Turn, clamp, lerp, smoothstep, throughKeys, throughTurns, wave, wrap } from './math';
import { Pose } from './pose';
import { Body } from './proportions';
import { HEIGHT_M, TOP_KMH, movingShare, runShare, runStance, stanceShare, stridesPerSecond } from './stride';

export type AlgorithmId = 'eased' | 'keys' | 'curves' | 'flatcurves' | 'footpath';

export interface AlgorithmInfo {
  id: AlgorithmId;
  name: string;
  note: string;
}

export const ALGORITHMS: readonly AlgorithmInfo[] = [
  { id: 'eased', name: 'Eased bend',
    note: 'One stride shape, with every joint\'s bend rising quickly at low speeds and levelling off towards a sprint.' },
  { id: 'keys', name: 'Key poses',
    note: 'A walk, a jog, a run and a sprint, each set by hand as eight poses, blended by speed.' },
  { id: 'curves', name: 'Gait curves',
    note: 'Each joint follows a curve of its own shaped on measured strides. Walking and running are different strides, changing over near 7.5 km/h.' },
  { id: 'flatcurves', name: 'Curves, flat foot',
    note: 'Gait curves, with each foot held flat on the ground after it lands for about half as long as Foot path holds it.' },
  { id: 'footpath', name: 'Foot path',
    note: 'The feet are placed first: still on the ground while down, lifted higher behind as the speed rises. Hips and knees follow.' }
];

export function algorithmInfo(id: string): AlgorithmInfo | undefined {
  return ALGORITHMS.find((a) => a.id === id);
}

interface LegAngles { thigh: number; knee: number; ankle: number }
interface ArmAngles { shoulder: number; elbow: number }

/** A leg's thigh angle is from straight down, forward positive. A thigh behind (negative) goes further
 * back by footSlide, so the foot slides further back before it lifts. */
function slid(leg: LegAngles, footSlide: number): LegAngles {
  return leg.thigh < 0 ? { thigh: leg.thigh * footSlide, knee: leg.knee, ankle: leg.ankle } : leg;
}

// The far side does what the near side does, half a stride later. leg(p) gives the thigh's angle from
// straight down with the knee and ankle bends; arm(p) is given its own side's leg position.
function buildPose(position: number, lean: number, neck: number, lift: number,
  leg: (p: number) => LegAngles, arm: (p: number) => ArmAngles): Pose {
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

function easedPose(speedKmh: number, position: number, footSlide: number): Pose {
  const b = clamp(Math.pow(Math.max(speedKmh, 0) / TOP_KMH, 0.6), 0, 1.1);
  const leg = (p: number): LegAngles => {
    const kick = (1 + wave(p - 0.66)) / 2;
    return slid({
      thigh: b * (14 + 46 * wave(p - 0.86)),
      knee: b * (20 + 105 * kick * kick),
      ankle: b * (-6 + 12 * wave(2 * (p - 0.12)) + 10 * wave(p - 0.05))
    }, footSlide);
  };
  const arm = (p: number): ArmAngles => ({ shoulder: b * (-6 + 50 * wave(p - 0.36)), elbow: b * (92 + 16 * wave(p - 0.36)) });
  const lean = 16 * b;
  const lift = 0.045 * smoothstep(7, 20, speedKmh) * Math.max(0, wave(2 * (position - 0.43)));
  return buildPose(position, lean, -0.5 * lean, lift, leg, arm);
}

// ---- Key poses: four gaits, blended by speed ----
// Eight poses a stride for one leg and its own side's arm, from that foot's landing.

interface Gait {
  kmh: number; lean: number; neck: number;
  thigh: number[]; knee: number[]; ankle: number[]; shoulder: number[]; elbow: number[]; lift: number[];
}

const GAITS: readonly Gait[] = [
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

function keyPose(speedKmh: number, position: number, footSlide: number): Pose {
  let i = 0;
  while (i < GAITS.length - 2 && speedKmh > GAITS[i + 1].kmh) { i++; }
  const g0 = GAITS[i], g1 = GAITS[i + 1];
  const t = clamp((speedKmh - g0.kmh) / (g1.kmh - g0.kmh), 0, 1);
  const mix = (keys: (g: Gait) => number[], p: number): number => lerp(throughKeys(keys(g0), p), throughKeys(keys(g1), p), t);
  const leg = (p: number): LegAngles => slid({
    thigh: mix((g) => g.thigh, p), knee: mix((g) => g.knee, p), ankle: mix((g) => g.ankle, p)
  }, footSlide);
  const arm = (p: number): ArmAngles => ({ shoulder: mix((g) => g.shoulder, p), elbow: mix((g) => g.elbow, p) });
  return buildPose(position, lerp(g0.lean, g1.lean, t), lerp(g0.neck, g1.neck, t), mix((g) => g.lift, position * 2), leg, arm);
}

// ---- Gait curves: a curve of its own for each joint, walking and running apart ----

export function leanFor(v: number): number {
  return movingShare(v) * lerp(1 + 2 * Math.min(v, 2.4), 5 + 1.6 * (Math.max(v, 1.9) - 2), runShare(v));
}

// The arm swings against its own side's leg: furthest back as that foot lands.
function armCurves(v: number): (p: number) => ArmAngles {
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

/** The running stance share with the foot slide: a longer slide keeps the foot down longer. */
function slidRunStance(v: number, footSlide: number): number {
  const d = runStance(v);
  return footSlide === 1 ? d : clamp(d * footSlide, 0.1, 0.6);
}

export function curvePose(speedKmh: number, position: number, footSlide: number): Pose {
  const v = speedKmh / 3.6, run = runShare(v), move = movingShare(v);
  const vw = Math.min(v, 2.4), vr = Math.max(v, 1.9) - 2, d = slidRunStance(v, footSlide);
  const walk: Record<'thigh' | 'knee' | 'ankle', Turn[]> = {
    thigh: [[0.52, -(6 + 9 * vw) * footSlide], [0.87, 14 + 9 * vw]],
    knee: [[0.13, 8 + 7 * vw], [0.40, 4], [0.73, 56 + 9 * vw], [0.97, 3]],
    ankle: [[0.08, -5], [0.46, 11], [0.63, -(12 + 5 * vw)], [0.73, 3]]
  };
  const running: Record<'thigh' | 'knee' | 'ankle', Turn[]> = {
    thigh: [[d + 0.04, -(16 + 2.6 * vr) * footSlide], [d + 0.72 * (1 - d), Math.min(66, 22 + 6.5 * vr)]],
    knee: [[0.4 * d, 38 + vr], [0.95 * d, 14 + vr], [d + 0.47 * (1 - d), Math.min(135, 72 + 11 * vr)], [0.97, 12 + 1.5 * vr]],
    ankle: [[0, 8 - 2.5 * vr], [0.5 * d, 22 + 0.8 * vr], [d + 0.02, -(16 + 2.5 * vr)], [d + 0.5 * (1 - d), 3]]
  };
  const mix = (name: 'thigh' | 'knee' | 'ankle', p: number): number =>
    move * lerp(throughTurns(walk[name], p), throughTurns(running[name], p), run);
  const leg = (p: number): LegAngles => ({ thigh: mix('thigh', p), knee: mix('knee', p), ankle: mix('ankle', p) });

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

/** The share of a foot's stance for which Foot path keeps its heel down. */
export function heelDownShare(v: number): number {
  return lerp(0.58, lerp(0.5, 0.3, smoothstep(2.4, 6.2, v)), runShare(v));
}

/** Foot path's stance share with the foot slide. */
export function footPathStance(v: number, footSlide: number): number {
  const d = stanceShare(v);
  return footSlide === 1 ? d : clamp(d * footSlide, 0.1, 0.85);
}

/** The share of the stride for which Foot path's foot lies flat: from its landing until its heel has
 * risen visibly, a quarter of the way through the rest of the stance (the heel rises slowly at first). */
export function footPathFlatShare(v: number, footSlide: number): number {
  const h = heelDownShare(v);
  return footPathStance(v, footSlide) * (h + 0.25 * (1 - h));
}

/** How far behind the hip a foot may leave the ground, as a share of the leg's reach. */
const MAX_BACK = 0.8;

function footPathPose(speedKmh: number, position: number, body: Body, footSlide: number): Pose {
  const T = body.thigh, S = body.shank, LEG = T + S;
  const v = speedKmh / 3.6, move = movingShare(v);
  const fast = smoothstep(2.4, 6.2, v);
  const foot = body.foot;
  const reach = LEG * (1 - 0.003 * move);                            // the knee never quite locks on the move
  const run = runShare(v);
  // The ground a foot covers while it is down: speed x time on the ground. The landing is placed from the
  // stance without the slide, so a longer slide takes the foot further back, not further forward; and no
  // further back than MAX_BACK of the leg, beyond which the hip would have to sink to reach it.
  const perStance = v / HEIGHT_M / stridesPerSecond(speedKmh);
  const coveredUnslid = perStance * stanceShare(v);
  const landX = Math.min(coveredUnslid * lerp(0.33, 0.24, run), reach * 0.6);
  let d = footPathStance(v, footSlide);
  const longest = Math.max(coveredUnslid, landX + MAX_BACK * reach);
  if (perStance * d > longest) { d = longest / perStance; }
  const covered = perStance * d;
  const landPitch = move * lerp(-18, lerp(-10, 0, fast), run);      // toes up as the heel lands
  const leavePitch = move * lerp(50, lerp(64, 72, fast), run);      // heel up as the toe leaves
  const heelOff = heelDownShare(v);                                  // share of the stance with the heel down
  const midPitch = move * lerp(8, 25, run);
  const peak = move * lerp(0.085 + 0.01 * v, 0.15 + 0.036 * (Math.max(v, 1.9) - 2), run);
  const leaveX = landX - covered + foot - foot * Math.cos(leavePitch * DEG);
  const leaveY = foot * Math.sin(leavePitch * DEG);

  // The hip rises over the standing leg when walking, and between the steps when running.
  const walkBounce = (p: number): number => 0.015 * wave(2 * (p - 0.29));
  const runBounce = (p: number): number => -lerp(0.016, 0.024, fast) * wave(2 * (p - 0.4 * d));
  const bounce = (p: number): number => move * lerp(walkBounce(p), runBounce(p), run);

  // The hip is carried low enough for the leg to reach its landing and its leaving.
  let hipBase = LEG * (1 - 0.012 * move);
  hipBase = Math.min(hipBase, Math.sqrt(reach * reach - landX * landX) - bounce(0));
  const back = Math.min(Math.abs(leaveX), reach * 0.95);
  hipBase = Math.min(hipBase, leaveY + Math.sqrt(reach * reach - back * back) - bounce(d));

  // The ankle's place and the foot's pitch (toes down positive) at a position of that leg's stride.
  const footAt = (p: number): { x: number; y: number; pitch: number } => {
    let pitch: number;
    if (p < d) {
      const s = p / d, heelX = landX - covered * s;
      if (s < 0.14) {
        pitch = landPitch * (1 - smoothstep(0, 0.14, s));
      } else {
        const up = smoothstep(heelOff, 1, s);
        pitch = leavePitch * up * up;
      }
      if (pitch <= 0) { return { x: heelX, y: 0, pitch }; }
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
  const leg = (p: number): LegAngles => {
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

/** An algorithm's pose on level ground, before the tuning's bend and lean. */
export function algorithmPose(id: AlgorithmId, speedKmh: number, position: number, body: Body, footSlide: number): Pose {
  switch (id) {
    case 'eased': return easedPose(speedKmh, position, footSlide);
    case 'keys': return keyPose(speedKmh, position, footSlide);
    case 'footpath': return footPathPose(speedKmh, position, body, footSlide);
    case 'curves':
    case 'flatcurves':
    default: return curvePose(speedKmh, position, footSlide);
  }
}
