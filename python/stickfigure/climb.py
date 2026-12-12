"""The climbing gait: on a slope too steep to walk, the figure climbs on its hands and feet."""

import math
from dataclasses import dataclass

from .mathutil import DEG, clamp, smoothstep, wrap
from .pose import Pose


@dataclass(frozen=True)
class ClimbShape:
    """The hip is held hip_off of the leg's length off the slope and the shoulders shoulder_off of the arm's
    length; at the middle of its hold a leg reaches leg_reach of its length and an arm arm_reach of its. Each
    hold moves travel (standing heights) either side of its middle while the limb is on it, and a limb is
    lifted lift (standing heights) off the slope on its way to the next. A limb is on the slope for stance of
    the stride, so three are on it at any time."""
    hip_off: float = 0.55
    shoulder_off: float = 0.65
    leg_reach: float = 0.88
    arm_reach: float = 0.85
    travel: float = 0.05
    lift: float = 0.07
    stance: float = 0.75


CLIMB = ClimbShape()

_FOOT_LANDS = (0.0, 0.5)
"""Where in the stride each foot lands on its next hold: (near, far)."""
_HAND_LANDS = (0.75, 0.25)
"""Where in the stride each hand lands: each foot is followed by the other hand."""


def climb_strides_per_second(speed_kmh):
    """Strides (four moves, one of each limb) a second when climbing: a walk's, halved, at most one."""
    return min(1.0, (60 + 40 * max(0.0, speed_kmh) / 3.6) / 240)


def _hold_at(p, move):
    """A limb's hold at its own share of the stride (0: it lands): along the slope from the middle, and off it."""
    st = CLIMB.stance
    if p < st:
        return CLIMB.travel * (1 - 2 * p / st) * move, 0.0
    u = (p - st) / (1 - st)
    e = smoothstep(0, 1, u)
    return CLIMB.travel * (2 * e - 1) * move, CLIMB.lift * 4 * u * (1 - u) * move


def _reach_for(dx, dy, a, b, joint_forward):
    """A two-part limb from its root to a point: the first part's angle from straight down (forward positive)
    and the bend between the parts, with the joint forward of the line (a knee) or behind it (an elbow)."""
    r = clamp(math.sqrt(dx * dx + dy * dy), abs(a - b) + 1e-9, a + b)
    toward = math.atan2(dx, -dy) / DEG
    at_root = math.acos(clamp((a * a + r * r - b * b) / (2 * a * r), -1.0, 1.0)) / DEG
    at_joint = math.acos(clamp((a * a + b * b - r * r) / (2 * a * b), -1.0, 1.0)) / DEG
    return (toward + at_root if joint_forward else toward - at_root), 180 - at_joint


def _mirrored(p):
    """The pose seen from the other side: facing back, every angle turned the other way."""
    return Pose(-p.lean, -p.neck, p.lift, [-p.shoulder[0], -p.shoulder[1]], [-p.elbow[0], -p.elbow[1]],
                [-p.hip[0], -p.hip[1]], [-p.knee[0], -p.knee[1]], [-180 - p.ankle[0], -180 - p.ankle[1]])


def climb_pose(body, slope_deg, position, move):
    """The climbing pose on a slope (degrees, uphill positive) at a stride position, with move the share of a
    moving stride (0 holds still). Going up, the trunk leans along the slope so the hands reach it ahead of the
    head, the feet below the hip, toes into the slope. Going down, the figure faces the slope: the climb up seen
    from the other side, its stride run backwards."""
    if slope_deg < 0:
        return _mirrored(climb_pose(body, -slope_deg, wrap(1 - position), move))
    c, s = math.cos(slope_deg * DEG), math.sin(slope_deg * DEG)
    leg, arm = body.thigh + body.shank, body.upper_arm + body.forearm
    hip_off, shoulder_off = CLIMB.hip_off * leg, CLIMB.shoulder_off * arm
    lean = math.acos(clamp((shoulder_off - hip_off) / body.trunk, -1.0, 1.0)) / DEG - slope_deg
    shoulder_x, shoulder_y = body.trunk * math.sin(lean * DEG), body.trunk * math.cos(lean * DEG)
    foot_off = body.foot * s                                       # toes square to the fall line, into the slope
    feet_at = -math.sqrt(max(0.0, (CLIMB.leg_reach * leg) ** 2 - (hip_off - foot_off) ** 2))
    hands_at = shoulder_x * c + shoulder_y * s + math.sqrt(max(0.0, (CLIMB.arm_reach * arm) ** 2 - shoulder_off ** 2))

    def on_slope(along, off):
        """A point along the slope from the hip's foot on it, and off it; the hip is at (0, 0)."""
        return along * c - (off - hip_off) * s, along * s + (off - hip_off) * c

    pose = Pose(lean=lean, neck=-0.5 * lean)
    for i in range(2):
        along, off = _hold_at(wrap(position - _FOOT_LANDS[i]), move)
        ax, ay = on_slope(feet_at + along, foot_off + off)
        first, bend = _reach_for(ax, ay, body.thigh, body.shank, True)
        pose.hip[i] = first + lean
        pose.knee[i] = bend
        pose.ankle[i] = bend - first
        along, off = _hold_at(wrap(position - _HAND_LANDS[i]), move)
        hx, hy = on_slope(hands_at + along, off)
        first, bend = _reach_for(hx - shoulder_x, hy - shoulder_y, body.upper_arm, body.forearm, False)
        pose.shoulder[i] = first + lean
        pose.elbow[i] = bend
    return pose
