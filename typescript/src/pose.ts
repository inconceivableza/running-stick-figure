// Level 1: a pose is the bend of each joint, in degrees, 0 = standing straight with the arms hanging.

/** Index of the side nearer the viewer in a pair of joint angles. */
export const NEAR = 0;
/** Index of the side further from the viewer in a pair of joint angles. */
export const FAR = 1;

/** A joint's angle on each side: [near, far]. */
export type Sides = [number, number];

export interface Pose {
  /** Trunk forward of upright. */
  lean: number;
  /** Head forward of the trunk's line (negative: held back). */
  neck: number;
  /** How far the lowest foot is off the ground, square to it, in standing heights (the flight of a running stride). */
  lift: number;
  /** Upper arm forward of the trunk's line. */
  shoulder: Sides;
  /** Forearm bent up from the upper arm's line. */
  elbow: Sides;
  /** Thigh forward of the trunk's line. */
  hip: Sides;
  /** Shank bent back from the thigh's line. */
  knee: Sides;
  /** Toes raised from square to the shank. */
  ankle: Sides;
}

export function standingPose(): Pose {
  return { lean: 0, neck: 0, lift: 0, shoulder: [0, 0], elbow: [0, 0], hip: [0, 0], knee: [0, 0], ankle: [0, 0] };
}

export function copyPose(p: Pose): Pose {
  return {
    lean: p.lean, neck: p.neck, lift: p.lift,
    shoulder: [p.shoulder[0], p.shoulder[1]], elbow: [p.elbow[0], p.elbow[1]],
    hip: [p.hip[0], p.hip[1]], knee: [p.knee[0], p.knee[1]], ankle: [p.ankle[0], p.ankle[1]]
  };
}

export type JointKey = keyof Pose;

/** A pose's parameters, for a screen that sets them by hand: the range a control should offer. */
export interface JointInfo {
  key: JointKey;
  name: string;
  /** True for a pair of angles, near and far. */
  sided: boolean;
  min: number;
  max: number;
  unit: 'degrees' | 'heights';
}

export const JOINTS: readonly JointInfo[] = [
  { key: 'ankle', name: 'Ankle', sided: true, min: -50, max: 45, unit: 'degrees' },
  { key: 'knee', name: 'Knee', sided: true, min: 0, max: 150, unit: 'degrees' },
  { key: 'hip', name: 'Hip', sided: true, min: -45, max: 110, unit: 'degrees' },
  { key: 'neck', name: 'Neck', sided: false, min: -30, max: 30, unit: 'degrees' },
  { key: 'shoulder', name: 'Shoulder', sided: true, min: -90, max: 90, unit: 'degrees' },
  { key: 'elbow', name: 'Elbow', sided: true, min: 0, max: 150, unit: 'degrees' },
  { key: 'lean', name: 'Lean', sided: false, min: -10, max: 30, unit: 'degrees' },
  { key: 'lift', name: 'Lift', sided: false, min: 0, max: 0.15, unit: 'heights' }
];
