package fit.livepace.stickfigure

import kotlin.math.cos
import kotlin.math.min
import kotlin.math.sin

/** A point in standing heights: x forward, y up. */
data class Point(val x: Double, val y: Double)

data class LegPoints(val knee: Point, val ankle: Point, val toe: Point)

data class ArmPoints(val elbow: Point, val hand: Point)

/**
 * The figure's points, x forward and y up. The hip is above x = 0; the ground is the line y = gradient * x,
 * with the lowest point of the feet on it (or the pose's lift above it). legs and arms are [near, far].
 */
data class FigurePoints(
    val hip: Point,
    val shoulder: Point,
    val neckTop: Point,
    val headCenter: Point,
    val headRadius: Double,
    /** Unit vector from the neck to the head's centre. */
    val headDirection: Point,
    val legs: List<LegPoints>,
    val arms: List<ArmPoints>,
)

private fun down(angle: Double) = Point(sin(angle * DEG), -cos(angle * DEG))

private fun from(p: Point, direction: Point, length: Double) = Point(p.x + direction.x * length, p.y + direction.y * length)

fun skeleton(pose: Pose, body: Body = DEFAULT_BODY, gradient: Double = 0.0): FigurePoints {
    val hip = Point(0.0, 0.0)
    val shoulder = from(hip, Point(sin(pose.lean * DEG), cos(pose.lean * DEG)), body.trunk)
    val headAngle = pose.lean + pose.neck
    val headDirection = Point(sin(headAngle * DEG), cos(headAngle * DEG))
    val legs = ArrayList<LegPoints>(2)
    val arms = ArrayList<ArmPoints>(2)
    var lowest = Double.POSITIVE_INFINITY
    for (i in 0..1) {
        val thighAngle = pose.hip[i] - pose.lean
        val shankAngle = thighAngle - pose.knee[i]
        val knee = from(hip, down(thighAngle), body.thigh)
        val ankle = from(knee, down(shankAngle), body.shank)
        val toe = from(ankle, down(shankAngle + 90 + pose.ankle[i]), body.foot)
        lowest = min(lowest, min(ankle.y - gradient * ankle.x, toe.y - gradient * toe.x))
        legs.add(LegPoints(knee, ankle, toe))
        val upperArmAngle = pose.shoulder[i] - pose.lean
        val elbow = from(shoulder, down(upperArmAngle), body.upperArm)
        arms.add(ArmPoints(elbow, from(elbow, down(upperArmAngle + pose.elbow[i]), body.forearm)))
    }
    val raise = pose.lift - lowest
    fun lifted(p: Point) = Point(p.x, p.y + raise)
    val neckTop = from(shoulder, headDirection, body.neck)
    val headCenter = from(neckTop, headDirection, body.headRadius)
    return FigurePoints(
        hip = lifted(hip), shoulder = lifted(shoulder), neckTop = lifted(neckTop), headCenter = lifted(headCenter),
        headRadius = body.headRadius, headDirection = headDirection,
        legs = legs.map { LegPoints(lifted(it.knee), lifted(it.ankle), lifted(it.toe)) },
        arms = arms.map { ArmPoints(lifted(it.elbow), lifted(it.hand)) },
    )
}
