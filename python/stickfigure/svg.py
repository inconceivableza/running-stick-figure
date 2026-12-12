"""SVG of a figure drawing: markup for a page, a still file, and a looped stride as an animated file."""

import math
from dataclasses import dataclass
from typing import Optional

from .drawing import VIEW_BOX, draw_figure


@dataclass(frozen=True)
class SvgColours:
    main: str = 'currentColor'
    accent: str = 'var(--fig-accent, currentColor)'
    outline: str = '#000'
    background: Optional[str] = None


PAGE_COLOURS = SvgColours()


def view_box_attribute():
    return ' '.join(_js_number(n) for n in (VIEW_BOX.x, VIEW_BOX.y, VIEW_BOX.width, VIEW_BOX.height))


def _js_number(n):
    """A number as JavaScript's String() writes it, for the plain values used here."""
    if n == int(n):
        return str(int(n))
    return repr(float(n))


def _js_round(x):
    """JavaScript's Math.round: halves round up."""
    return math.floor(x + 0.5)


def _num_js(n):
    return _js_number(_js_round(n * 1000) / 1000)


def _path_data(points):
    return 'M' + 'L'.join(_num_js(p.x) + ' ' + _num_js(p.y) for p in points)


def figure_svg_markup(drawing, colours=PAGE_COLOURS):
    """The markup of a drawing, for an <svg> whose viewBox is view_box_attribute()."""
    c = colours

    def ink(i):
        return c.main if i == 'main' else c.accent if i == 'accent' else c.outline

    far, rest = '', ''
    for item in drawing.items:
        if item.kind == 'stroke':
            s = ('<path d="' + _path_data(item.points) + '" stroke="' + ink(item.ink) + '" stroke-width="'
                 + _num_js(item.width) + '"/>')
        elif item.stroke_width is None:
            s = ('<circle cx="' + _num_js(item.center.x) + '" cy="' + _num_js(item.center.y) + '" r="'
                 + _num_js(item.radius) + '" fill="' + ink(item.ink) + '" stroke="none"/>')
        else:
            s = ('<circle cx="' + _num_js(item.center.x) + '" cy="' + _num_js(item.center.y) + '" r="'
                 + _num_js(item.radius) + '" stroke="' + ink(item.ink) + '" stroke-width="'
                 + _num_js(item.stroke_width) + '"/>')
        if item.layer == 'far':
            far += s
        else:
            rest += s
    if far and drawing.far_opacity < 1:
        far = '<g opacity="' + _js_number(drawing.far_opacity) + '">' + far + '</g>'
    return '<g fill="none" stroke-linecap="round" stroke-linejoin="round">' + far + rest + '</g>'


def _px_per_height(height_px):
    return height_px / VIEW_BOX.height


def _ground_markup(gradient, px, main):
    x0, x1 = VIEW_BOX.x, VIEW_BOX.x + VIEW_BOX.width
    y0, y1 = -gradient * x0, -gradient * x1
    if abs(gradient) > 1:                   # steeper than 45 degrees: across the box from top to bottom
        y0, y1 = VIEW_BOX.y, VIEW_BOX.y + VIEW_BOX.height
        x0, x1 = -y0 / gradient, -y1 / gradient
    return ('<path d="M' + _num_js(x0) + ' ' + _num_js(y0) + 'L' + _num_js(x1) + ' '
            + _num_js(y1) + '" fill="none" stroke="' + main + '" stroke-opacity="0.5" stroke-width="'
            + _num_js(max(0.008, 1 / px)) + '"/>')


def _svg_file(height_px, colours, ground_gradient, inner):
    width = _js_round(height_px * VIEW_BOX.width / VIEW_BOX.height)
    back = ''
    if colours.background:
        back = ('<rect x="' + _num_js(VIEW_BOX.x) + '" y="' + _num_js(VIEW_BOX.y) + '" width="' + _num_js(VIEW_BOX.width)
                + '" height="' + _num_js(VIEW_BOX.height) + '" fill="' + colours.background + '"/>')
    ground = '' if ground_gradient is None else _ground_markup(ground_gradient, _px_per_height(height_px), colours.main)
    return ('<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="' + str(width)
            + '" height="' + str(height_px) + '" viewBox="' + view_box_attribute() + '">' + back + ground + inner + '</svg>\n')


def figure_svg(points, style, height_px, colours=SvgColours(main='#000', accent='#DE9121'), ground_gradient=None):
    """A still SVG file of the points. A file has no page CSS, so give real colours."""
    drawing = draw_figure(points, style, _px_per_height(height_px))
    return _svg_file(height_px, colours, ground_gradient, figure_svg_markup(drawing, colours))


def animated_figure_svg(frames, style, duration_seconds, height_px, colours=SvgColours(main='#000', accent='#DE9121'),
                        ground_gradient=None):
    """An SVG file of a looped stride: frames shown one at a time over duration_seconds by SMIL. Where SMIL
    does not run, the first frame is shown."""
    px, n = _px_per_height(height_px), len(frames)
    key_times = ';'.join(_num_js(i / n) for i in range(n))
    inner = ''
    for i, points in enumerate(frames):
        values = ';'.join('inline' if j == i else 'none' for j in range(n))
        inner += ('<g' + ('' if i == 0 else ' display="none"') + '>'
                  + '<animate attributeName="display" values="' + values + '" keyTimes="' + key_times + '" dur="'
                  + _num_js(duration_seconds) + 's" calcMode="discrete" repeatCount="indefinite"/>'
                  + figure_svg_markup(draw_figure(points, style, px), colours) + '</g>')
    return _svg_file(height_px, colours, ground_gradient, inner)

