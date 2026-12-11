package fit.livepace.stickfigure

import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.acos
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.sin
import kotlin.math.sqrt

/** Level 2: the algorithms that give a pose for a speed and a stride position, on level ground. */
enum class Algorithm(val id: String, val displayName: String, val note: String) {
    EASED("eased", "Eased bend",
        "One stride shape, with every joint's bend rising quickly at low speeds and levelling off towards a sprint."),
    KEYS("keys", "Key poses", "A walk, a jog, a run and a sprint, each set by hand as eight poses, blended by speed."),
    CURVES("curves", "Gait curves",
        "Each joint follows a curve of its own shaped on measured strides. Walking and running are different strides, changing over near 7.5 km/h."),
    FLAT_CURVES("flatcurves", "Curves, flat foot",
        "Gait curves, with each foot held flat on the ground after it lands for about half as long as Foot path holds it."),
    FOOT_PATH("footpath", "Foot path",
        "The feet are placed first: still on the ground while down, lifted higher behind as the speed rises. Hips and knees follow.");

    companion object {
        fun byId(id: String): Algorithm? = entries.firstOrNull { it.id == id }
    }
}

internal class LegAngles(val thigh: Double, val knee: Double, val ankle: Double)
internal class ArmAngles(val shoulder: Double, val elbow: Double)

internal object Algorithms {

    /** A thigh behind (negative) goes further back by footSlide, so the foot slides further back before it lifts. */
    private fun slid(leg: LegAngles, footSlide: Double) =
        if (leg.thigh < 0) LegAngles(leg.thigh * footSlide, leg.knee, leg.ankle) else leg

    /** The far side does what the near side does, half a stride later. */
    private fun buildPose(position: Double, lean: Double, neck: Double, lift: Double,
                          leg: (Double) -> LegAngles, arm: (Double) -> ArmAngles): Pose {
        val p0 = wrap(position)
        val p1 = wrap(position + 0.5)
        val l0 = leg(p0)
        val l1 = leg(p1)
        val a0 = arm(p0)
        val a1 = arm(p1)
        return Pose(
            lean, neck, max(0.0, lift),
            doubleArrayOf(a0.shoulder, a1.shoulder),
            doubleArrayOf(max(0.0, a0.elbow), max(0.0, a1.elbow)),
            doubleArrayOf(l0.thigh + lean, l1.thigh + lean),
            doubleArrayOf(max(0.0, l0.knee), max(0.0, l1.knee)),
            doubleArrayOf(l0.ankle, l1.ankle),
        )
    }

    // ---- Eased bend ----

    private fun easedPose(speedKmh: Double, position: Double, footSlide: Double): Pose {
        val b = clamp((max(speedKmh, 0.0) / TOP_KMH).pow(0.6), 0.0, 1.1)
        val leg = { p: Double ->
            val kick = (1 + wave(p - 0.66)) / 2
            slid(LegAngles(b * (14 + 46 * wave(p - 0.86)), b * (20 + 105 * kick * kick),
                b * (-6 + 12 * wave(2 * (p - 0.12)) + 10 * wave(p - 0.05))), footSlide)
        }
        val arm = { p: Double -> ArmAngles(b * (-6 + 50 * wave(p - 0.36)), b * (92 + 16 * wave(p - 0.36))) }
        val lean = 16 * b
        val lift = 0.045 * smoothstep(7.0, 20.0, speedKmh) * max(0.0, wave(2 * (position - 0.43)))
        return buildPose(position, lean, -0.5 * lean, lift, leg, arm)
    }

    // ---- Key poses ----

    private class Gait(val kmh: Double, val lean: Double, val neck: Double, val thigh: DoubleArray, val knee: DoubleArray,
                       val ankle: DoubleArray, val shoulder: DoubleArray, val elbow: DoubleArray, val lift: DoubleArray)

    private fun d(vararg x: Double) = x

