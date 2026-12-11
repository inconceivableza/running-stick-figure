/// A drawing style. strokeWidth and outline are in standing heights; farOpacity is how strongly the far arm
/// and leg are drawn; outline is the width drawn each side of the near arm and leg (0: none).
public struct Style: Equatable {
    public let id: String
    public let name: String
    public let note: String
    public let strokeWidth: Double
    public let openHead: Bool
    public let farOpacity: Double
    public let outline: Double
    public let nearAccent: Bool
}

public let styles: [Style] = [
    Style(id: "line", name: "Line", note: "One round stroke, solid head.",
          strokeWidth: 0.07, openHead: false, farOpacity: 1, outline: 0, nearAccent: false),
    Style(id: "depth", name: "Line with depth", note: "The far arm and leg are drawn fainter, so the two sides read apart.",
          strokeWidth: 0.07, openHead: false, farOpacity: 0.45, outline: 0, nearAccent: false),
    Style(id: "fine", name: "Fine line", note: "A thinner stroke and an open head.",
          strokeWidth: 0.045, openHead: true, farOpacity: 1, outline: 0, nearAccent: false),
    Style(id: "pictogram", name: "Pictogram", note: "The Line style, with the near arm and leg outlined in black.",
          strokeWidth: 0.07, openHead: false, farOpacity: 1, outline: 0.035, nearAccent: false),
    Style(id: "finedepth", name: "Fine line depth", note: "The Fine line style, with the far arm and leg drawn fainter.",
          strokeWidth: 0.045, openHead: true, farOpacity: 0.45, outline: 0, nearAccent: false),
    Style(id: "twotone", name: "Two colours", note: "The near arm and leg take the second colour, the far ones are fainter.",
          strokeWidth: 0.07, openHead: false, farOpacity: 0.5, outline: 0, nearAccent: true)
]

public func styleById(_ id: String) -> Style {
    styles.first { $0.id == id } ?? styles[0]
}

/// In view units: standing heights, x forward, y DOWN, the ground under the hip at y = 0.
public struct ViewBox: Equatable {
    public let x: Double
    public let y: Double
    public let width: Double
    public let height: Double
}

public let viewBox = ViewBox(x: -0.62, y: -1.1, width: 1.18, height: 1.16)
public let minStrokePx = 1.3
public let minHeadPx = 1.5

/// Which colour an item takes: the figure's, its second colour, or the outline's (black).
public enum Ink: String { case main, accent, outline }

/// The far layer is drawn first, as one layer at the drawing's farOpacity; then the body, then the near side.
public enum Layer: String { case far, body, near }

public enum DrawItem: Equatable {
    /// A polyline with round caps and joins, in view units (y down).
    case stroke(layer: Layer, ink: Ink, width: Double, points: [Point])
    /// A circle in view units (y down): filled when strokeWidth is nil, else a ring of that width.
    case circle(layer: Layer, ink: Ink, center: Point, radius: Double, strokeWidth: Double?)
}

/// What a display draws, in drawing order. Scale the view box to the display's points: the items are
/// already y down, as SwiftUI's Canvas and Core Graphics on iOS draw.
public struct FigureDrawing: Equatable {
    public let viewBox: ViewBox
    public let farOpacity: Double
    public let items: [DrawItem]

    /// What to draw for the points, in a style, at pxPerHeight pixels (or points) a standing height.
    public init(points: FigurePoints, style: Style, pxPerHeight: Double) {
        let px = max(pxPerHeight == 0 ? 100 : pxPerHeight, 1)
        let width = max(style.strokeWidth, minStrokePx / px)
        var items: [DrawItem] = []
        func view(_ p: Point) -> Point { Point(x: p.x, y: -p.y) }
        func stroke(_ layer: Layer, _ ink: Ink, _ w: Double, _ pts: [Point]) {
            items.append(.stroke(layer: layer, ink: ink, width: w, points: pts.map(view)))
        }
        func legPoints(_ i: Int) -> [Point] { [points.hip, points.legs[i].knee, points.legs[i].ankle, points.legs[i].toe] }
        func armPoints(_ i: Int) -> [Point] { [points.shoulder, points.arms[i].elbow, points.arms[i].hand] }

        stroke(.far, .main, width, armPoints(far))
        stroke(.far, .main, width, legPoints(far))
        stroke(.body, .main, width, [points.hip, points.shoulder])
        stroke(.body, .main, width, [points.shoulder, points.neckTop])
        let r = max(points.headRadius, minHeadPx / px)
        let d = points.headDirection
        let center = view(Point(x: points.neckTop.x + d.x * r, y: points.neckTop.y + d.y * r))
        items.append(style.openHead
            ? .circle(layer: .body, ink: .main, center: center, radius: r - width / 2, strokeWidth: width)
            : .circle(layer: .body, ink: .main, center: center, radius: r, strokeWidth: nil))
        let nearInk: Ink = style.nearAccent ? .accent : .main
        if style.outline > 0 { stroke(.near, .outline, width + 2 * style.outline, legPoints(near)) }
        stroke(.near, nearInk, width, legPoints(near))
        if style.outline > 0 { stroke(.near, .outline, width + 2 * style.outline, armPoints(near)) }
        stroke(.near, nearInk, width, armPoints(near))
        self.viewBox = StickFigure.viewBox
        self.farOpacity = style.farOpacity
        self.items = items
    }
}
