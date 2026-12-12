package fit.livepace.stickfigure

import kotlin.math.abs
import kotlin.math.acos
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * The climbing gait: on a slope too steep to walk, the figure climbs on its hands and feet.
 *
 * The climb's shape: the hip is held hipOff of the leg's length off the slope and the shoulders shoulderOff of
 * the arm's length; at the middle of its hold a leg reaches legReach of its length and an arm armReach of its.
 * Each hold moves travel (standing heights) either side of its middle while the limb is on it, and a limb is
 * lifted lift (standing heights) off the slope on its way to the next. A limb is on the slope for stance of the
 * stride, so three are on it at any time.
 */
object Climb {
    const val HIP_OFF = 0.55
    const val SHOULDER_OFF = 0.65
    const val LEG_REACH = 0.88
    const val ARM_REACH = 0.85
    const val TRAVEL = 0.05
    const val LIFT = 0.07
    const val STANCE = 0.75

    /** Where in the stride each limb lands on its next hold: [near, far]. Each foot is followed by the other hand. */
    private val FOOT_LANDS = doubleArrayOf(0.0, 0.5)
    private val HAND_LANDS = doubleArrayOf(0.75, 0.25)

    /** Strides (four moves, one of each limb) a second when climbing: a walk's, halved, at most one. */
    fun stridesPerSecond(speedKmh: Double): Double = min(1.0, (60 + 40 * max(0.0, speedKmh) / 3.6) / 240)

    private class Hold(val along: Double, val off: Double)

    /** A limb's hold at its own share of the stride (0: it lands): along the slope from the middle, and off it. */
    private fun holdAt(p: Double, move: Double): Hold {
        if (p < STANCE) return Hold(TRAVEL * (1 - 2 * p / STANCE) * move, 0.0)
        val u = (p - STANCE) / (1 - STANCE)
        val e = smoothstep(0.0, 1.0, u)
        return Hold(TRAVEL * (2 * e - 1) * move, LIFT * 4 * u * (1 - u) * move)
    }

    private class Reach(val first: Double, val bend: Double)

    /** A two-part limb from its root to a point: the first part's angle from straight down (forward positive) and
     * the bend between the parts, with the joint forward of the line (a knee) or behind it (an elbow). */
    private fun reachFor(dx: Double, dy: Double, a: Double, b: Double, jointForward: Boolean): Reach {
        val r = clamp(sqrt(dx * dx + dy * dy), abs(a - b) + 1e-9, a + b)
        val toward = atan2(dx, -dy) / DEG
        val atRoot = acos(clamp((a * a + r * r - b * b) / (2 * a * r), -1.0, 1.0)) / DEG
        val atJoint = acos(clamp((a * a + b * b - r * r) / (2 * a * b), -1.0, 1.0)) / DEG
        return Reach(if (jointForward) toward + atRoot else toward - atRoot, 180 - atJoint)
    }

    /** The pose seen from the other side: facing back, every angle turned the other way. */
    private fun mirrored(p: Pose): Pose = Pose(
        -p.lean, -p.neck, p.lift,
        doubleArrayOf(-p.shoulder[0], -p.shoulder[1]), doubleArrayOf(-p.elbow[0], -p.elbow[1]),
        doubleArrayOf(-p.hip[0], -p.hip[1]), doubleArrayOf(-p.knee[0], -p.knee[1]),
        doubleArrayOf(-180 - p.ankle[0], -180 - p.ankle[1]),
    )

    /**
     * The climbing pose on a slope (degrees, uphill positive) at a stride position, with move the share of a
     * moving stride (0 holds still). Going up, the trunk leans along the slope so the hands reach it ahead of the
     * head, the feet below the hip, toes into the slope. Going down, the figure faces the slope: the climb up seen
     * from the other side, its stride run backwards.
     */
    fun pose(body: Body, slopeDeg: Double, position: Double, move: Double): Pose {
        if (slopeDeg < 0) return mirrored(pose(body, -slopeDeg, wrap(1 - position), move))
        val c = cos(slopeDeg * DEG)
        val s = sin(slopeDeg * DEG)
        val leg = body.thigh + body.shank
        val arm = body.upperArm + body.forearm
        val hipOff = HIP_OFF * leg
        val shoulderOff = SHOULDER_OFF * arm
        val lean = acos(clamp((shoulderOff - hipOff) / body.trunk, -1.0, 1.0)) / DEG - slopeDeg
        val shoulderX = body.trunk * sin(lean * DEG)
        val shoulderY = body.trunk * cos(lean * DEG)
        val footOff = body.foot * s                                  // toes square to the fall line, into the slope
        val legReach = LEG_REACH * leg
        val armReach = ARM_REACH * arm
        val feetAt = -sqrt(max(0.0, legReach * legReach - (hipOff - footOff) * (hipOff - footOff)))
        val handsAt = shoulderX * c + shoulderY * s + sqrt(max(0.0, armReach * armReach - shoulderOff * shoulderOff))
        // A point along the slope from the hip's foot on it, and off it; the hip is at (0, 0).
        fun onSlope(along: Double, off: Double) = Point(along * c - (off - hipOff) * s, along * s + (off - hipOff) * c)
        val pose = Pose(lean = lean, neck = -0.5 * lean)
        for (i in 0..1) {
            val f = holdAt(wrap(position - FOOT_LANDS[i]), move)
            val ankle = onSlope(feetAt + f.along, footOff + f.off)
            val l = reachFor(ankle.x, ankle.y, body.thigh, body.shank, true)
            pose.hip[i] = l.first + lean
            pose.knee[i] = l.bend
            pose.ankle[i] = l.bend - l.first
            val h = holdAt(wrap(position - HAND_LANDS[i]), move)
            val hand = onSlope(handsAt + h.along, h.off)
            val a = reachFor(hand.x - shoulderX, hand.y - shoulderY, body.upperArm, body.forearm, false)
            pose.shoulder[i] = a.first + lean
            pose.elbow[i] = a.bend
        }
        return pose
    }
}