    private val gaits = listOf(
        Gait(0.0, 0.0, 0.0, DoubleArray(8), DoubleArray(8), DoubleArray(8), DoubleArray(8), DoubleArray(8), DoubleArray(4)),
        Gait(5.0, 3.0, -2.0,
            d(24.0, 14.0, 0.0, -12.0, -20.0, -12.0, 10.0, 26.0), d(5.0, 18.0, 10.0, 5.0, 12.0, 42.0, 62.0, 28.0),
            d(0.0, 4.0, 10.0, 12.0, 0.0, -18.0, -5.0, 3.0), d(-22.0, -16.0, -4.0, 10.0, 18.0, 12.0, -2.0, -16.0),
            d(12.0, 10.0, 12.0, 20.0, 28.0, 24.0, 16.0, 12.0), d(0.0, 0.0, 0.0, 0.0)),
        Gait(8.5, 6.0, -3.0,
            d(24.0, 10.0, -6.0, -18.0, -20.0, -4.0, 18.0, 28.0), d(15.0, 36.0, 28.0, 18.0, 45.0, 78.0, 70.0, 32.0),
            d(3.0, 24.0, 10.0, -15.0, -20.0, -10.0, 0.0, 5.0), d(-32.0, -22.0, -5.0, 12.0, 20.0, 12.0, -6.0, -24.0),
            d(78.0, 80.0, 85.0, 92.0, 95.0, 90.0, 84.0, 78.0), d(0.0, 0.0, 0.0, 0.01)),
        Gait(13.0, 9.0, -4.0,
            d(28.0, 8.0, -14.0, -26.0, -18.0, 8.0, 32.0, 38.0), d(18.0, 42.0, 26.0, 22.0, 70.0, 100.0, 84.0, 40.0),
            d(5.0, 26.0, 8.0, -22.0, -18.0, -8.0, 0.0, 6.0), d(-42.0, -30.0, -8.0, 16.0, 28.0, 18.0, -6.0, -30.0),
            d(80.0, 84.0, 90.0, 98.0, 102.0, 96.0, 88.0, 80.0), d(0.0, 0.0, 0.004, 0.028)),
        Gait(22.0, 14.0, -7.0,
            d(30.0, 2.0, -24.0, -30.0, -8.0, 30.0, 58.0, 56.0), d(22.0, 40.0, 18.0, 45.0, 105.0, 128.0, 95.0, 50.0),
            d(-2.0, 20.0, -20.0, -28.0, -15.0, -5.0, 0.0, 0.0), d(-60.0, -40.0, -5.0, 30.0, 48.0, 32.0, -5.0, -42.0),
            d(72.0, 80.0, 95.0, 108.0, 112.0, 102.0, 88.0, 74.0), d(0.0, 0.0, 0.03, 0.05)),
    )

    private fun keyPose(speedKmh: Double, position: Double, footSlide: Double): Pose {
        var i = 0
        while (i < gaits.size - 2 && speedKmh > gaits[i + 1].kmh) i++
        val g0 = gaits[i]
        val g1 = gaits[i + 1]
        val t = clamp((speedKmh - g0.kmh) / (g1.kmh - g0.kmh), 0.0, 1.0)
        fun mix(keys: (Gait) -> DoubleArray, p: Double) = lerp(throughKeys(keys(g0), p), throughKeys(keys(g1), p), t)
        val leg = { p: Double -> slid(LegAngles(mix({ it.thigh }, p), mix({ it.knee }, p), mix({ it.ankle }, p)), footSlide) }
        val arm = { p: Double -> ArmAngles(mix({ it.shoulder }, p), mix({ it.elbow }, p)) }
        return buildPose(position, lerp(g0.lean, g1.lean, t), lerp(g0.neck, g1.neck, t), mix({ it.lift }, position * 2), leg, arm)
    }

    // ---- Gait curves ----

    fun leanFor(v: Double): Double =
        Stride.movingShare(v) * lerp(1 + 2 * min(v, 2.4), 5 + 1.6 * (max(v, 1.9) - 2), Stride.runShare(v))

    /** The arm swings against its own side's leg: furthest back as that foot lands. */
    private fun armCurves(v: Double): (Double) -> ArmAngles {
        val run = Stride.runShare(v)
        val move = Stride.movingShare(v)
        val vw = min(v, 2.4)
        val vr = max(v, 1.9) - 2
        val back = move * lerp(-(6 + 12 * vw), -(28 + 6 * vr), run)
        val fwd = move * lerp(12 * vw - 2, 8 + 7 * vr, run)
        val bentBack = move * lerp(6 + 5 * vw, 78 - 3 * vr, run)
        val bentFwd = move * lerp(14 + 14 * vw, 88 + 4 * vr, run)
        return { p ->
            ArmAngles(throughTurns(listOf(0.02 to back, 0.52 to fwd), p), throughTurns(listOf(0.02 to bentBack, 0.52 to bentFwd), p))
        }
    }

