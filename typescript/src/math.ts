// Small numeric helpers shared by the model. Angles are in degrees unless a name says otherwise.

export const DEG = Math.PI / 180;

export function clamp(x: number, low: number, high: number): number {
  return x < low ? low : x > high ? high : x;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** x wrapped into [0, 1). */
export function wrap(x: number): number {
  return x - Math.floor(x);
}

/** One cosine cycle per unit of x. */
export function wave(x: number): number {
  return Math.cos(2 * Math.PI * x);
}

/** A turning point of a periodic curve: [position in the stride, value]. */
export type Turn = readonly [number, number];

/** A periodic curve through turning points, eased between them by half cosines. */
export function throughTurns(turns: readonly Turn[], position: number): number {
  const points = turns.map((t): [number, number] => [wrap(t[0]), t[1]]);
  points.sort((a, b) => a[0] - b[0]);
  const n = points.length;
  let p = wrap(position);
  if (p < points[0][0]) { p += 1; }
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

/** A periodic smooth curve through evenly spaced keys (Catmull-Rom). */
export function throughKeys(keys: readonly number[], position: number): number {
  const n = keys.length;
  const x = wrap(position) * n;
  const i = Math.floor(x) % n;
  const t = x - Math.floor(x);
  const p0 = keys[(i + n - 1) % n], p1 = keys[i], p2 = keys[(i + 1) % n], p3 = keys[(i + 2) % n];
  return 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t +
    (3 * p1 - p0 - 3 * p2 + p3) * t * t * t);
}
