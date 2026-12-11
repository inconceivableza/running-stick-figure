// How long each part of the body is.

/**
 * Segment lengths on any common scale (the presets use percent of the height). The head is given by its
 * height (diameter). Head, neck, trunk, thigh and shank together make the standing height; the arms and
 * feet are on the same scale but not part of the height.
 */
export interface Proportions {
  head: number;
  neck: number;
  upperArm: number;
  forearm: number;
  trunk: number;
  thigh: number;
  shank: number;
  foot: number;
}

export const PROPORTION_KEYS: readonly (keyof Proportions)[] =
  ['head', 'neck', 'upperArm', 'forearm', 'trunk', 'thigh', 'shank', 'foot'];

export interface ProportionPreset {
  id: string;
  name: string;
  note: string;
  proportions: Proportions;
}

export const PROPORTION_PRESETS: readonly ProportionPreset[] = [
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

export function proportionPreset(id: string): ProportionPreset | undefined {
  return PROPORTION_PRESETS.find((p) => p.id === id);
}

/** Segment lengths as fractions of the standing height. */
export interface Body {
  thigh: number;
  shank: number;
  foot: number;
  trunk: number;
  neck: number;
  headRadius: number;
  upperArm: number;
  forearm: number;
}

export function bodyFromProportions(p: Proportions): Body {
  const height = p.head + p.neck + p.trunk + p.thigh + p.shank;
  const k = height > 0 ? 1 / height : 1;
  return {
    thigh: p.thigh * k, shank: p.shank * k, foot: p.foot * k,
    trunk: p.trunk * k, neck: p.neck * k, headRadius: p.head * k / 2,
    upperArm: p.upperArm * k, forearm: p.forearm * k
  };
}

export const STANDARD_PROPORTIONS: Proportions = PROPORTION_PRESETS[0].proportions;
export const DEFAULT_BODY: Body = bodyFromProportions(STANDARD_PROPORTIONS);
