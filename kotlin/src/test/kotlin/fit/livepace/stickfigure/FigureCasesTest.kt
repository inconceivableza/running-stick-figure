package fit.livepace.stickfigure

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.double
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import java.io.File
import kotlin.math.abs
import kotlin.system.exitProcess

/**
 * Holds the Kotlin library to the shared case file written from the JavaScript library. A plain main, so it
 * runs with the Kotlin compiler alone (test.sh); each check prints its name and the cases that differ.
 */
private lateinit var cases: JsonObject
private var tolerance = 1e-6

private fun JsonElement.d() = jsonPrimitive.double

private fun tuningOf(t: JsonObject) = Tuning(
    bend = t["bend"]!!.d(), fullestBendKmh = t["fullestBendKmh"]!!.d(),
    maxLeanDeg = (t["maxLeanDeg"] as? JsonPrimitive)?.doubleOrNull, footSlide = t["footSlide"]!!.d(),
    standingArmBendDeg = t["standingArmBendDeg"]!!.d(), walkRunKmh = t["walkRunKmh"]!!.d(),
    walkClimbDeg = t["walkClimbDeg"]!!.d(),
)

private fun modelOf(c: JsonObject) = FigureModel(
    Algorithm.byId(c["algorithm"]!!.jsonPrimitive.content)!!,
    proportionPreset(c["proportions"]!!.jsonPrimitive.content)!!.proportions,
    tuningOf(c["tuning"]!!.jsonObject),
)

private fun poseOf(o: JsonObject): Pose {
    fun pair(k: String) = o[k]!!.jsonArray.let { doubleArrayOf(it[0].d(), it[1].d()) }
    return Pose(o["lean"]!!.d(), o["neck"]!!.d(), o["lift"]!!.d(), pair("shoulder"), pair("elbow"), pair("hip"), pair("knee"), pair("ankle"))
}

// Our values as plain maps and lists, to compare with the case file's JSON.
private fun pt(p: Point) = mapOf("x" to p.x, "y" to p.y)

private fun poseValue(p: Pose) = mapOf(
    "lean" to p.lean, "neck" to p.neck, "lift" to p.lift, "shoulder" to p.shoulder.toList(), "elbow" to p.elbow.toList(),
    "hip" to p.hip.toList(), "knee" to p.knee.toList(), "ankle" to p.ankle.toList(),
)

private fun pointsValue(p: FigurePoints) = mapOf(
    "hip" to pt(p.hip), "shoulder" to pt(p.shoulder), "neckTop" to pt(p.neckTop), "headCenter" to pt(p.headCenter),
    "headRadius" to p.headRadius, "headDirection" to pt(p.headDirection),
    "legs" to p.legs.map { mapOf("knee" to pt(it.knee), "ankle" to pt(it.ankle), "toe" to pt(it.toe)) },
    "arms" to p.arms.map { mapOf("elbow" to pt(it.elbow), "hand" to pt(it.hand)) },
)

private fun drawingValue(d: FigureDrawing) = mapOf(
    "viewBox" to mapOf("x" to d.viewBox.x, "y" to d.viewBox.y, "width" to d.viewBox.width, "height" to d.viewBox.height),
    "farOpacity" to d.farOpacity,
    "items" to d.items.map { item ->
        when (item) {
            is DrawItem.Stroke -> mapOf("kind" to "stroke", "layer" to item.layer.name.lowercase(), "ink" to item.ink.name.lowercase(),
                "width" to item.width, "points" to item.points.map(::pt))
            is DrawItem.Circle -> mapOf("kind" to "circle", "layer" to item.layer.name.lowercase(), "ink" to item.ink.name.lowercase(),
                "center" to pt(item.center), "radius" to item.radius, "strokeWidth" to item.strokeWidth)
        }
    },
)

private fun differences(expected: JsonElement, actual: Any?, where: String = ""): List<String> = when (expected) {
    is JsonObject -> {
        val a = actual as? Map<*, *>
        if (a == null) listOf("$where not an object") else expected.flatMap { (k, v) -> differences(v, a[k], "$where.$k") }
    }
    is JsonArray -> {
        val a = actual as? List<*>
        if (a == null || a.size != expected.size) listOf("$where length")
        else expected.indices.flatMap { differences(expected[it], a[it], "$where[$it]") }
    }
    is JsonNull -> if (actual == null) emptyList() else listOf("$where: null vs $actual")
    is JsonPrimitive -> {
        val number = expected.doubleOrNull
        when {
            expected.isString -> if (expected.content == actual) emptyList() else listOf("$where: ${expected.content} vs $actual")
            expected.booleanOrNull != null -> if (expected.booleanOrNull == actual) emptyList() else listOf("$where: $expected vs $actual")
            number != null && actual is Number ->
                if (abs(number - actual.toDouble()) <= tolerance) emptyList() else listOf("$where: $number vs $actual")
            else -> listOf("$where: $expected vs $actual")
        }
    }
}

private var failed = 0

private fun check(name: String, found: List<String>) {
    if (found.isEmpty()) {
        println("ok   $name")
    } else {
        failed++
        println("FAIL $name: ${found.size} differences, first ${found.take(5)}")
    }
}

