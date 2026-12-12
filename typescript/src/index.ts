// The stick figure runner: pose (level 1), algorithms and tuning (level 2), points, drawing and SVG.

export { NEAR, FAR, JOINTS, standingPose, copyPose } from './pose';
export type { Pose, Sides, JointKey, JointInfo } from './pose';
export {
  PROPORTION_KEYS, PROPORTION_PRESETS, STANDARD_PROPORTIONS, DEFAULT_BODY, proportionPreset, bodyFromProportions
} from './proportions';
export type { Proportions, ProportionPreset, Body } from './proportions';
export {
  HEIGHT_M, TOP_KMH, CHANGE_KMH, StrideClock, stepsPerMinute, stridesPerSecond, strideLength, stanceShare,
  effectiveSpeed, gaitName
} from './stride';
export { ALGORITHMS, algorithmInfo } from './algorithms';
export type { AlgorithmId, AlgorithmInfo } from './algorithms';
export { FigureModel, DEFAULT_TUNING, STEEPEST } from './model';
export { CLIMB, climbStance, climbStrideLength, climbStridesPerSecond } from './climb';
export type { Tuning, FigureSetup } from './model';
export { FigureAnimation } from './animation';
export { skeleton } from './skeleton';
export type { Point, LegPoints, ArmPoints, FigurePoints } from './skeleton';
export { STYLES, VIEW_BOX, MIN_STROKE_PX, MIN_HEAD_PX, styleById, drawFigure } from './drawing';
export type { Style, ViewBox, Ink, Layer, StrokeItem, CircleItem, DrawItem, FigureDrawing } from './drawing';
export { PAGE_COLOURS, viewBoxAttribute, figureSvgMarkup, figureSvg, animatedFigureSvg } from './svg';
export type { SvgColours, SvgOptions } from './svg';
export { assembleApng, pngChunks, crc32 } from './apng';
export type { PngChunk } from './apng';
