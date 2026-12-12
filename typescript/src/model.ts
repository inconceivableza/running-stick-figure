// A figure's setup (algorithm, proportions, tuning) and the pose it takes at a speed, stride position
// and gradient.

import { AlgorithmId, algorithmPose, curvePose, footPathFlatShare } from './algorithms';
import { CLIMB, climbPose, climbStridesPerSecond } from './climb';
import { DEG, clamp, lerp, smoothstep, wrap } from './math';
import { Pose } from './pose';
import { Body, DEFAULT_BODY, Proportions, STANDARD_PROPORTIONS, bodyFromProportions } from './proportions';
import { FigurePoints, skeleton } from './skeleton';
import { CHANGE_KMH, TOP_KMH, effectiveSpeed, movingShare, strideLength, stridesPerSecond } from './stride';

export interface Tuning {
  /** Scales every joint's angle (1 = as the algorithm gives). */
  bend: number;
  /** The pace at which walking changes to running: walking speeds are stretched so that this one is drawn
   * where the algorithms change from walking to running (CHANGE_KMH), and the step rate changes with it. */
  walkRunKmh: number;
  /** The pace drawn as a sprint: running speeds are stretched so that this one gets the fullest bend. */
  fullestBendKmh: number;
  /** The trunk's forward lean at the fullest bend on level ground, in degrees; null keeps the algorithm's own. */
  maxLeanDeg: number | null;
  /** How far a foot slides back on the ground before it lifts, as a share of the algorithm's own (1). */
  footSlide: number;
  /** How far the arms are held away from the body when standing still, in degrees (0: hanging straight). */
  standingArmBendDeg: number;
  /** The slope, in degrees up or down, from which the figure climbs on its hands and feet rather than walks. */
  walkClimbDeg: number;
}

export const DEFAULT_TUNING: Tuning = {
  bend: 1, walkRunKmh: CHANGE_KMH, fullestBendKmh: TOP_KMH, maxLeanDeg: null, footSlide: 1, standingArmBendDeg: 0,
  walkClimbDeg: 70
};

/** The gradient of the fullest uphill or downhill change of gait. */
export const STEEPEST = 0.2;

export interface FigureSetup {
  algorithm?: AlgorithmId;
  proportions?: Proportions;
  tuning?: Partial<Tuning>;
}

/**
 * A figure with its algorithm, proportions and tuning. pose() gives the joint angles (level 1) for a
 * speed, stride position and gradient; points() turns a pose into the figure's points. Both are pure: an
 * animation calls them each frame with the stride position of a StrideClock.
 */
export class FigureModel {
  readonly algorithm: AlgorithmId;
  readonly proportions: Proportions;
  readonly tuning: Tuning;
  readonly body: Body;

  constructor(setup: FigureSetup = {}) {
    this.algorithm = setup.algorithm ?? 'curves';
    this.proportions = setup.proportions ?? STANDARD_PROPORTIONS;
    this.tuning = { ...DEFAULT_TUNING, ...(setup.tuning ?? {}) };
    this.body = bodyFromProportions(this.proportions);
  }

  /** Whether the figure climbs on a gradient (rise over run, uphill positive; a wall is any very large one or
   * Infinity): from walkClimbDeg up or down. */
  climbs(gradient: number): boolean {
    return Math.abs(Math.atan(gradient) / DEG) >= this.tuning.walkClimbDeg - 1e-9;
  }

  /** Strides a second at a speed on a gradient: how fast the stride position goes round. A climbing stride is
   * four moves, one of each hand and foot. */
  stridesPerSecond(speedKmh: number, gradient = 0): number {
    return this.climbs(gradient) ? climbStridesPerSecond(speedKmh) : stridesPerSecond(speedKmh, this.tuning.walkRunKmh);
  }

  /** Ground covered in one stride, along the ground, in standing heights. Climbing, it is what a hold moves by
   * while a hand or foot is on it, the hold being passed over in stance of the stride. */
  strideLength(speedKmh: number, gradient = 0): number {
    if (!this.climbs(gradient)) { return strideLength(speedKmh, this.tuning.walkRunKmh); }
    return 2 * CLIMB.travel / CLIMB.stance * movingShare(effectiveSpeed(Math.max(0, speedKmh), this.tuning.fullestBendKmh, this.tuning.walkRunKmh) / 3.6);
  }

