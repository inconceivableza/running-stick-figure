"""Level 2: the algorithms that give a pose for a speed and a stride position, on level ground."""

import math
from dataclasses import dataclass

from .mathutil import DEG, clamp, lerp, smoothstep, through_keys, through_turns, wave, wrap
from .pose import Pose
from .stride import HEIGHT_M, TOP_KMH, moving_share, run_share, run_stance, stance_share, strides_per_second


@dataclass(frozen=True)
class AlgorithmInfo:
    id: str
    name: str
    note: str


ALGORITHMS = (
    AlgorithmInfo('eased', 'Eased bend',
                  "One stride shape, with every joint's bend rising quickly at low speeds and levelling off towards a sprint."),
    AlgorithmInfo('keys', 'Key poses', 'A walk, a jog, a run and a sprint, each set by hand as eight poses, blended by speed.'),
    AlgorithmInfo('curves', 'Gait curves',
                  'Each joint follows a curve of its own shaped on measured strides. Walking and running are different strides, changing over near 7.5 km/h.'),
    AlgorithmInfo('flatcurves', 'Curves, flat foot',
                  'Gait curves, with each foot held flat on the ground after it lands for about half as long as Foot path holds it.'),
    AlgorithmInfo('footpath', 'Foot path',
                  'The feet are placed first: still on the ground while down, lifted higher behind as the speed rises. Hips and knees follow.'),
)


def algorithm_info(algorithm_id):
    for a in ALGORITHMS:
        if a.id == algorithm_id:
            return a
    return None


def _slid(leg, foot_slide):
    """A thigh behind (negative) goes further back by foot_slide, so the foot slides further back before it lifts."""
    thigh, knee, ankle = leg
    return (thigh * foot_slide, knee, ankle) if thigh < 0 else leg


def _build_pose(position, lean, neck, lift, leg, arm):
    """The far side does what the near side does, half a stride later. leg(p) gives (thigh from straight
    down, knee, ankle); arm(p) gives (shoulder, elbow) for its own side's leg position."""
    p0, p1 = wrap(position), wrap(position + 0.5)
    l0, l1, a0, a1 = leg(p0), leg(p1), arm(p0), arm(p1)
    return Pose(lean, neck, max(0.0, lift),
                [a0[0], a1[0]], [max(0.0, a0[1]), max(0.0, a1[1])],
                [l0[0] + lean, l1[0] + lean], [max(0.0, l0[1]), max(0.0, l1[1])], [l0[2], l1[2]])


# ---- Eased bend ----

def _eased_pose(speed_kmh, position, foot_slide):
    b = clamp((max(speed_kmh, 0) / TOP_KMH) ** 0.6, 0, 1.1)

    def leg(p):
        kick = (1 + wave(p - 0.66)) / 2
        return _slid((b * (14 + 46 * wave(p - 0.86)), b * (20 + 105 * kick * kick),
                      b * (-6 + 12 * wave(2 * (p - 0.12)) + 10 * wave(p - 0.05))), foot_slide)

    def arm(p):
        return (b * (-6 + 50 * wave(p - 0.36)), b * (92 + 16 * wave(p - 0.36)))

    lean = 16 * b
    lift = 0.045 * smoothstep(7, 20, speed_kmh) * max(0.0, wave(2 * (position - 0.43)))
    return _build_pose(position, lean, -0.5 * lean, lift, leg, arm)


# ---- Key poses ----

_GAITS = (
    dict(kmh=0, lean=0, neck=0, thigh=[0] * 8, knee=[0] * 8, ankle=[0] * 8, shoulder=[0] * 8, elbow=[0] * 8, lift=[0] * 4),
    dict(kmh=5, lean=3, neck=-2,
         thigh=[24, 14, 0, -12, -20, -12, 10, 26], knee=[5, 18, 10, 5, 12, 42, 62, 28],
         ankle=[0, 4, 10, 12, 0, -18, -5, 3], shoulder=[-22, -16, -4, 10, 18, 12, -2, -16],
         elbow=[12, 10, 12, 20, 28, 24, 16, 12], lift=[0, 0, 0, 0]),
    dict(kmh=8.5, lean=6, neck=-3,
         thigh=[24, 10, -6, -18, -20, -4, 18, 28], knee=[15, 36, 28, 18, 45, 78, 70, 32],
         ankle=[3, 24, 10, -15, -20, -10, 0, 5], shoulder=[-32, -22, -5, 12, 20, 12, -6, -24],
         elbow=[78, 80, 85, 92, 95, 90, 84, 78], lift=[0, 0, 0, 0.01]),
    dict(kmh=13, lean=9, neck=-4,
         thigh=[28, 8, -14, -26, -18, 8, 32, 38], knee=[18, 42, 26, 22, 70, 100, 84, 40],
         ankle=[5, 26, 8, -22, -18, -8, 0, 6], shoulder=[-42, -30, -8, 16, 28, 18, -6, -30],
         elbow=[80, 84, 90, 98, 102, 96, 88, 80], lift=[0, 0, 0.004, 0.028]),
    dict(kmh=22, lean=14, neck=-7,
         thigh=[30, 2, -24, -30, -8, 30, 58, 56], knee=[22, 40, 18, 45, 105, 128, 95, 50],
         ankle=[-2, 20, -20, -28, -15, -5, 0, 0], shoulder=[-60, -40, -5, 30, 48, 32, -5, -42],
         elbow=[72, 80, 95, 108, 112, 102, 88, 74], lift=[0, 0, 0.03, 0.05]),
)


