// SVG of a figure drawing: markup for a page, a still file, and a looped stride as an animated file.

import { FigureDrawing, Ink, Style, VIEW_BOX, drawFigure } from './drawing';
import { FigurePoints, Point } from './skeleton';

export interface SvgColours {
  main: string;
  accent: string;
  outline: string;
  /** A background filling the view box, or null for none. */
  background: string | null;
}

/** Colours for markup inside a page: the element's color, and the CSS variable --fig-accent. */
export const PAGE_COLOURS: SvgColours = {
  main: 'currentColor', accent: 'var(--fig-accent, currentColor)', outline: '#000', background: null
};

export function viewBoxAttribute(): string {
  return [VIEW_BOX.x, VIEW_BOX.y, VIEW_BOX.width, VIEW_BOX.height].join(' ');
}

function num(n: number): string {
  return String(Math.round(n * 1000) / 1000);
}

function pathData(points: Point[]): string {
  return 'M' + points.map((p) => num(p.x) + ' ' + num(p.y)).join('L');
}

/** The markup of a drawing, for an <svg> whose viewBox is viewBoxAttribute(). */
export function figureSvgMarkup(drawing: FigureDrawing, colours: Partial<SvgColours> = {}): string {
  const c: SvgColours = { ...PAGE_COLOURS, ...colours };
  const ink = (i: Ink): string => (i === 'main' ? c.main : i === 'accent' ? c.accent : c.outline);
  let far = '', rest = '';
  for (const item of drawing.items) {
    let s: string;
    if (item.kind === 'stroke') {
      s = '<path d="' + pathData(item.points) + '" stroke="' + ink(item.ink) + '" stroke-width="' + num(item.width) + '"/>';
    } else if (item.strokeWidth === null) {
      s = '<circle cx="' + num(item.center.x) + '" cy="' + num(item.center.y) + '" r="' + num(item.radius) +
        '" fill="' + ink(item.ink) + '" stroke="none"/>';
    } else {
      s = '<circle cx="' + num(item.center.x) + '" cy="' + num(item.center.y) + '" r="' + num(item.radius) +
        '" stroke="' + ink(item.ink) + '" stroke-width="' + num(item.strokeWidth) + '"/>';
    }
    if (item.layer === 'far') { far += s; } else { rest += s; }
  }
  if (far && drawing.farOpacity < 1) { far = '<g opacity="' + drawing.farOpacity + '">' + far + '</g>'; }
  return '<g fill="none" stroke-linecap="round" stroke-linejoin="round">' + far + rest + '</g>';
}

export interface SvgOptions {
  /** The file's height in pixels; its width follows the view box. */
  heightPx: number;
  colours?: Partial<SvgColours>;
  /** Draws the ground line at this gradient (rise over run; a wall is any very large one or Infinity), or none
   * when null or left out. */
  groundGradient?: number | null;
}

function pxPerHeight(heightPx: number): number {
  return heightPx / VIEW_BOX.height;
}

function groundMarkup(gradient: number, px: number, main: string): string {
  let x0 = VIEW_BOX.x, x1 = VIEW_BOX.x + VIEW_BOX.width, y0 = -gradient * x0, y1 = -gradient * x1;
  if (Math.abs(gradient) > 1) {                    // steeper than 45 degrees: across the box from top to bottom
    y0 = VIEW_BOX.y; y1 = VIEW_BOX.y + VIEW_BOX.height; x0 = -y0 / gradient; x1 = -y1 / gradient;
  }
  return '<path d="M' + num(x0) + ' ' + num(y0) + 'L' + num(x1) + ' ' + num(y1) +
    '" fill="none" stroke="' + main + '" stroke-opacity="0.5" stroke-width="' + num(Math.max(0.008, 1 / px)) + '"/>';
}

function svgFile(options: SvgOptions, inner: string): string {
  const c: SvgColours = { ...PAGE_COLOURS, ...(options.colours ?? {}) };
  const width = Math.round(options.heightPx * VIEW_BOX.width / VIEW_BOX.height);
  const back = c.background
    ? '<rect x="' + num(VIEW_BOX.x) + '" y="' + num(VIEW_BOX.y) + '" width="' + num(VIEW_BOX.width) + '" height="' +
      num(VIEW_BOX.height) + '" fill="' + c.background + '"/>'
    : '';
  const ground = options.groundGradient == null ? '' : groundMarkup(options.groundGradient, pxPerHeight(options.heightPx), c.main);
  return '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<svg xmlns="http://www.w3.org/2000/svg" width="' + width + '" height="' + options.heightPx + '" viewBox="' +
    viewBoxAttribute() + '">' + back + ground + inner + '</svg>\n';
}

/** A still SVG file of the points. Give colours: a file has no page CSS to take currentColor from. */
export function figureSvg(points: FigurePoints, style: Style, options: SvgOptions): string {
  const drawing = drawFigure(points, style, pxPerHeight(options.heightPx));
  return svgFile(options, figureSvgMarkup(drawing, options.colours));
}

/**
 * An SVG file of a looped stride: frames are the points at evenly spaced stride positions, shown one at a
 * time over durationSeconds by SMIL. Where SMIL does not run, the first frame is shown.
 */
export function animatedFigureSvg(frames: FigurePoints[], style: Style, durationSeconds: number, options: SvgOptions): string {
  const px = pxPerHeight(options.heightPx), n = frames.length;
  const keyTimes = frames.map((_, i) => num(i / n)).join(';');
  let inner = '';
  frames.forEach((points, i) => {
    const values = frames.map((_, j) => (j === i ? 'inline' : 'none')).join(';');
    inner += '<g' + (i === 0 ? '' : ' display="none"') + '>' +
      '<animate attributeName="display" values="' + values + '" keyTimes="' + keyTimes + '" dur="' + num(durationSeconds) +
      's" calcMode="discrete" repeatCount="indefinite"/>' +
      figureSvgMarkup(drawFigure(points, style, px), options.colours) + '</g>';
  });
  return svgFile(options, inner);
}
