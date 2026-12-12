// From a pose to the figure's points.

import { DEG, smoothstep } from './math';
import { Pose } from './pose';
import { Body, DEFAULT_BODY } from './proportions';

/** A point in standing heights: x forward, y up. */
export interface Point {
  x: number;
  y: number;
}

export interface LegPoints {
  knee: Point;
  ankle: Point;
  toe: Point;
}

export interface ArmPoints {
  elbow: Point;
  hand: Point;
}

/**
 * The figure's points, in standing heights, x forward and y up. The ground is the line through (0, 0) at the
 * gradient's slope (y = gradient * x, or x = 0 for a wall), with the lowest point of the feet on it (or the
 * pose's lift off it, square to it). On slopes up to 30 degrees the figure is raised straight up to it, so the hip is above
 * x = 0; from 60 degrees it is moved square to the slope and then along it until the hip is as high as a standing
 * figure's (thigh and shank), so that a figure climbing a wall is in the same view as one walking. Between the two
 * it goes from the one to the other.
 */
export interface FigurePoints {
  hip: Point;
  shoulder: Point;
  neckTop: Point;
  headCenter: Point;
  headRadius: number;
  /** Unit vector from the neck to the head's centre. */
  headDirection: Point;
  /** [near, far]. */
  legs: [LegPoints, LegPoints];
  /** [near, far]. */
  arms: [ArmPoints, ArmPoints];
}

function down(angle: number): Point {
  return { x: Math.sin(angle * DEG), y: -Math.cos(angle * DEG) };
}

function from(p: Point, direction: Point, length: number): Point {
  return { x: p.x + direction.x * length, y: p.y + direction.y * length };
}

export function skeleton(pose: Pose, body: Body = DEFAULT_BODY, gradient = 0): FigurePoints {
  const hip: Point = { x: 0, y: 0 };
  const shoulder = from(hip, { x: Math.sin(pose.lean * DEG), y: Math.cos(pose.lean * DEG) }, body.trunk);
  const headAngle = pose.lean + pose.neck;
  const headDirection: Point = { x: Math.sin(headAngle * DEG), y: Math.cos(headAngle * DEG) };
  const legs: LegPoints[] = [];
  const arms: ArmPoints[] = [];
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
  if (steep < 1) { along += (1 - steep) * square * sin / cos; }
  if (steep > 0) { along += steep * (body.thigh + body.shank - square * cos) / sin; }
  const forward = along * cos - square * sin, raise = square * cos + along * sin;
  const lifted = (p: Point): Point => ({ x: p.x + forward, y: p.y + raise });
  const neckTop = from(shoulder, headDirection, body.neck);
  const headCenter = from(neckTop, headDirection, body.headRadius);
  return {
    hip: lifted(hip), shoulder: lifted(shoulder), neckTop: lifted(neckTop), headCenter: lifted(headCenter),
    headRadius: body.headRadius, headDirection,
    legs: [0, 1].map((i) => ({ knee: lifted(legs[i].knee), ankle: lifted(legs[i].ankle), toe: lifted(legs[i].toe) })) as [LegPoints, LegPoints],
    arms: [0, 1].map((i) => ({ elbow: lifted(arms[i].elbow), hand: lifted(arms[i].hand) })) as [ArmPoints, ArmPoints]
  };
}