def _key_pose(speed_kmh, position, foot_slide):
    i = 0
    while i < len(_GAITS) - 2 and speed_kmh > _GAITS[i + 1]['kmh']:
        i += 1
    g0, g1 = _GAITS[i], _GAITS[i + 1]
    t = clamp((speed_kmh - g0['kmh']) / (g1['kmh'] - g0['kmh']), 0, 1)

    def mix(name, p):
        return lerp(through_keys(g0[name], p), through_keys(g1[name], p), t)

    def leg(p):
        return _slid((mix('thigh', p), mix('knee', p), mix('ankle', p)), foot_slide)

    def arm(p):
        return (mix('shoulder', p), mix('elbow', p))

    return _build_pose(position, lerp(g0['lean'], g1['lean'], t), lerp(g0['neck'], g1['neck'], t),
                       mix('lift', position * 2), leg, arm)


# ---- Gait curves ----

def lean_for(v):
    return moving_share(v) * lerp(1 + 2 * min(v, 2.4), 5 + 1.6 * (max(v, 1.9) - 2), run_share(v))


def _arm_curves(v):
    run, move = run_share(v), moving_share(v)
    vw, vr = min(v, 2.4), max(v, 1.9) - 2
    back = move * lerp(-(6 + 12 * vw), -(28 + 6 * vr), run)
    fwd = move * lerp(12 * vw - 2, 8 + 7 * vr, run)
    bent_back = move * lerp(6 + 5 * vw, 78 - 3 * vr, run)
    bent_fwd = move * lerp(14 + 14 * vw, 88 + 4 * vr, run)
    return lambda p: (through_turns([(0.02, back), (0.52, fwd)], p), through_turns([(0.02, bent_back), (0.52, bent_fwd)], p))


def _slid_run_stance(v, foot_slide):
    d = run_stance(v)
    return d if foot_slide == 1 else clamp(d * foot_slide, 0.1, 0.6)


def curve_pose(speed_kmh, position, foot_slide):
    v = speed_kmh / 3.6
    run, move = run_share(v), moving_share(v)
    vw, vr, d = min(v, 2.4), max(v, 1.9) - 2, _slid_run_stance(v, foot_slide)
    walk = {
        'thigh': [(0.52, -(6 + 9 * vw) * foot_slide), (0.87, 14 + 9 * vw)],
        'knee': [(0.13, 8 + 7 * vw), (0.40, 4), (0.73, 56 + 9 * vw), (0.97, 3)],
        'ankle': [(0.08, -5), (0.46, 11), (0.63, -(12 + 5 * vw)), (0.73, 3)],
    }
    running = {
        'thigh': [(d + 0.04, -(16 + 2.6 * vr) * foot_slide), (d + 0.72 * (1 - d), min(66, 22 + 6.5 * vr))],
        'knee': [(0.4 * d, 38 + vr), (0.95 * d, 14 + vr), (d + 0.47 * (1 - d), min(135, 72 + 11 * vr)), (0.97, 12 + 1.5 * vr)],
        'ankle': [(0, 8 - 2.5 * vr), (0.5 * d, 22 + 0.8 * vr), (d + 0.02, -(16 + 2.5 * vr)), (d + 0.5 * (1 - d), 3)],
    }

    def mix(name, p):
        return move * lerp(through_turns(walk[name], p), through_turns(running[name], p), run)

    def leg(p):
        return (mix('thigh', p), mix('knee', p), mix('ankle', p))

    lift = 0.0
    in_step = wrap(position * 2) / 2
    if run > 0 and d < 0.5 and in_step > d:
        flight_s = (0.5 - d) / strides_per_second(speed_kmh)
        s = (in_step - d) / (0.5 - d)
        lift = run * 2.5 * (9.81 * flight_s * flight_s / 8 / HEIGHT_M) * 4 * s * (1 - s)
    lean = lean_for(v)
    return _build_pose(position, lean, -0.5 * lean, lift, leg, _arm_curves(v))


# ---- Foot path ----

def heel_down_share(v):
    """The share of a foot's stance for which Foot path keeps its heel down."""
    return lerp(0.58, lerp(0.5, 0.3, smoothstep(2.4, 6.2, v)), run_share(v))


def foot_path_stance(v, foot_slide):
    d = stance_share(v)
    return d if foot_slide == 1 else clamp(d * foot_slide, 0.1, 0.85)


