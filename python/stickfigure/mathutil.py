"""Small numeric helpers shared by the model. Angles are in degrees unless a name says otherwise."""

import math

DEG = math.pi / 180


def clamp(x, low, high):
    return low if x < low else high if x > high else x


def lerp(a, b, t):
    return a + (b - a) * t


def smoothstep(edge0, edge1, x):
    t = clamp((x - edge0) / (edge1 - edge0), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def wrap(x):
    """x wrapped into [0, 1)."""
    return x - math.floor(x)


def wave(x):
    """One cosine cycle per unit of x."""
    return math.cos(2 * math.pi * x)


def through_turns(turns, position):
    """A periodic curve through turning points (position, value), eased between them by half cosines."""
    points = sorted(((wrap(t[0]), t[1]) for t in turns), key=lambda q: q[0])
    n = len(points)
    p = wrap(position)
    if p < points[0][0]:
        p += 1
    for i in range(n):
        a = points[i]
        b = points[(i + 1) % n]
        end = b[0] + (1 if i == n - 1 else 0)
        if p <= end:
            s = (p - a[0]) / (end - a[0]) if end > a[0] else 0.0
            return a[1] + (b[1] - a[1]) * (1 - math.cos(math.pi * s)) / 2
    return points[0][1]


def through_keys(keys, position):
    """A periodic smooth curve through evenly spaced keys (Catmull-Rom)."""
    n = len(keys)
    x = wrap(position) * n
    i = int(math.floor(x)) % n
    t = x - math.floor(x)
    p0, p1, p2, p3 = keys[(i + n - 1) % n], keys[i], keys[(i + 1) % n], keys[(i + 2) % n]
    return 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t
                  + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t)
