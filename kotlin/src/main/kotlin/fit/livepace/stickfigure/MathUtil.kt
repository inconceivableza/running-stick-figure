package fit.livepace.stickfigure

import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.floor

internal const val DEG = PI / 180

internal fun clamp(x: Double, low: Double, high: Double): Double = if (x < low) low else if (x > high) high else x

internal fun lerp(a: Double, b: Double, t: Double): Double = a + (b - a) * t

internal fun smoothstep(edge0: Double, edge1: Double, x: Double): Double {
    val t = clamp((x - edge0) / (edge1 - edge0), 0.0, 1.0)
    return t * t * (3 - 2 * t)
}

/** x wrapped into [0, 1). */
internal fun wrap(x: Double): Double = x - floor(x)

/** One cosine cycle per unit of x. */
internal fun wave(x: Double): Double = cos(2 * PI * x)

/** A periodic curve through turning points (position to value), eased between them by half cosines. */
internal fun throughTurns(turns: List<Pair<Double, Double>>, position: Double): Double {
    val points = turns.map { Pair(wrap(it.first), it.second) }.sortedBy { it.first }
    val n = points.size
    var p = wrap(position)
    if (p < points[0].first) p += 1
    for (i in 0 until n) {
        val a = points[i]
        val b = points[(i + 1) % n]
        val end = b.first + if (i == n - 1) 1 else 0
        if (p <= end) {
            val s = if (end > a.first) (p - a.first) / (end - a.first) else 0.0
            return a.second + (b.second - a.second) * (1 - cos(PI * s)) / 2
        }
    }
    return points[0].second
}

/** A periodic smooth curve through evenly spaced keys (Catmull-Rom). */
internal fun throughKeys(keys: DoubleArray, position: Double): Double {
    val n = keys.size
    val x = wrap(position) * n
    val i = floor(x).toInt() % n
    val t = x - floor(x)
    val p0 = keys[(i + n - 1) % n]
    val p1 = keys[i]
    val p2 = keys[(i + 1) % n]
    val p3 = keys[(i + 2) % n]
    return 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t +
        (3 * p1 - p0 - 3 * p2 + p3) * t * t * t)
}
