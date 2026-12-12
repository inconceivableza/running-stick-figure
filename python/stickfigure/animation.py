"""A figure in motion: a model, a stride clock and what is shown, for a frame loop."""

from .stride import StrideClock


class FigureAnimation:
    """Call frame(seconds since the last frame) from the frame loop and draw the points it gives. While
    paused the figure holds its stride position, which may still be set by hand; stop() goes back to the
    resting position."""

    def __init__(self, model, speed_kmh, gradient=0.0, resting_position=0.0):
        self.model = model
        self.speed_kmh = speed_kmh
        self.gradient = gradient
        self.rate = 1.0
        self.playing = False
        self.resting_position = resting_position
        self.clock = StrideClock(resting_position)

    @property
    def stride_position(self):
        return self.clock.position

    @stride_position.setter
    def stride_position(self, position):
        self.clock.reset(position)

    def play(self):
        self.playing = True

    def pause(self):
        self.playing = False

    def stop(self):
        self.playing = False
        self.clock.reset(self.resting_position)

    def pose_after(self, seconds):
        if self.playing:
            self.clock.reset(self.clock.position
                             + seconds * self.model.strides_per_second(self.speed_kmh, self.gradient) * self.rate)
        return self.model.pose(self.speed_kmh, self.clock.position, self.gradient)

    def frame(self, seconds):
        return self.model.points(self.pose_after(seconds), self.gradient)

    def loop_frames(self, count):
        """The points at count evenly spaced stride positions of one stride, from the current one: the frames
        of a looped animation lasting 1 / model.strides_per_second(speed_kmh, gradient) seconds."""
        start = self.clock.position
        return [self.model.points_at(self.speed_kmh, start + i / count, self.gradient) for i in range(count)]
