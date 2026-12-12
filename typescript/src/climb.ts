// The climbing gait: on a slope too steep to walk, the figure climbs on its hands and feet.

import { DEG, clamp, lerp, smoothstep, wrap } from './math';
import { Pose } from './pose';
import { Body } from './proportions';
import { HEIGHT_M } from './stride';

/**
 * The climb's shape. The hip is held hipOff of the leg's length off the slope and the shoulders shoulderOff of
 * the arm's length; at the middle of its hold a leg reaches legReach of its length and an arm armReach of its.
 * Each hold moves travel (standing heights) either side of its middle while the limb is on it, and a limb is
 * lifted lift (standing heights) off the slope on its way to the next. A limb is on the slope for stance of the
 * stride at a slow climb, so that three are on it at any time, down to fastStance from fastFromMs to fastAtMs
 * (m/s), so that the strides lengthen as a run's do. Below fullTravelMs the holds move less far.
 */
export const CLIMB = {
  hipOff: 0.6, shoulderOff: 0.7, legReach: 0.78, armReach: 0.75, travel: 0.1, lift: 0.07,
  stance: 0.75, fastStance: 0.4, fastFromMs: 1, fastAtMs: 3.5, fullTravelMs: 0.3
};

/** Where in the stride each limb lands on its next hold: [near, far]. Each foot is followed by the other hand. */
const FOOT_LANDS = [0, 0.5], HAND_LANDS = [0.75, 0.25];

/** The share of the stride for which a hand or foot holds on, at a speed. */
export function climbStance(speedKmh: number): number {
  return lerp(CLIMB.stance, CLIMB.fastStance, smoothstep(CLIMB.fastFromMs, CLIMB.fastAtMs, speedKmh / 3.6));
}

/** The share of its travel a hold makes at a speed: none standing still, all from fullTravelMs. */
function travelShare(speedKmh: number): number {
  return clamp(speedKmh / 3.6 / CLIMB.fullTravelMs, 0, 1);
}

/** Ground covered in one climbing stride, along the slope, in standing heights: a hold's travel over the
 * share of the stride it is held for. */
export function climbStrideLength(speedKmh: number): number {
  return 2 * CLIMB.travel * travelShare(speedKmh) / climbStance(speedKmh);
}

/** Climbing strides (four moves, one of each limb) a second: as many as cover the ground at the speed, as a walk
 * or run does, and below fullTravelMs as many as at it. */
export function climbStridesPerSecond(speedKmh: number): number {
  const v = Math.max(speedKmh / 3.6, CLIMB.fullTravelMs);
  return v / HEIGHT_M * climbStance(speedKmh) / (2 * CLIMB.travel);
}

/** A limb's hold at its own share of the stride (0: it lands): along the slope from the middle, and off it. */
function holdAt(p: number, share: number, stance: number): { along: number; off: number } {
  if (p < stance) { return { along: CLIMB.travel * (1 - 2 * p / stance) * share, off: 0 }; }
  const u = (p - stance) / (1 - stance), e = smoothstep(0, 1, u);
  return { along: CLIMB.travel * (2 * e - 1) * share, off: CLIMB.lift * 4 * u * (1 - u) * share };
}

/** A two-part limb from its root to a point: the first part's angle from straight down (forward positive) and
 * the bend between the parts, with the joint forward of the line (a knee) or behind it (an elbow). */
function reachFor(dx: number, dy: number, a: number, b: number, jointForward: boolean): { first: number; bend: number } {
  const r = clamp(Math.sqrt(dx * dx + dy * dy), Math.abs(a - b) + 1e-9, a + b);
  const toward = Math.atan2(dx, -dy) / DEG;
  const atRoot = Math.acos(clamp((a * a + r * r - b * b) / (2 * a * r), -1, 1)) / DEG;
  const atJoint = Math.acos(clamp((a * a + b * b - r * r) / (2 * a * b), -1, 1)) / DEG;
  return { first: jointForward ? toward + atRoot : toward - atRoot, bend: 180 - atJoint };
}

/** The pose seen from the other side: facing back, every angle turned the other way. */
function mirrored(p: Pose): Pose {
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
 */
export function climbPose(body: Body, slopeDeg: number, speedKmh: number, position: number): Pose {
  if (slopeDeg < 0) { return mirrored(climbPose(body, -slopeDeg, speedKmh, wrap(1 - position))); }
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
  const onSlope = (along: number, off: number): { x: number; y: number } =>
    ({ x: along * c - (off - hipOff) * s, y: along * s + (off - hipOff) * c });
  const pose: Pose = { lean, neck: -0.5 * lean, lift: 0, shoulder: [0, 0], elbow: [0, 0], hip: [0, 0], knee: [0, 0], ankle: [0, 0] };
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
