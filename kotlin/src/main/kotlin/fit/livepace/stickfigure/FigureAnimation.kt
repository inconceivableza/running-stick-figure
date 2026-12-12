package fit.livepace.stickfigure

/**
 * A figure in motion. Call frame(seconds since the last frame) from the display's frame callback (a
 * Choreographer frame, a Compose withFrameNanos loop) and draw the points it gives, through
 * FigureDrawing.of. While paused the figure holds its stride position, which may still be set by hand (a
 * slider); stop() goes back to the resting position.
 */
class FigureAnimation(
    var model: FigureModel,
    var speedKmh: Double,
    var gradient: Double = 0.0,
    val restingPosition: Double = 0.0,
) {
    /** 1 = real time, 0.5 = half speed. */
    var rate: Double = 1.0
    var playing: Boolean = false
        private set
    val clock = StrideClock(restingPosition)

    var stridePosition: Double
        get() = clock.position
        set(value) = clock.reset(value)

    fun play() { playing = true }
    fun pause() { playing = false }
    fun stop() {
        playing = false
        clock.reset(restingPosition)
    }

    /** The pose shown after seconds more of the animation (none move it while paused). */
    fun poseAfter(seconds: Double): Pose {
        if (playing) clock.reset(clock.position + seconds * model.stridesPerSecond(speedKmh, gradient) * rate)
        return model.pose(speedKmh, clock.position, gradient)
    }

    /** The points shown after seconds more of the animation. */
    fun frame(seconds: Double): FigurePoints = model.points(poseAfter(seconds), gradient)

    /** The points at count evenly spaced stride positions of one stride, from the current one: the frames of a
     * looped animation lasting 1 / model.stridesPerSecond(speedKmh, gradient) seconds. */
    fun loopFrames(count: Int): List<FigurePoints> {
        val start = clock.position
        return (0 until count).map { model.pointsAt(speedKmh, start + it.toDouble() / count, gradient) }
    }
}