def foot_path_flat_share(v, foot_slide):
    """The share of the stride for which Foot path's foot lies flat."""
    h = heel_down_share(v)
    return foot_path_stance(v, foot_slide) * (h + 0.25 * (1 - h))


MAX_BACK = 0.8
"""How far behind the hip a foot may leave the ground, as a share of the leg's reach."""


def _foot_path_pose(speed_kmh, position, body, foot_slide):
    T, S = body.thigh, body.shank
    LEG = T + S
    v = speed_kmh / 3.6
    run, move = run_share(v), moving_share(v)
    fast = smoothstep(2.4, 6.2, v)
    foot = body.foot
    reach = LEG * (1 - 0.003 * move)
    per_stance = v / HEIGHT_M / strides_per_second(speed_kmh)
    covered_unslid = per_stance * stance_share(v)
    land_x = min(covered_unslid * lerp(0.33, 0.24, run), reach * 0.6)
    d = foot_path_stance(v, foot_slide)
    longest = max(covered_unslid, land_x + MAX_BACK * reach)
    if per_stance * d > longest:
        d = longest / per_stance
    covered = per_stance * d
    land_pitch = move * lerp(-18, lerp(-10, 0, fast), run)
    leave_pitch = move * lerp(50, lerp(64, 72, fast), run)
    heel_off = heel_down_share(v)
    mid_pitch = move * lerp(8, 25, run)
    peak = move * lerp(0.085 + 0.01 * v, 0.15 + 0.036 * (max(v, 1.9) - 2), run)
    leave_x = land_x - covered + foot - foot * math.cos(leave_pitch * DEG)
    leave_y = foot * math.sin(leave_pitch * DEG)

    def bounce(p):
        walk_bounce = 0.015 * wave(2 * (p - 0.29))
        run_bounce = -lerp(0.016, 0.024, fast) * wave(2 * (p - 0.4 * d))
        return move * lerp(walk_bounce, run_bounce, run)

    hip_base = LEG * (1 - 0.012 * move)
    hip_base = min(hip_base, math.sqrt(reach * reach - land_x * land_x) - bounce(0))
    back = min(abs(leave_x), reach * 0.95)
    hip_base = min(hip_base, leave_y + math.sqrt(reach * reach - back * back) - bounce(d))

    def foot_at(p):
        if p < d:
            s = p / d
            heel_x = land_x - covered * s
            if s < 0.14:
                pitch = land_pitch * (1 - smoothstep(0, 0.14, s))
            else:
                up = smoothstep(heel_off, 1, s)
                pitch = leave_pitch * up * up
            if pitch <= 0:
                return heel_x, 0.0, pitch
            return heel_x + foot - foot * math.cos(pitch * DEG), foot * math.sin(pitch * DEG), pitch
        u = (p - d) / (1 - d)
        m = -0.5 * covered * (1 - d) / d
        u2 = u * u
        u3 = u2 * u
        x = (2 * u3 - 3 * u2 + 1) * leave_x + (u3 - 2 * u2 + u) * m + (3 * u2 - 2 * u3) * land_x + (u3 - u2) * m
        rise = math.sin(math.pi * u ** 0.8) ** 1.3
        y = leave_y * (1 - u) * (1 - u) + max(0.0, peak - leave_y * 0.34) * rise
        pitch = lerp(leave_pitch, mid_pitch, smoothstep(0, 0.5, u)) if u < 0.5 else lerp(mid_pitch, land_pitch, smoothstep(0.5, 1, u))
        return x, y, pitch

    hip_y = hip_base + bounce(position)
    lowest = [math.inf]

    def leg(p):
        fx, fy, pitch = foot_at(p)
        lowest[0] = min(lowest[0], fy, fy - foot * math.sin(pitch * DEG))
        dx, dy = fx, fy - hip_y
        r = clamp(math.sqrt(dx * dx + dy * dy), abs(T - S) + 0.02, reach)
        to_foot = math.atan2(dx, -dy) / DEG
        at_hip = math.acos(clamp((T * T + r * r - S * S) / (2 * T * r), -1, 1)) / DEG
        at_knee = math.acos(clamp((T * T + S * S - r * r) / (2 * T * S), -1, 1)) / DEG
        thigh, knee = to_foot + at_hip, 180 - at_knee
        return thigh, knee, -pitch - (thigh - knee)

    lean = lean_for(v)
    pose = _build_pose(position, lean, -0.5 * lean, 0, leg, _arm_curves(v))
    pose.lift = max(0.0, lowest[0])
    return pose


def algorithm_pose(algorithm_id, speed_kmh, position, body, foot_slide):
    """An algorithm's pose on level ground, before the tuning's bend and lean."""
    if algorithm_id == 'eased':
        return _eased_pose(speed_kmh, position, foot_slide)
    if algorithm_id == 'keys':
        return _key_pose(speed_kmh, position, foot_slide)
    if algorithm_id == 'footpath':
        return _foot_path_pose(speed_kmh, position, body, foot_slide)
    return curve_pose(speed_kmh, position, foot_slide)
