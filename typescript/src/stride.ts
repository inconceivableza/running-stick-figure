// Stride timing: how fast the legs turn over at a speed, and a clock to animate the stride with.

import { clamp, lerp, smoothstep, wrap } from './math';

/** The runner the speeds are scaled to, in metres. */
export const HEIGHT_M = 1.75;
/** The speed of the fullest bend, in km/h. */
export const TOP_KMH = 24;
/** About where walking becomes running, in km/h. */
export const CHANGE_KMH = 7.5;

/** 0 = walking, 1 = running (v in m/s). */
export function runShare(v: number): number { return smoothstep(1.9, 2.4, v); }

/** 0 = standing, 1 = moving (v in m/s). */
export function movingShare(v: number): number { return smoothstep(0, 0.8, v); }

/** A walk's steps a minute, changing to a run's where walking becomes running (walkRunKmh). */
export function stepsPerMinute(speedKmh: number, walkRunKmh = CHANGE_KMH): number {
  const v = speedKmh / 3.6;
  return lerp(60 + 40 * v, 148 + 7 * v, runShare(v * CHANGE_KMH / (walkRunKmh > 0 ? walkRunKmh : CHANGE_KMH)));
}

/** Strides (two steps) a second: how fast the stride position goes round. */
export function stridesPerSecond(speedKmh: number, walkRunKmh = CHANGE_KMH): number {
  return stepsPerMinute(speedKmh, walkRunKmh) / 120;
}

/** Ground covered in one stride, in standing heights. */
export function strideLength(speedKmh: number, walkRunKmh = CHANGE_KMH): number {
  return speedKmh / 3.6 / HEIGHT_M / stridesPerSecond(speedKmh, walkRunKmh);
}

export function walkStance(v: number): number { return clamp(0.68 - 0.045 * v, 0.5, 0.7); }

export function runStance(v: number): number {
  const vr = Math.max(v, 1.5);
  const contactS = 0.8 * 0.915 / Math.pow(vr, 0.87);
  return clamp(contactS * (148 + 7 * vr) / 120, 0.2, 0.5);
}

/** The share of a stride for which one foot is on the ground (v in m/s). */
export function stanceShare(v: number): number {
  return lerp(walkStance(v), runStance(v), runShare(v));
}

/**
 * The speed drawn for a speed: walking speeds are stretched so that walkRunKmh is drawn as CHANGE_KMH, where
 * the algorithms change from walking to running, and running speeds so that fullestBendKmh is drawn as TOP_KMH
 * (a fullestBendKmh of 0, or of TOP_KMH or more, stretches nothing beyond the walk).
 */
export function effectiveSpeed(speedKmh: number, fullestBendKmh: number, walkRunKmh = CHANGE_KMH): number {
  const walkRun = walkRunKmh > 0 ? walkRunKmh : CHANGE_KMH;
  if (speedKmh <= walkRun) { return speedKmh * CHANGE_KMH / walkRun; }
  const stretched = fullestBendKmh > 0 && fullestBendKmh < TOP_KMH;
  const fullest = Math.max(stretched ? fullestBendKmh : TOP_KMH, walkRun + 0.5);
  const drawn = CHANGE_KMH + (speedKmh - walkRun) * (TOP_KMH - CHANGE_KMH) / (fullest - walkRun);
  return stretched ? Math.min(TOP_KMH, drawn) : drawn;
}

export function gaitName(speedKmh: number): string {
  if (speedKmh < 0.5) { return 'Standing'; }
  if (speedKmh < 7) { return 'Walk'; }
  if (speedKmh < 10) { return 'Jog'; }
  if (speedKmh < 15) { return 'Run'; }
  if (speedKmh < 19.5) { return 'Fast run'; }
  return 'Sprint';
}

/**
 * The stride position of an animation: advance it by each frame's elapsed time at the speed shown.
 * Position 0 is the near foot landing; the far foot lands at 0.5.
 */
export class StrideClock {
  position: number;

  constructor(position = 0) {
    this.position = wrap(position);
  }

  /** Moves on by seconds at a speed (rate 0.5 plays at half speed) and gives the new position. */
  advance(seconds: number, speedKmh: number, rate = 1, walkRunKmh = CHANGE_KMH): number {
    this.position = wrap(this.position + seconds * stridesPerSecond(speedKmh, walkRunKmh) * rate);
    return this.position;
  }

  reset(position = 0): void {
    this.position = wrap(position);
  }
}
