package fit.livepace.stickfigure

import kotlin.math.abs
import kotlin.math.acos
import kotlin.math.asin
import kotlin.math.atan
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToLong
import kotlin.math.sin

/** The gradient of the fullest uphill or downhill change of gait. */
const val STEEPEST = 0.2

/**
 * bend scales every joint's angle. fullestBendKmh is the pace drawn as a sprint. maxLeanDeg is the trunk's
 * forward lean at the fullest bend on level ground (null: the algorithm's own). footSlide is how far a foot
 * slides back on the ground before it lifts, as a share of the algorithm's own. standingArmBendDeg is how far the
 * arms are held away from the body when standing still (0: hanging straight). walkRunKmh is the pace at which
 * walking changes to running: walking speeds are stretched so that it is drawn where the algorithms change from
 * walking to running (CHANGE_KMH), and the step rate changes with it. walkClimbDeg is the slope, in degrees up or
 * down, from which the figure climbs on its hands and feet rather than walks.
 */
data class Tuning(
    val bend: Double = 1.0,
    val fullestBendKmh: Double = TOP_KMH,
    val maxLeanDeg: Double? = null,
    val footSlide: Double = 1.0,
    val standingArmBendDeg: Double = 0.0,
    val walkRunKmh: Double = CHANGE_KMH,
    val walkClimbDeg: Double = 70.0,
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

    /** Whether the figure climbs on a gradient (rise over run, uphill positive; a wall is any very large one or
     * infinity): from walkClimbDeg up or down. */
    fun climbs(gradient: Double): Boolean = abs(atan(gradient) / DEG) >= tuning.walkClimbDeg - 1e-9

    /** Strides a second at a speed on a gradient: how fast the stride position goes round. A climbing stride is
     * four moves, one of each hand and foot. */
    fun stridesPerSecond(speedKmh: Double, gradient: Double = 0.0): Double =
        if (climbs(gradient)) Climb.stridesPerSecond(speedKmh) else Stride.stridesPerSecond(speedKmh, tuning.walkRunKmh)

    /** Ground covered in one stride, along the ground, in standing heights. Climbing, it is what a hold moves by
     * while a hand or foot is on it, the hold being passed over in stance of the stride. */
    fun strideLength(speedKmh: Double, gradient: Double = 0.0): Double {
        if (!climbs(gradient)) return Stride.strideLength(speedKmh, tuning.walkRunKmh)
        val drawnKmh = Stride.effectiveSpeed(max(0.0, speedKmh), tuning.fullestBendKmh, tuning.walkRunKmh)
        return 2 * Climb.TRAVEL / Climb.STANCE * Stride.movingShare(drawnKmh / 3.6)
    }

    /** The joint angles at a speed (km/h), stride position (0..1, 0 = the near foot lands) and gradient
     * (rise over run, uphill positive; a wall is any very large one or infinity). */
    fun pose(speedKmh: Double, stridePosition: Double, gradient: Double = 0.0): Pose {
        val t = tuning
        val drawnKmh = Stride.effectiveSpeed(max(0.0, speedKmh), t.fullestBendKmh, t.walkRunKmh)
        val position = wrap(stridePosition)
        if (climbs(gradient)) return Climb.pose(body, atan(gradient) / DEG, position, Stride.movingShare(drawnKmh / 3.6))
        val pose = tunedPose(drawnKmh, position, t.footSlide)
        if (t.footSlide != 1.0 && algorithm != Algorithm.FOOT_PATH) {
            keepFeetDown(pose, tunedPose(drawnKmh, position, 1.0), body)
        }
        standingArms(pose, drawnKmh, t.standingArmBendDeg, body)
        onSlope(pose, gradient, drawnKmh)
        if (algorithm == Algorithm.FLAT_CURVES) holdFlat(pose, drawnKmh, position, gradient, t.footSlide)
        return landingFlat(pose, body, gradient)
    }

    /** The algorithm's pose with the bend and the forward lean. */
    private fun tunedPose(drawnKmh: Double, position: Double, footSlide: Double): Pose {
        val t = tuning
        val pose = Algorithms.pose(algorithm, drawnKmh, position, body, footSlide)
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
            val top = Algorithms.pose(algorithm, TOP_KMH, 0.0, body, 1.0).lean * g
            changeLean(pose, (if (top > 0.01) pose.lean * maxLean / top else 0.0) - pose.lean)
        }
        return pose
    }

    /** The figure's points for a pose: one from pose(), or one set by hand. */
    fun points(pose: Pose, gradient: Double = 0.0): FigurePoints = skeleton(pose, body, gradient)

    fun pointsAt(speedKmh: Double, stridePosition: Double, gradient: Double = 0.0): FigurePoints =
        points(pose(speedKmh, stridePosition, gradient), gradient)

    private companion object {
        /**
         * How far a foot is held by keepFeetDown, as shares of the leg's length: fully while it is no higher
         * than the first above the ground and not at all from the second; and from not at all with the ankle
         * under the hip to fully this far behind it.
         */
        val HOLD_LIFT = doubleArrayOf(0.05, 0.25)
        const val HOLD_BEHIND = 0.15

        /**
         * The foot slide on a pose whose feet follow no path of their own: a thigh turned further back (or
         * less far) by the slide keeps its foot at the height under the hip it has with no slide, at the same
         * angle, by the bend of its knee. So a foot stays on the ground for as long as it does with no slide,
         * and lifts further back (or nearer). Where even a straight leg cannot reach that far back, the thigh
         * turns back only as far as a straight leg reaches. The hold is for a foot down behind the hip: it fades
         * out as the foot lifts and as it comes forward under the hip, so a foot in the air or in front follows
         * the slide alone.
         */
        fun keepFeetDown(pose: Pose, unslid: Pose, body: Body) {
            val t = body.thigh
            val s = body.shank
            val low = skeleton(unslid, body).legs.map { min(it.ankle.y, it.toe.y) }
            for (i in 0..1) {
                val unslidThigh = unslid.hip[i] - unslid.lean
                val unslidShank = unslidThigh - unslid.knee[i]
                val ankleX = t * sin(unslidThigh * DEG) + s * sin(unslidShank * DEG)
                val hold = (1 - smoothstep(HOLD_LIFT[0] * (t + s), HOLD_LIFT[1] * (t + s), low[i])) *
                    smoothstep(0.0, -HOLD_BEHIND * (t + s), ankleX)
                if (hold == 0.0) continue
                val thigh = pose.hip[i] - pose.lean
                val footAngle = unslidShank + 90 + unslid.ankle[i]
                val ankleY = -t * cos(unslidThigh * DEG) - s * cos(unslidShank * DEG)
                // The shank's angle that puts the ankle at that height, turned back.
                var leg = thigh
                var shank = -acos(clamp((-ankleY - t * cos(thigh * DEG)) / s, -1.0, 1.0)) / DEG
                if (shank > thigh) {
                    leg = -acos(clamp(-ankleY / (t + s), -1.0, 1.0)) / DEG
                    shank = leg
                }
                pose.hip[i] = lerp(pose.hip[i], leg + pose.lean, hold)
                pose.knee[i] = lerp(pose.knee[i], leg - shank, hold)
                pose.ankle[i] = lerp(pose.ankle[i], footAngle - 90 - shank, hold)
            }
        }

        /**
         * The arms held a little away from the body when standing, so they show: the front upper arm turned a quarter
         * of the bend forward and its elbow bent by the bend, and the back upper arm turned back until its elbow is
         * two thirds as far behind the body as the front hand is in front of it, with the back hand in front of that
         * elbow, half as far behind the body. It fades out as the figure starts to move.
         */
        fun standingArms(pose: Pose, speedKmh: Double, bendDeg: Double, body: Body) {
            val share = 1 - Stride.movingShare(speedKmh / 3.6)
            val still = bendDeg * share
            if (still == 0.0) return
            val front = pose.shoulder[0] + 0.25 * still
            val frontElbow = pose.elbow[0] + still
            val ahead = body.upperArm * sin(front * DEG) + body.forearm * sin((front + frontElbow) * DEG)
            val behind = 2 * ahead / 3
            val back = -asin(clamp(behind / body.upperArm, -1.0, 1.0)) / DEG
            val backForearm = asin(clamp(behind / 2 / body.forearm, -1.0, 1.0)) / DEG
            pose.shoulder[0] = front
            pose.shoulder[1] = lerp(pose.shoulder[1], back, share)
            pose.elbow[0] = frontElbow
            pose.elbow[1] = lerp(pose.elbow[1], backForearm - back, share)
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
