// The climbing gait: on a slope too steep to walk, the figure climbs on its hands and feet.

import { DEG, clamp, smoothstep, wrap } from './math';
import { Pose } from './pose';
import { Body } from './proportions';

/**
 * The climb's shape. The hip is held hipOff of the leg's length off the slope and the shoulders shoulderOff of
 * the arm's length; at the middle of its hold a leg reaches legReach of its length and an arm armReach of its.
 * Each hold moves travel (standing heights) either side of its middle while the limb is on it, and a limb is
 * lifted lift (standing heights) off the slope on its way to the next. A limb is on the slope for stance of the
 * stride, so three are on it at any time.
 */
export const CLIMB = {
  hipOff: 0.55, shoulderOff: 0.65, legReach: 0.88, armReach: 0.85, travel: 0.05, lift: 0.07, stance: 0.75
} as const;

/** Where in the stride each limb lands on its next hold: [near, far]. Each foot is followed by the other hand. */
const FOOT_LANDS = [0, 0.5], HAND_LANDS = [0.75, 0.25];

/** Strides (four moves, one of each limb) a second when climbing: a walk's, halved, at most one. */
export function climbStridesPerSecond(speedKmh: number): number {
  return Math.min(1, (60 + 40 * Math.max(0, speedKmh) / 3.6) / 240);
}

/** A limb's hold at its own share of the stride (0: it lands): along the slope from the middle, and off it. */
function holdAt(p: number, move: number): { along: number; off: number } {
  const st = CLIMB.stance;
  if (p < st) { return { along: CLIMB.travel * (1 - 2 * p / st) * move, off: 0 }; }
  const u = (p - st) / (1 - st), e = smoothstep(0, 1, u);
  return { along: CLIMB.travel * (2 * e - 1) * move, off: CLIMB.lift * 4 * u * (1 - u) * move };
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
 * The climbing pose on a slope (degrees, uphill positive) at a stride position, with move the share of a moving
 * stride (0 holds still). Going up, the trunk leans along the slope so the hands reach it ahead of the head, the
 * feet below the hip, toes into the slope. Going down, the figure faces the slope: the climb up seen from the
 * other side, its stride run backwards.
 */
export function climbPose(body: Body, slopeDeg: number, position: number, move: number): Pose {
  if (slopeDeg < 0) { return mirrored(climbPose(body, -slopeDeg, wrap(1 - position), move)); }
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
    const f = holdAt(wrap(position - FOOT_LANDS[i]), move);
    const ankle = onSlope(feetAt + f.along, footOff + f.off);
    const l = reachFor(ankle.x, ankle.y, body.thigh, body.shank, true);
    pose.hip[i] = l.first + lean;
    pose.knee[i] = l.bend;
    pose.ankle[i] = l.bend - l.first;
    const h = holdAt(wrap(position - HAND_LANDS[i]), move);
    const hand = onSlope(handsAt + h.along, h.off);
    const a = reachFor(hand.x - shoulderX, hand.y - shoulderY, body.upperArm, body.forearm, false);
    pose.shoulder[i] = a.first + lean;
    pose.elbow[i] = a.bend;
  }
  return pose;
}