fun main(args: Array<String>) {
    val file = File(args.firstOrNull() ?: "plans/stick-figure/cases/figure-cases.json")
    cases = Json.parseToJsonElement(file.readText()).jsonObject
    tolerance = cases["tolerance"]!!.d()

    check("bodies", cases["bodies"]!!.jsonArray.flatMap { e ->
        val c = e.jsonObject
        val b = Body.fromProportions(proportionPreset(c["preset"]!!.jsonPrimitive.content)!!.proportions)
        differences(c["body"]!!, mapOf("thigh" to b.thigh, "shank" to b.shank, "foot" to b.foot, "trunk" to b.trunk,
            "neck" to b.neck, "headRadius" to b.headRadius, "upperArm" to b.upperArm, "forearm" to b.forearm), c["preset"].toString())
    })

    check("stride", cases["stride"]!!.jsonArray.flatMap { e ->
        val c = e.jsonObject
        val v = c["speedKmh"]!!.d()
        differences(c, mapOf("speedKmh" to v, "stepsPerMinute" to Stride.stepsPerMinute(v), "stridesPerSecond" to Stride.stridesPerSecond(v),
            "strideLength" to Stride.strideLength(v), "stanceShare" to Stride.stanceShare(v / 3.6),
            "effectiveSpeedAt12" to Stride.effectiveSpeed(v, 12.0), "gaitName" to Stride.gaitName(v),
            "stepsPerMinuteWalkRun9" to Stride.stepsPerMinute(v, 9.0), "effectiveSpeedAt12WalkRun9" to Stride.effectiveSpeed(v, 12.0, 9.0),
            "effectiveSpeedWalkRun6" to Stride.effectiveSpeed(v, 24.0, 6.0)), "$v km/h")
    })

    check("gaits", cases["gaits"]!!.jsonArray.flatMap { e ->
        val c = e.jsonObject
        val model = FigureModel(Algorithm.CURVES, proportionPreset(c["proportions"]!!.jsonPrimitive.content)!!.proportions,
            tuningOf(c["tuning"]!!.jsonObject))
        val g = c["gradient"]!!.d()
        val v = c["speedKmh"]!!.d()
        differences(JsonObject(c.filterKeys { it in setOf("climbs", "stridesPerSecond", "strideLength") }),
            mapOf("climbs" to model.climbs(g), "stridesPerSecond" to model.stridesPerSecond(v, g), "strideLength" to model.strideLength(v, g)),
            "${c["proportions"]} g $g at $v km/h")
    })

    val clockCases = cases["clock"]!!.jsonObject
    val clock = StrideClock(clockCases["start"]!!.d())
    check("clock", clockCases["steps"]!!.jsonArray.flatMap { e ->
        val s = e.jsonObject
        differences(s["position"]!!, clock.advance(s["seconds"]!!.d(), s["speedKmh"]!!.d(), s["rate"]!!.d(), s["walkRunKmh"]!!.d()), "clock")
    })

    val poses = cases["poses"]!!.jsonArray
    check("poses and points (${poses.size})", poses.flatMapIndexed { n, e ->
        val c = e.jsonObject
        val model = modelOf(c)
        val gradient = c["gradient"]!!.d()
        val pose = model.pose(c["speedKmh"]!!.d(), c["stridePosition"]!!.d(), gradient)
        val found = differences(c["pose"]!!, poseValue(pose), "pose") + differences(c["points"]!!, pointsValue(model.points(pose, gradient)), "points")
        if (found.isEmpty()) emptyList()
        else listOf("case $n ${c["algorithm"]} ${c["proportions"]} ${c["speedKmh"]} km/h at ${c["stridePosition"]} g $gradient: ${found.take(2)}")
    })

    check("drawings", cases["drawings"]!!.jsonArray.flatMap { e ->
        val c = e.jsonObject
        val pc = poses[c["poseCase"]!!.jsonPrimitive.int].jsonObject
        val points = modelOf(pc).points(poseOf(pc["pose"]!!.jsonObject), pc["gradient"]!!.d())
        val drawing = FigureDrawing.of(points, styleById(c["style"]!!.jsonPrimitive.content), c["pxPerHeight"]!!.d())
        differences(c["drawing"]!!, drawingValue(drawing), c["style"].toString())
    })

    val animation = FigureAnimation(FigureModel(Algorithm.FLAT_CURVES), 12.0, restingPosition = 0.44)
    animation.frame(0.5)
    val heldWhilePaused = animation.stridePosition
    animation.play()
    animation.frame(0.1)
    val moved = animation.stridePosition
    animation.stop()
    check("animation", listOfNotNull(
        if (abs(heldWhilePaused - 0.44) > 1e-12) "moved while paused" else null,
        if (abs(moved - wrapForTest(0.44 + 0.1 * Stride.stridesPerSecond(12.0))) > 1e-12) "moved $moved" else null,
        if (abs(animation.stridePosition - 0.44) > 1e-12) "stop did not rest" else null,
        if (animation.loopFrames(6).size != 6) "loop frames" else null,
    ))

    if (failed > 0) exitProcess(1)
}

private fun wrapForTest(x: Double) = x - kotlin.math.floor(x)
