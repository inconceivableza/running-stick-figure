"""From the figure's points to what a display draws: strokes and circles in view units, in a style."""

from dataclasses import dataclass
from typing import List, Optional, Tuple

from .skeleton import Point


@dataclass(frozen=True)
class Style:
    id: str
    name: str
    note: str
    stroke_width: float
    open_head: bool
    far_opacity: float
    outline: float
    near_accent: bool


STYLES = (
    Style('line', 'Line', 'One round stroke, solid head.', 0.07, False, 1, 0, False),
    Style('depth', 'Line with depth', 'The far arm and leg are drawn fainter, so the two sides read apart.', 0.07, False, 0.45, 0, False),
    Style('fine', 'Fine line', 'A thinner stroke and an open head.', 0.045, True, 1, 0, False),
    Style('pictogram', 'Pictogram', 'The Line style, with the near arm and leg outlined in black.', 0.07, False, 1, 0.035, False),
    Style('finedepth', 'Fine line depth', 'The Fine line style, with the far arm and leg drawn fainter.', 0.045, True, 0.45, 0, False),
    Style('twotone', 'Two colours', 'The near arm and leg take the second colour, the far ones are fainter.', 0.07, False, 0.5, 0, True),
)


def style_by_id(style_id):
    for s in STYLES:
        if s.id == style_id:
            return s
    return STYLES[0]


@dataclass(frozen=True)
class ViewBox:
    """In view units: standing heights, x forward, y DOWN, the ground under the hip at y = 0."""
    x: float
    y: float
    width: float
    height: float


VIEW_BOX = ViewBox(-0.62, -1.1, 1.18, 1.16)
MIN_STROKE_PX = 1.3
MIN_HEAD_PX = 1.5


@dataclass(frozen=True)
class StrokeItem:
    """A polyline with round caps and joins, in view units (y down). ink: main, accent or outline; layer:
    far, body or near."""
    layer: str
    ink: str
    width: float
    points: Tuple[Point, ...]
    kind: str = 'stroke'


@dataclass(frozen=True)
class CircleItem:
    """A circle in view units (y down): filled when stroke_width is None, else a ring of that width."""
    layer: str
    ink: str
    center: Point
    radius: float
    stroke_width: Optional[float]
    kind: str = 'circle'


@dataclass(frozen=True)
class FigureDrawing:
    view_box: ViewBox
    far_opacity: float
    items: List[object]


def _view(p):
    return Point(p.x, -p.y)


def draw_figure(points, style, px_per_height):
    """What to draw for the points, in a style, at px_per_height pixels a standing height."""
    px = max(px_per_height or 100, 1)
    width = max(style.stroke_width, MIN_STROKE_PX / px)
    items = []

    def stroke(layer, ink, w, pts):
        items.append(StrokeItem(layer, ink, w, tuple(_view(p) for p in pts)))

    def leg_points(i):
        leg = points.legs[i]
        return [points.hip, leg.knee, leg.ankle, leg.toe]

    def arm_points(i):
        arm = points.arms[i]
        return [points.shoulder, arm.elbow, arm.hand]

    stroke('far', 'main', width, arm_points(1))
    stroke('far', 'main', width, leg_points(1))
    stroke('body', 'main', width, [points.hip, points.shoulder])
    stroke('body', 'main', width, [points.shoulder, points.neck_top])
    r = max(points.head_radius, MIN_HEAD_PX / px)
    d = points.head_direction
    center = Point(points.neck_top.x + d.x * r, points.neck_top.y + d.y * r)
    if style.open_head:
        items.append(CircleItem('body', 'main', _view(center), r - width / 2, width))
    else:
        items.append(CircleItem('body', 'main', _view(center), r, None))
    near = 'accent' if style.near_accent else 'main'
    if style.outline > 0:
        stroke('near', 'outline', width + 2 * style.outline, leg_points(0))
    stroke('near', near, width, leg_points(0))
    if style.outline > 0:
        stroke('near', 'outline', width + 2 * style.outline, arm_points(0))
    stroke('near', near, width, arm_points(0))
    return FigureDrawing(VIEW_BOX, style.far_opacity, items)