    private fun slidRunStance(v: Double, footSlide: Double): Double {
        val d = Stride.runStance(v)
        return if (footSlide == 1.0) d else clamp(d * footSlide, 0.1, 0.6)
    }

    fun curvePose(speedKmh: Double, position: Double, footSlide: Double): Pose {
        val v = speedKmh / 3.6
        val run = Stride.runShare(v)
        val move = Stride.movingShare(v)
        val vw = min(v, 2.4)
        val vr = max(v, 1.9) - 2
        val d = slidRunStance(v, footSlide)
        val walkThigh = listOf(0.52 to -(6 + 9 * vw) * footSlide, 0.87 to 14 + 9 * vw)
        val walkKnee = listOf(0.13 to 8 + 7 * vw, 0.40 to 4.0, 0.73 to 56 + 9 * vw, 0.97 to 3.0)
        val walkAnkle = listOf(0.08 to -5.0, 0.46 to 11.0, 0.63 to -(12 + 5 * vw), 0.73 to 3.0)
        val runThigh = listOf(d + 0.04 to -(16 + 2.6 * vr) * footSlide, d + 0.72 * (1 - d) to min(66.0, 22 + 6.5 * vr))
        val runKnee = listOf(0.4 * d to 38 + vr, 0.95 * d to 14 + vr, d + 0.47 * (1 - d) to min(135.0, 72 + 11 * vr), 0.97 to 12 + 1.5 * vr)
        val runAnkle = listOf(0.0 to 8 - 2.5 * vr, 0.5 * d to 22 + 0.8 * vr, d + 0.02 to -(16 + 2.5 * vr), d + 0.5 * (1 - d) to 3.0)
        fun mix(walk: List<Pair<Double, Double>>, running: List<Pair<Double, Double>>, p: Double) =
            move * lerp(throughTurns(walk, p), throughTurns(running, p), run)
        val leg = { p: Double -> LegAngles(mix(walkThigh, runThigh, p), mix(walkKnee, runKnee, p), mix(walkAnkle, runAnkle, p)) }

        // Both feet are off the ground between one foot leaving and the other landing.
        var lift = 0.0
        val inStep = wrap(position * 2) / 2
        if (run > 0 && d < 0.5 && inStep > d) {
            val flightS = (0.5 - d) / Stride.stridesPerSecond(speedKmh)
            val s = (inStep - d) / (0.5 - d)
            lift = run * 2.5 * (9.81 * flightS * flightS / 8 / HEIGHT_M) * 4 * s * (1 - s)
        }
        val lean = leanFor(v)
        return buildPose(position, lean, -0.5 * lean, lift, leg, armCurves(v))
    }

    // ---- Foot path ----

    /** The share of a foot's stance for which Foot path keeps its heel down. */
    fun heelDownShare(v: Double): Double = lerp(0.58, lerp(0.5, 0.3, smoothstep(2.4, 6.2, v)), Stride.runShare(v))

    fun footPathStance(v: Double, footSlide: Double): Double {
        val d = Stride.stanceShare(v)
        return if (footSlide == 1.0) d else clamp(d * footSlide, 0.1, 0.85)
    }

    /** The share of the stride for which Foot path's foot lies flat. */
    fun footPathFlatShare(v: Double, footSlide: Double): Double {
        val h = heelDownShare(v)
        return footPathStance(v, footSlide) * (h + 0.25 * (1 - h))
    }

    /** How far behind the hip a foot may leave the ground, as a share of the leg's reach. */
    private const val MAX_BACK = 0.8

    private class FootPlace(val x: Double, val y: Double, val pitch: Double)