  /** The joint angles at a speed (km/h), stride position (0..1, 0 = the near foot lands) and gradient
   * (rise over run, uphill positive; a wall is any very large one or Infinity). */
  pose(speedKmh: number, stridePosition: number, gradient = 0): Pose {
    const t = this.tuning;
    const drawnKmh = effectiveSpeed(Math.max(0, speedKmh), t.fullestBendKmh, t.walkRunKmh);
    const position = wrap(stridePosition);
    if (this.climbs(gradient)) {
      return climbPose(this.body, Math.atan(gradient) / DEG, position, movingShare(drawnKmh / 3.6));
    }
    const pose = this.tunedPose(drawnKmh, position, t.footSlide);
    if (t.footSlide !== 1 && this.algorithm !== 'footpath') {
      keepFeetDown(pose, this.tunedPose(drawnKmh, position, 1), this.body);
    }
    standingArms(pose, drawnKmh, t.standingArmBendDeg, this.body);
    onSlope(pose, gradient, drawnKmh);
    if (this.algorithm === 'flatcurves') { holdFlat(pose, drawnKmh, position, gradient, t.footSlide); }
    return landingFlat(pose, this.body, gradient);
  }

  /** The algorithm's pose with the bend and the forward lean. */
  private tunedPose(drawnKmh: number, position: number, footSlide: number): Pose {
    const t = this.tuning;
    const pose = algorithmPose(this.algorithm, drawnKmh, position, this.body, footSlide);
    const g = t.bend;
    if (g !== 1) {
      pose.lean *= g;
      pose.neck *= g;
      for (const key of ['shoulder', 'elbow', 'hip', 'knee', 'ankle'] as const) {
        pose[key] = [pose[key][0] * g, pose[key][1] * g];
      }
    }
    if (t.maxLeanDeg !== null) {
      const top = algorithmPose(this.algorithm, TOP_KMH, 0, this.body, 1).lean * g;
      changeLean(pose, (top > 0.01 ? pose.lean * t.maxLeanDeg / top : 0) - pose.lean);
    }
    return pose;
  }

  /** The figure's points for a pose: one from pose(), or one set by hand. */
  points(pose: Pose, gradient = 0): FigurePoints {
    return skeleton(pose, this.body, gradient);
  }

  pointsAt(speedKmh: number, stridePosition: number, gradient = 0): FigurePoints {
    return this.points(this.pose(speedKmh, stridePosition, gradient), gradient);
  }
}

/**
 * How far a foot is held by keepFeetDown, as shares of the leg's length: fully while it is no higher than
 * the first above the ground and not at all from the second; and from not at all with the ankle under the
 * hip to fully this far behind it.
 */
const HOLD_LIFT: readonly [number, number] = [0.05, 0.25], HOLD_BEHIND = 0.15;

/**
 * The foot slide on a pose whose feet follow no path of their own: a thigh turned further back (or less far)
 * by the slide keeps its foot at the height under the hip it has with no slide, at the same angle, by the
 * bend of its knee. So a foot stays on the ground for as long as it does with no slide, and lifts further
 * back (or nearer). Where even a straight leg cannot reach that far back, the thigh turns back only as far as
 * a straight leg reaches. The hold is for a foot down behind the hip: it fades out as the foot lifts and as
 * it comes forward under the hip, so a foot in the air or in front follows the slide alone.
 */
