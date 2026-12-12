"""Stride timing: how fast the legs turn over at a speed, and a clock to animate the stride with."""

from .mathutil import clamp, lerp, smoothstep, wrap

HEIGHT_M = 1.75
TOP_KMH = 24.0
CHANGE_KMH = 7.5


def run_share(v):
    """0 = walking, 1 = running (v in m/s)."""
    return smoothstep(1.9, 2.4, v)


def moving_share(v):
    """0 = standing, 1 = moving (v in m/s)."""
    return smoothstep(0, 0.8, v)


def steps_per_minute(speed_kmh, walk_run_kmh=CHANGE_KMH):
    """A walk's steps a minute, changing to a run's where walking becomes running (walk_run_kmh)."""
    v = speed_kmh / 3.6
    return lerp(60 + 40 * v, 148 + 7 * v, run_share(v * CHANGE_KMH / (walk_run_kmh if walk_run_kmh > 0 else CHANGE_KMH)))


def strides_per_second(speed_kmh, walk_run_kmh=CHANGE_KMH):
    """Strides (two steps) a second: how fast the stride position goes round."""
    return steps_per_minute(speed_kmh, walk_run_kmh) / 120


def stride_length(speed_kmh, walk_run_kmh=CHANGE_KMH):
    """Ground covered in one stride, in standing heights."""
    return speed_kmh / 3.6 / HEIGHT_M / strides_per_second(speed_kmh, walk_run_kmh)


def walk_stance(v):
    return clamp(0.68 - 0.045 * v, 0.5, 0.7)


def run_stance(v):
    vr = max(v, 1.5)
    contact_s = 0.8 * 0.915 / vr ** 0.87
    return clamp(contact_s * (148 + 7 * vr) / 120, 0.2, 0.5)


def stance_share(v):
    """The share of a stride for which one foot is on the ground (v in m/s)."""
    return lerp(walk_stance(v), run_stance(v), run_share(v))


def effective_speed(speed_kmh, fullest_bend_kmh, walk_run_kmh=CHANGE_KMH):
    """The speed drawn for a speed: walking speeds are stretched so that walk_run_kmh is drawn as CHANGE_KMH,
    where the algorithms change from walking to running, and running speeds so that fullest_bend_kmh is drawn
    as TOP_KMH (a fullest_bend_kmh of 0, or of TOP_KMH or more, stretches nothing beyond the walk)."""
    walk_run = walk_run_kmh if walk_run_kmh > 0 else CHANGE_KMH
    if speed_kmh <= walk_run:
        return speed_kmh * CHANGE_KMH / walk_run
    stretched = bool(fullest_bend_kmh) and 0 < fullest_bend_kmh < TOP_KMH
    fullest = max(fullest_bend_kmh if stretched else TOP_KMH, walk_run + 0.5)
    drawn = CHANGE_KMH + (speed_kmh - walk_run) * (TOP_KMH - CHANGE_KMH) / (fullest - walk_run)
    return min(TOP_KMH, drawn) if stretched else drawn


def gait_name(speed_kmh):
    if speed_kmh < 0.5:
        return 'Standing'
    if speed_kmh < 7:
        return 'Walk'
    if speed_kmh < 10:
        return 'Jog'
    if speed_kmh < 15:
        return 'Run'
    if speed_kmh < 19.5:
        return 'Fast run'
    return 'Sprint'


class StrideClock:
    """The stride position of an animation: advance it by each frame's elapsed time at the speed shown.
    Position 0 is the near foot landing; the far foot lands at 0.5."""

    def __init__(self, position=0.0):
        self.position = wrap(position)

    def advance(self, seconds, speed_kmh, rate=1.0, walk_run_kmh=CHANGE_KMH):
        self.position = wrap(self.position + seconds * strides_per_second(speed_kmh, walk_run_kmh) * rate)
        return self.position

    def reset(self, position=0.0):
        self.position = wrap(position)
