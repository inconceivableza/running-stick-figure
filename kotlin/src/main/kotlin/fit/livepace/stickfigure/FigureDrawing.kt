package fit.livepace.stickfigure

import kotlin.math.max

/**
 * A drawing style. strokeWidth and outline are in standing heights; farOpacity is how strongly the far arm
 * and leg are drawn; outline is the width drawn each side of the near arm and leg (0: none).
 */
data class Style(
    val id: String,
    val name: String,
    val note: String,
    val strokeWidth: Double,
    val openHead: Boolean,
    val farOpacity: Double,
    val outline: Double,
    val nearAccent: Boolean,
)

val STYLES: List<Style> = listOf(
    Style("line", "Line", "One round stroke, solid head.", 0.07, false, 1.0, 0.0, false),
    Style("depth", "Line with depth", "The far arm and leg are drawn fainter, so the two sides read apart.", 0.07, false, 0.45, 0.0, false),
    Style("fine", "Fine line", "A thinner stroke and an open head.", 0.045, true, 1.0, 0.0, false),
    Style("pictogram", "Pictogram", "The Line style, with the near arm and leg outlined in black.", 0.07, false, 1.0, 0.035, false),
    Style("finedepth", "Fine line depth", "The Fine line style, with the far arm and leg drawn fainter.", 0.045, true, 0.45, 0.0, false),
    Style("twotone", "Two colours", "The near arm and leg take the second colour, the far ones are fainter.", 0.07, false, 0.5, 0.0, true),
)

fun styleById(id: String): Style = STYLES.firstOrNull { it.id == id } ?: STYLES[0]

/** In view units: standing heights, x forward, y DOWN, the ground under the hip at y = 0. */
data class ViewBox(val x: Double, val y: Double, val width: Double, val height: Double)

val VIEW_BOX = ViewBox(-0.62, -1.1, 1.18, 1.16)
const val MIN_STROKE_PX = 1.3
const val MIN_HEAD_PX = 1.5

/** Which colour an item takes: the figure's, its second colour, or the outline's (black). */
enum class Ink { MAIN, ACCENT, OUTLINE }

/** The far layer is drawn first, as one layer at the drawing's farOpacity; then the body, then the near side. */
enum class Layer { FAR, BODY, NEAR }

sealed class DrawItem {
    abstract val layer: Layer
    abstract val ink: Ink

    /** A polyline with round caps and joins, in view units (y down). */
    data class Stroke(override val layer: Layer, override val ink: Ink, val width: Double, val points: List<Point>) : DrawItem()

    /** A circle in view units (y down): filled when strokeWidth is null, else a ring of that width. */
    data class Circle(override val layer: Layer, override val ink: Ink, val center: Point, val radius: Double,
                      val strokeWidth: Double?) : DrawItem()
}

/** What a display draws, in drawing order. Scale the view box to the display's pixels and flip nothing:
 * the points are already y down. */
data class FigureDrawing(val viewBox: ViewBox, val farOpacity: Double, val items: List<DrawItem>) {
    companion object {
        /** What to draw for the points, in a style, at pxPerHeight pixels a standing height. */
        fun of(points: FigurePoints, style: Style, pxPerHeight: Double): FigureDrawing {
            val px = max(if (pxPerHeight == 0.0) 100.0 else pxPerHeight, 1.0)
            val width = max(style.strokeWidth, MIN_STROKE_PX / px)
            val items = ArrayList<DrawItem>()
            fun view(p: Point) = Point(p.x, -p.y)
            fun stroke(layer: Layer, ink: Ink, w: Double, pts: List<Point>) { items.add(DrawItem.Stroke(layer, ink, w, pts.map(::view))) }
            fun legPoints(i: Int) = points.legs[i].let { listOf(points.hip, it.knee, it.ankle, it.toe) }
            fun armPoints(i: Int) = points.arms[i].let { listOf(points.shoulder, it.elbow, it.hand) }

            stroke(Layer.FAR, Ink.MAIN, width, armPoints(FAR))
            stroke(Layer.FAR, Ink.MAIN, width, legPoints(FAR))
            stroke(Layer.BODY, Ink.MAIN, width, listOf(points.hip, points.shoulder))
            stroke(Layer.BODY, Ink.MAIN, width, listOf(points.shoulder, points.neckTop))
            val r = max(points.headRadius, MIN_HEAD_PX / px)
            val d = points.headDirection
            val center = view(Point(points.neckTop.x + d.x * r, points.neckTop.y + d.y * r))
            items.add(
                if (style.openHead) DrawItem.Circle(Layer.BODY, Ink.MAIN, center, r - width / 2, width)
                else DrawItem.Circle(Layer.BODY, Ink.MAIN, center, r, null)
            )
            val near = if (style.nearAccent) Ink.ACCENT else Ink.MAIN
            if (style.outline > 0) stroke(Layer.NEAR, Ink.OUTLINE, width + 2 * style.outline, legPoints(NEAR))
            stroke(Layer.NEAR, near, width, legPoints(NEAR))
            if (style.outline > 0) stroke(Layer.NEAR, Ink.OUTLINE, width + 2 * style.outline, armPoints(NEAR))
            stroke(Layer.NEAR, near, width, armPoints(NEAR))
            return FigureDrawing(VIEW_BOX, style.farOpacity, items)
        }
    }
}
