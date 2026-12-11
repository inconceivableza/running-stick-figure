package fit.livepace.stickfigure

import kotlin.math.atan
import kotlin.math.atan2
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToLong

/** The gradient of the fullest uphill or downhill change of gait. */
const val STEEPEST = 0.2

/**
 * bend scales every joint's angle. fullestBendKmh is the pace drawn as a sprint. maxLeanDeg is the trunk's
 * forward lean at the fullest bend on level ground (null: the algorithm's own). footSlide is how far a foot
 * slides back on the ground before it lifts, as a share of the algorithm's own. standingArmBendDeg is how far the
 * arms are held away from the body when standing still (0: hanging straight).
 */
data class Tuning(
    val bend: Double = 1.0,
    val fullestBendKmh: Double = TOP_KMH,
    val maxLeanDeg: Double? = null,
    val footSlide: Double = 1.0,
    val standingArmBendDeg: Double = 0.0,
)

/**
 * A figure with its algorithm, proportions and tuning. pose() gives the joint angles (level 1) for a speed,
 * stride position and gradient; points() turns a pose into the figure's points. Both are pure: an animation
 * calls them for each frame with the stride position of a StrideClock.
 */
class FigureModel(
    val algorithm: Algorithm = Algorithm.CURVES,
    val proportions: Proportions = STANDARD_PROPORTIONS,
    val tuning: Tuning = Tuning(),
) {
    val body: Body = Body.fromProportions(proportions)

    /** The joint angles at a speed (km/h), stride position (0..1, 0 = the near foot lands) and gradient
     * (rise over run, uphill positive). */
    fun pose(speedKmh: Double, stridePosition: Double, gradient: Double = 0.0): Pose {
        val t = tuning
        val drawnKmh = Stride.effectiveSpeed(max(0.0, speedKmh), t.fullestBendKmh)
        val position = wrap(stridePosition)
        val pose = Algorithms.pose(algorithm, drawnKmh, position, body, t.footSlide)
        val g = t.bend
        if (g != 1.0) {
            pose.lean *= g
            pose.neck *= g
            for (pair in listOf(pose.shoulder, pose.elbow, pose.hip, pose.knee, pose.ankle)) {
                pair[0] *= g
                pair[1] *= g
            }
        }
        val maxLean = t.maxLeanDeg
        if (maxLean != null) {
            val top = Algorithms.pose(algorithm, TOP_KMH, 0.0, body, t.footSlide).lean * g
            changeLean(pose, (if (top > 0.01) pose.lean * maxLean / top else 0.0) - pose.lean)
        }
        standingArms(pose, drawnKmh, t.standingArmBendDeg)
        onSlope(pose, gradient, drawnKmh)
        if (algorithm == Algorithm.FLAT_CURVES) holdFlat(pose, drawnKmh, position, gradient, t.footSlide)
        return landingFlat(pose, body, gradient)
    }

    /** The figure's points for a pose: one from pose(), or one set by hand. */
    fun points(pose: Pose, gradient: Double = 0.0): FigurePoints = skeleton(pose, body, gradient)

    fun pointsAt(speedKmh: Double, stridePosition: Double, gradient: Double = 0.0): FigurePoints =
        points(pose(speedKmh, stridePosition, gradient), gradient)

    private companion object {
        /** The arms held a little away from the body when standing: the near arm a little forward, the far arm
         * a little back, both elbows bent. It fades out as the figure starts to move. */
        fun standingArms(pose: Pose, speedKmh: Double, bendDeg: Double) {
            val still = bendDeg * (1 - Stride.movingShare(speedKmh / 3.6))
            if (still == 0.0) return
            pose.shoulder[0] += still
            pose.shoulder[1] -= 0.5 * still
            pose.elbow[0] += still
            pose.elbow[1] += still
        }

        /** Changes a pose's lean, keeping the legs' angle to the ground and the head as upright as before. */
        fun changeLean(pose: Pose, change: Double) {
            pose.lean += change
            pose.neck -= 0.5 * change
            pose.hip[0] += change
            pose.hip[1] += change
        }

        /** The stride on a slope: the legs turn half way to it, each foot keeps its level-ground angle to the
         * ground; uphill the trunk leans in and the knees drive higher, downhill the trunk is more upright. */
        fun onSlope(pose: Pose, gradient: Double, speedKmh: Double): Pose {
            if (gradient == 0.0) return pose
            val slope = atan(gradient) / DEG
            val move = Stride.movingShare(speedKmh / 3.6)
            val up = clamp(gradient / STEEPEST, 0.0, 1.0) * move
            val down = clamp(-gradient / STEEPEST, 0.0, 1.0) * move
            val turned = 0.5 * move * slope
            changeLean(pose, 9 * up - 6 * down)
            for (i in 0..1) {
                var thigh = pose.hip[i] - pose.lean
                val foot = thigh - pose.knee[i] + pose.ankle[i] + slope
                thigh += turned
                if (thigh > 0) thigh *= 1 + 0.3 * up + 0.1 * down
                pose.hip[i] = thigh + pose.lean
                pose.knee[i] = pose.knee[i] * (1 + 0.2 * up) + 8 * down
                pose.ankle[i] = foot - (thigh - pose.knee[i])
            }
            return pose
        }

        private val touchdowns = HashMap<Triple<Long, Long, Long>, Double>()

        /** Where in its stride the near foot of the Gait curves first touches the ground. */
        fun curvesTouchdown(speedKmh: Double, gradient: Double, footSlide: Double): Double {
            val key = Triple(jsRound(speedKmh * 20), jsRound(gradient * 1000), jsRound(footSlide * 100))
            synchronized(touchdowns) { touchdowns[key]?.let { return it } }
            var found = 0.0
            for (k in 0 until 90) {
                val p = -0.15 + k * 0.005
                val pose = onSlope(Algorithms.curvePose(speedKmh, wrap(p), footSlide), gradient, speedKmh)
                val leg = skeleton(pose, DEFAULT_BODY, gradient).legs[0]
                if (min(leg.ankle.y - gradient * leg.ankle.x, leg.toe.y - gradient * leg.toe.x) < 0.003) {
                    found = p
                    break
                }
            }
            synchronized(touchdowns) { touchdowns[key] = found }
            return found
        }

        private fun jsRound(x: Double): Long = kotlin.math.floor(x + 0.5).roundToLong()

        /** Each foot held flat on the ground from its touchdown for half as long as Foot path's lies flat. */
        fun holdFlat(pose: Pose, speedKmh: Double, position: Double, gradient: Double, footSlide: Double): Pose {
            val v = speedKmh / 3.6
            val move = Stride.movingShare(v)
            if (move <= 0) return pose
            val hold = 0.5 * Algorithms.footPathFlatShare(v, footSlide)
            val touch = curvesTouchdown(speedKmh, gradient, footSlide)
            val slope = atan(gradient) / DEG
            for (i in 0..1) {
                var p = wrap(position + 0.5 * i)
                if (p > 0.75) p -= 1
                val w = move * smoothstep(touch - 0.05, touch, p) * (1 - smoothstep(touch + hold, touch + hold + 0.05, p))
                val flat = slope + pose.knee[i] - (pose.hip[i] - pose.lean)
                pose.ankle[i] = lerp(pose.ankle[i], flat, w)
            }
            return pose
        }

        /** As a heel nears the ground, toes raised to the slope are brought down to it. */
        fun landingFlat(pose: Pose, body: Body, gradient: Double): Pose {
            val points = skeleton(pose, body, gradient)
            val slope = atan(gradient) / DEG
            for (i in 0..1) {
                val leg = points.legs[i]
                val pitch = atan2(leg.toe.y - leg.ankle.y, leg.toe.x - leg.ankle.x) / DEG - slope
                val heel = leg.ankle.y - gradient * leg.ankle.x
                if (pitch > 0) pose.ankle[i] -= pitch * (1 - smoothstep(0.01, 0.06, heel))
            }
            return pose
        }
    }
}
