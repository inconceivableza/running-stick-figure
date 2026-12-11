// From the figure's points to what a display draws: strokes and circles in view units, in a style.

import { FigurePoints, Point } from './skeleton';

export interface Style {
  id: string;
  name: string;
  note: string;
  /** Stroke width, in standing heights. */
  strokeWidth: number;
  /** An open (ringed) head rather than a solid one. */
  openHead: boolean;
  /** Opacity of the far arm and leg, drawn as one layer. */
  farOpacity: number;
  /** Width of the outline drawn on each side of the near arm and leg, in standing heights (0: none). */
  outline: number;
  /** The near arm and leg take the accent colour. */
  nearAccent: boolean;
}

export const STYLES: readonly Style[] = [
  { id: 'line', name: 'Line', note: 'One round stroke, solid head.',
    strokeWidth: 0.07, openHead: false, farOpacity: 1, outline: 0, nearAccent: false },
  { id: 'depth', name: 'Line with depth', note: 'The far arm and leg are drawn fainter, so the two sides read apart.',
    strokeWidth: 0.07, openHead: false, farOpacity: 0.45, outline: 0, nearAccent: false },
  { id: 'fine', name: 'Fine line', note: 'A thinner stroke and an open head.',
    strokeWidth: 0.045, openHead: true, farOpacity: 1, outline: 0, nearAccent: false },
  { id: 'pictogram', name: 'Pictogram', note: 'The Line style, with the near arm and leg outlined in black.',
    strokeWidth: 0.07, openHead: false, farOpacity: 1, outline: 0.035, nearAccent: false },
  { id: 'finedepth', name: 'Fine line depth', note: 'The Fine line style, with the far arm and leg drawn fainter.',
    strokeWidth: 0.045, openHead: true, farOpacity: 0.45, outline: 0, nearAccent: false },
  { id: 'twotone', name: 'Two colours', note: 'The near arm and leg take the second colour, the far ones are fainter.',
    strokeWidth: 0.07, openHead: false, farOpacity: 0.5, outline: 0, nearAccent: true }
];

export function styleById(id: string): Style {
  return STYLES.find((s) => s.id === id) ?? STYLES[0];
}

/** The box a figure is drawn in, in view units: standing heights, x forward, y DOWN, the ground at the
 * hip's foot at y = 0. A display scales it to its own pixels. */
export interface ViewBox { x: number; y: number; width: number; height: number }
export const VIEW_BOX: ViewBox = { x: -0.62, y: -1.1, width: 1.18, height: 1.16 };

/** No stroke is drawn thinner than this many pixels, and no head smaller than MIN_HEAD_PX in radius. */
export const MIN_STROKE_PX = 1.3;
export const MIN_HEAD_PX = 1.5;

/** Which colour an item takes: the figure's, its second colour, or the outline's (black). */
export type Ink = 'main' | 'accent' | 'outline';
/** The far layer is drawn first, as one layer at the style's farOpacity; then the body, then the near side. */
export type Layer = 'far' | 'body' | 'near';

/** A polyline with round caps and joins, in view units (y down). */
export interface StrokeItem { kind: 'stroke'; layer: Layer; ink: Ink; width: number; points: Point[] }
/** A circle in view units (y down): filled when strokeWidth is null, else a ring of that width. */
export interface CircleItem { kind: 'circle'; layer: Layer; ink: Ink; center: Point; radius: number; strokeWidth: number | null }
export type DrawItem = StrokeItem | CircleItem;

export interface FigureDrawing {
  viewBox: ViewBox;
  farOpacity: number;
  /** In drawing order. */
  items: DrawItem[];
}

/** A figure's points in view units (y down). */
function view(p: Point): Point {
  return { x: p.x, y: -p.y };
}

/**
 * What to draw for the points, in a style. pxPerHeight is the pixels a standing height is drawn at, so
 * that strokes stay at least MIN_STROKE_PX wide at small sizes.
 */
export function drawFigure(points: FigurePoints, style: Style, pxPerHeight: number): FigureDrawing {
  const px = Math.max(pxPerHeight || 100, 1);
  const width = Math.max(style.strokeWidth, MIN_STROKE_PX / px);
  const items: DrawItem[] = [];
  const stroke = (layer: Layer, ink: Ink, w: number, pts: Point[]): void => {
    items.push({ kind: 'stroke', layer, ink, width: w, points: pts.map(view) });
  };
  const legPoints = (i: number): Point[] => [points.hip, points.legs[i].knee, points.legs[i].ankle, points.legs[i].toe];
  const armPoints = (i: number): Point[] => [points.shoulder, points.arms[i].elbow, points.arms[i].hand];

  stroke('far', 'main', width, armPoints(1));
  stroke('far', 'main', width, legPoints(1));

  stroke('body', 'main', width, [points.hip, points.shoulder]);
  stroke('body', 'main', width, [points.shoulder, points.neckTop]);
  const r = Math.max(points.headRadius, MIN_HEAD_PX / px);
  const center = { x: points.neckTop.x + points.headDirection.x * r, y: points.neckTop.y + points.headDirection.y * r };
  items.push(style.openHead
    ? { kind: 'circle', layer: 'body', ink: 'main', center: view(center), radius: r - width / 2, strokeWidth: width }
    : { kind: 'circle', layer: 'body', ink: 'main', center: view(center), radius: r, strokeWidth: null });

  const near: Ink = style.nearAccent ? 'accent' : 'main';
  if (style.outline > 0) { stroke('near', 'outline', width + 2 * style.outline, legPoints(0)); }
  stroke('near', near, width, legPoints(0));
  if (style.outline > 0) { stroke('near', 'outline', width + 2 * style.outline, armPoints(0)); }
  stroke('near', near, width, armPoints(0));
  return { viewBox: VIEW_BOX, farOpacity: style.farOpacity, items };
}