function keepFeetDown(pose: Pose, unslid: Pose, body: Body): void {
  const T = body.thigh, S = body.shank;
  const low = skeleton(unslid, body).legs.map((leg) => Math.min(leg.ankle.y, leg.toe.y));
  for (let i = 0; i < 2; i++) {
    const unslidThigh = unslid.hip[i] - unslid.lean;
    const unslidShank = unslidThigh - unslid.knee[i];
    const ankleX = T * Math.sin(unslidThigh * DEG) + S * Math.sin(unslidShank * DEG);
    const hold = (1 - smoothstep(HOLD_LIFT[0] * (T + S), HOLD_LIFT[1] * (T + S), low[i]))
      * smoothstep(0, -HOLD_BEHIND * (T + S), ankleX);
    if (hold === 0) { continue; }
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
 * of the bend forward and its elbow bent by the bend, and the back upper arm turned back until its elbow is two
 * thirds as far behind the body as the front hand is in front of it, with the back hand in front of that elbow,
 * half as far behind the body. It fades out as the figure starts to move.
 */
function standingArms(pose: Pose, speedKmh: number, bendDeg: number, body: Body): void {
  const share = 1 - movingShare(speedKmh / 3.6);
  const still = bendDeg * share;
  if (still === 0) { return; }
  const front = pose.shoulder[0] + 0.25 * still, frontElbow = pose.elbow[0] + still;
  const ahead = body.upperArm * Math.sin(front * DEG) + body.forearm * Math.sin((front + frontElbow) * DEG);
  const behind = 2 * ahead / 3;
  const back = -Math.asin(clamp(behind / body.upperArm, -1, 1)) / DEG;
  const backForearm = Math.asin(clamp(behind / 2 / body.forearm, -1, 1)) / DEG;
  pose.shoulder = [front, lerp(pose.shoulder[1], back, share)];
  pose.elbow = [frontElbow, lerp(pose.elbow[1], backForearm - back, share)];
}

/** Changes a pose's lean, keeping the legs' angle to the ground and the head as upright as before. */
function changeLean(pose: Pose, change: number): void {
  pose.lean += change;
  pose.neck -= 0.5 * change;
  pose.hip = [pose.hip[0] + change, pose.hip[1] + change];
}

/**
 * The stride on a slope. The legs' stride turns half way towards the slope, and the ankles keep each foot
 * at its level-ground angle to the ground, so a foot that lies flat on level ground lies flat on the slope.
 * Uphill the trunk leans into the hill and the knees drive higher; downhill the trunk is more upright and
 * the knees are softer as the foot lands.
 */
function onSlope(pose: Pose, gradient: number, speedKmh: number): Pose {
  if (!gradient) { return pose; }
  const slope = Math.atan(gradient) / DEG;
  const move = movingShare(speedKmh / 3.6);
  const up = clamp(gradient / STEEPEST, 0, 1) * move, down = clamp(-gradient / STEEPEST, 0, 1) * move;
  const turned = 0.5 * move * slope;
  changeLean(pose, 9 * up - 6 * down);
  for (let i = 0; i < 2; i++) {
    let thigh = pose.hip[i] - pose.lean;
    const foot = thigh - pose.knee[i] + pose.ankle[i] + slope;      // the foot's angle, turned to the slope
    thigh += turned;
    if (thigh > 0) { thigh *= 1 + 0.3 * up + 0.1 * down; }
    pose.hip[i] = thigh + pose.lean;
    pose.knee[i] = pose.knee[i] * (1 + 0.2 * up) + 8 * down;
    pose.ankle[i] = foot - (thigh - pose.knee[i]);
  }
  return pose;
}

// Where in its stride the near foot of the Gait curves first touches the ground, found by stepping
// through the stride (walking, the other foot is still on the ground just after the curves' landing).
const touchdowns = new Map<string, number>();
function curvesTouchdown(speedKmh: number, gradient: number, footSlide: number): number {
  const key = Math.round(speedKmh * 20) + ':' + Math.round(gradient * 1000) + ':' + Math.round(footSlide * 100);
  const known = touchdowns.get(key);
  if (known !== undefined) { return known; }
  let found = 0;
  for (let k = 0; k < 90; k++) {
    const p = -0.15 + k * 0.005;
    const pose = onSlope(curvePose(speedKmh, wrap(p), footSlide), gradient, speedKmh);
    const leg = skeleton(pose, DEFAULT_BODY, gradient).legs[0];
    if (Math.min(leg.ankle.y - gradient * leg.ankle.x, leg.toe.y - gradient * leg.toe.x) < 0.003) { found = p; break; }
  }
  touchdowns.set(key, found);
  return found;
}

/**
 * Gait curves, with each foot held flat on the ground from its touchdown for half as long as Foot path's
 * lies flat: the ankle turns the foot flat to the slope as it comes down, then eases back into the curves'
 * roll onto the toes.
 */
function holdFlat(pose: Pose, speedKmh: number, position: number, gradient: number, footSlide: number): Pose {
  const v = speedKmh / 3.6, move = movingShare(v);
  if (move <= 0) { return pose; }
  const hold = 0.5 * footPathFlatShare(v, footSlide), touch = curvesTouchdown(speedKmh, gradient, footSlide);
  const slope = Math.atan(gradient) / DEG;
  for (let i = 0; i < 2; i++) {
    let p = wrap(position + 0.5 * i);
    if (p > 0.75) { p -= 1; }
    const w = move * smoothstep(touch - 0.05, touch, p) * (1 - smoothstep(touch + hold, touch + hold + 0.05, p));
    const flat = slope + pose.knee[i] - (pose.hip[i] - pose.lean);
    pose.ankle[i] = lerp(pose.ankle[i], flat, w);
  }
  return pose;
}

/** A foot comes down flat: as its heel nears the ground, toes raised to the slope are brought down to it.
 * A heel raised behind (the push-off) is left as it is. */
function landingFlat(pose: Pose, body: Body, gradient: number): Pose {
  const points = skeleton(pose, body, gradient);
  const slope = Math.atan(gradient) / DEG;
  for (let i = 0; i < 2; i++) {
    const leg = points.legs[i];
    const pitch = Math.atan2(leg.toe.y - leg.ankle.y, leg.toe.x - leg.ankle.x) / DEG - slope;
    const heel = leg.ankle.y - gradient * leg.ankle.x;
    if (pitch > 0) { pose.ankle[i] -= pitch * (1 - smoothstep(0.01, 0.06, heel)); }
  }
  return pose;
}
