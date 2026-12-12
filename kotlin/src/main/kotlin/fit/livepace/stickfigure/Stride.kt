package fit.livepace.stickfigure

import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow

/** The runner the speeds are scaled to, in metres. */
const val HEIGHT_M = 1.75
/** The speed of the fullest bend, in km/h. */
const val TOP_KMH = 24.0
/** About where walking becomes running, in km/h. */
const val CHANGE_KMH = 7.5

/** Stride timing: how fast the legs turn over at a speed. */
object Stride {
    /** 0 = walking, 1 = running (v in m/s). */
    fun runShare(v: Double): Double = smoothstep(1.9, 2.4, v)

    /** 0 = standing, 1 = moving (v in m/s). */
    fun movingShare(v: Double): Double = smoothstep(0.0, 0.8, v)

    /** A walk's steps a minute, changing to a run's where walking becomes running (walkRunKmh). */
    fun stepsPerMinute(speedKmh: Double, walkRunKmh: Double = CHANGE_KMH): Double {
        val v = speedKmh / 3.6
        return lerp(60 + 40 * v, 148 + 7 * v, runShare(v * CHANGE_KMH / (if (walkRunKmh > 0) walkRunKmh else CHANGE_KMH)))
    }

    /** Strides (two steps) a second: how fast the stride position goes round. */
    fun stridesPerSecond(speedKmh: Double, walkRunKmh: Double = CHANGE_KMH): Double = stepsPerMinute(speedKmh, walkRunKmh) / 120

    /** Ground covered in one stride, in standing heights. */
    fun strideLength(speedKmh: Double, walkRunKmh: Double = CHANGE_KMH): Double =
        speedKmh / 3.6 / HEIGHT_M / stridesPerSecond(speedKmh, walkRunKmh)

    fun walkStance(v: Double): Double = clamp(0.68 - 0.045 * v, 0.5, 0.7)

    fun runStance(v: Double): Double {
        val vr = max(v, 1.5)
        val contactS = 0.8 * 0.915 / vr.pow(0.87)
        return clamp(contactS * (148 + 7 * vr) / 120, 0.2, 0.5)
    }

    /** The share of a stride for which one foot is on the ground (v in m/s). */
    fun stanceShare(v: Double): Double = lerp(walkStance(v), runStance(v), runShare(v))

    /**
     * The speed drawn for a speed: walking speeds are stretched so that walkRunKmh is drawn as CHANGE_KMH, where
     * the algorithms change from walking to running, and running speeds so that fullestBendKmh is drawn as
     * TOP_KMH (a fullestBendKmh of 0, or of TOP_KMH or more, stretches nothing beyond the walk).
     */
    fun effectiveSpeed(speedKmh: Double, fullestBendKmh: Double, walkRunKmh: Double = CHANGE_KMH): Double {
        val walkRun = if (walkRunKmh > 0) walkRunKmh else CHANGE_KMH
        if (speedKmh <= walkRun) return speedKmh * CHANGE_KMH / walkRun
        val stretched = fullestBendKmh > 0 && fullestBendKmh < TOP_KMH
        val fullest = max(if (stretched) fullestBendKmh else TOP_KMH, walkRun + 0.5)
        val drawn = CHANGE_KMH + (speedKmh - walkRun) * (TOP_KMH - CHANGE_KMH) / (fullest - walkRun)
        return if (stretched) min(TOP_KMH, drawn) else drawn
    }

    fun gaitName(speedKmh: Double): String = when {
        speedKmh < 0.5 -> "Standing"
        speedKmh < 7 -> "Walk"
        speedKmh < 10 -> "Jog"
        speedKmh < 15 -> "Run"
        speedKmh < 19.5 -> "Fast run"
        else -> "Sprint"
    }
}

/**
 * The stride position of an animation: advance it by each frame's elapsed time at the speed shown.
 * Position 0 is the near foot landing; the far foot lands at 0.5.
 */
class StrideClock(position: Double = 0.0) {
    var position: Double = wrap(position)
        private set

    /** Moves on by seconds at a speed (rate 0.5 plays at half speed) and gives the new position. */
    fun advance(seconds: Double, speedKmh: Double, rate: Double = 1.0, walkRunKmh: Double = CHANGE_KMH): Double {
        position = wrap(position + seconds * Stride.stridesPerSecond(speedKmh, walkRunKmh) * rate)
        return position
    }

    fun reset(position: Double = 0.0) {
        this.position = wrap(position)
    }
}
