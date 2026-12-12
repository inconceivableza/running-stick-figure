// A figure in motion: a model, a stride clock and what is shown, for a display's frame callback.

import { FigureModel } from './model';
import { Pose } from './pose';
import { FigurePoints } from './skeleton';
import { StrideClock } from './stride';

/**
 * Call frame(seconds since the last frame) from the display's frame callback (requestAnimationFrame,
 * Choreographer, CADisplayLink, a server's frame loop) and draw the points it gives. While paused the
 * figure holds its stride position, which may still be set by hand (a slider); stop() goes back to the
 * resting position.
 */
export class FigureAnimation {
  model: FigureModel;
  speedKmh: number;
  gradient: number;
  /** 1 = real time, 0.5 = half speed. */
  rate = 1;
  playing = false;
  readonly restingPosition: number;
  readonly clock: StrideClock;

  constructor(model: FigureModel, speedKmh: number, gradient = 0, restingPosition = 0) {
    this.model = model;
    this.speedKmh = speedKmh;
    this.gradient = gradient;
    this.restingPosition = restingPosition;
    this.clock = new StrideClock(restingPosition);
  }

  get stridePosition(): number { return this.clock.position; }
  set stridePosition(position: number) { this.clock.reset(position); }

  play(): void { this.playing = true; }
  pause(): void { this.playing = false; }
  stop(): void { this.playing = false; this.clock.reset(this.restingPosition); }

  /** The pose shown after seconds more of the animation (none move it while paused). */
  poseAfter(seconds: number): Pose {
    if (this.playing) {
      this.clock.reset(this.clock.position + seconds * this.model.stridesPerSecond(this.speedKmh, this.gradient) * this.rate);
    }
    return this.model.pose(this.speedKmh, this.clock.position, this.gradient);
  }

  /** The points shown after seconds more of the animation. */
  frame(seconds: number): FigurePoints {
    return this.model.points(this.poseAfter(seconds), this.gradient);
  }

  /** The points at count evenly spaced stride positions of one stride, from the current one: the frames of a
   * looped animation lasting 1 / model.stridesPerSecond(speedKmh, gradient) seconds. */
  loopFrames(count: number): FigurePoints[] {
    const start = this.clock.position;
    const out: FigurePoints[] = [];
    for (let i = 0; i < count; i++) { out.push(this.model.pointsAt(this.speedKmh, start + i / count, this.gradient)); }
    return out;
  }
}