    private fun footPathPose(speedKmh: Double, position: Double, body: Body, footSlide: Double): Pose {
        val tl = body.thigh
        val sl = body.shank
        val legLength = tl + sl
        val v = speedKmh / 3.6
        val run = Stride.runShare(v)
        val move = Stride.movingShare(v)
        val fast = smoothstep(2.4, 6.2, v)
        val foot = body.foot
        val reach = legLength * (1 - 0.003 * move)
        val perStance = v / HEIGHT_M / Stride.stridesPerSecond(speedKmh)
        val coveredUnslid = perStance * Stride.stanceShare(v)
        val landX = min(coveredUnslid * lerp(0.33, 0.24, run), reach * 0.6)
        var d = footPathStance(v, footSlide)
        val longest = max(coveredUnslid, landX + MAX_BACK * reach)
        if (perStance * d > longest) d = longest / perStance
        val covered = perStance * d
        val landPitch = move * lerp(-18.0, lerp(-10.0, 0.0, fast), run)
        val leavePitch = move * lerp(50.0, lerp(64.0, 72.0, fast), run)
        val heelOff = heelDownShare(v)
        val midPitch = move * lerp(8.0, 25.0, run)
        val peak = move * lerp(0.085 + 0.01 * v, 0.15 + 0.036 * (max(v, 1.9) - 2), run)
        val leaveX = landX - covered + foot - foot * cos(leavePitch * DEG)
        val leaveY = foot * sin(leavePitch * DEG)

        fun bounce(p: Double): Double {
            val walkBounce = 0.015 * wave(2 * (p - 0.29))
            val runBounce = -lerp(0.016, 0.024, fast) * wave(2 * (p - 0.4 * d))
            return move * lerp(walkBounce, runBounce, run)
        }

        var hipBase = legLength * (1 - 0.012 * move)
        hipBase = min(hipBase, sqrt(reach * reach - landX * landX) - bounce(0.0))
        val back = min(abs(leaveX), reach * 0.95)
        hipBase = min(hipBase, leaveY + sqrt(reach * reach - back * back) - bounce(d))

        fun footAt(p: Double): FootPlace {
            if (p < d) {
                val s = p / d
                val heelX = landX - covered * s
                val pitch = if (s < 0.14) {
                    landPitch * (1 - smoothstep(0.0, 0.14, s))
                } else {
                    val up = smoothstep(heelOff, 1.0, s)
                    leavePitch * up * up
                }
                if (pitch <= 0) return FootPlace(heelX, 0.0, pitch)
                return FootPlace(heelX + foot - foot * cos(pitch * DEG), foot * sin(pitch * DEG), pitch)
            }
            val u = (p - d) / (1 - d)
            val m = -0.5 * covered * (1 - d) / d
            val u2 = u * u
            val u3 = u2 * u
            val x = (2 * u3 - 3 * u2 + 1) * leaveX + (u3 - 2 * u2 + u) * m + (3 * u2 - 2 * u3) * landX + (u3 - u2) * m
            val rise = sin(PI * u.pow(0.8)).pow(1.3)
            val y = leaveY * (1 - u) * (1 - u) + max(0.0, peak - leaveY * 0.34) * rise
            val pitch = if (u < 0.5) lerp(leavePitch, midPitch, smoothstep(0.0, 0.5, u))
            else lerp(midPitch, landPitch, smoothstep(0.5, 1.0, u))
            return FootPlace(x, y, pitch)
        }

        val hipY = hipBase + bounce(position)
        var lowest = Double.POSITIVE_INFINITY
        val leg = { p: Double ->
            val f = footAt(p)
            lowest = min(lowest, min(f.y, f.y - foot * sin(f.pitch * DEG)))
            val dx = f.x
            val dy = f.y - hipY
            val r = clamp(sqrt(dx * dx + dy * dy), abs(tl - sl) + 0.02, reach)
            val toFoot = atan2(dx, -dy) / DEG
            val atHip = acos(clamp((tl * tl + r * r - sl * sl) / (2 * tl * r), -1.0, 1.0)) / DEG
            val atKnee = acos(clamp((tl * tl + sl * sl - r * r) / (2 * tl * sl), -1.0, 1.0)) / DEG
            val thigh = toFoot + atHip
            val knee = 180 - atKnee
            LegAngles(thigh, knee, -f.pitch - (thigh - knee))
        }
        val lean = leanFor(v)
        val pose = buildPose(position, lean, -0.5 * lean, 0.0, leg, armCurves(v))
        pose.lift = max(0.0, lowest)
        return pose
    }

    /** An algorithm's pose on level ground, before the tuning's bend and lean. */
    fun pose(algorithm: Algorithm, speedKmh: Double, position: Double, body: Body, footSlide: Double): Pose = when (algorithm) {
        Algorithm.EASED -> easedPose(speedKmh, position, footSlide)
        Algorithm.KEYS -> keyPose(speedKmh, position, footSlide)
        Algorithm.FOOT_PATH -> footPathPose(speedKmh, position, body, footSlide)
        Algorithm.CURVES, Algorithm.FLAT_CURVES -> curvePose(speedKmh, position, footSlide)
    }
}
