"""A figure's setup (algorithm, proportions, tuning) and the pose it takes at a speed, stride position and
gradient."""

import math
from dataclasses import dataclass, replace
from typing import Optional

from .algorithms import algorithm_pose, curve_pose, foot_path_flat_share
from .climb import CLIMB, climb_pose, climb_strides_per_second
from .mathutil import DEG, clamp, lerp, smoothstep, wrap
from .proportions import DEFAULT_BODY, STANDARD_PROPORTIONS, body_from_proportions
from .skeleton import skeleton
from .stride import CHANGE_KMH, TOP_KMH, effective_speed, moving_share, stride_length, strides_per_second

STEEPEST = 0.2
"""The gradient of the fullest uphill or downhill change of gait."""


@dataclass(frozen=True)
class Tuning:
    """bend scales every joint's angle. walk_run_kmh is the pace at which walking changes to running: walking
    speeds are stretched so that it is drawn where the algorithms change from walking to running (CHANGE_KMH),
    and the step rate changes with it. fullest_bend_kmh is the pace drawn as a sprint. max_lean_deg is the
    trunk's lean at the fullest bend on level ground (None: the algorithm's own). foot_slide is how far a
    foot slides back on the ground before it lifts, as a share of the algorithm's own. standing_arm_bend_deg is
    how far the arms are held away from the body when standing still (0: hanging straight). walk_climb_deg is
    the slope, in degrees up or down, from which the figure climbs on its hands and feet rather than walks."""
    bend: float = 1.0
    fullest_bend_kmh: float = TOP_KMH
    max_lean_deg: Optional[float] = None
    foot_slide: float = 1.0
    standing_arm_bend_deg: float = 0.0
    walk_run_kmh: float = CHANGE_KMH
    walk_climb_deg: float = 70.0


DEFAULT_TUNING = Tuning()


class FigureModel:
    """A figure with its algorithm, proportions and tuning. pose() gives the joint angles (level 1) for a
    speed, stride position and gradient; points() turns a pose into the figure's points. Both are pure: an
    animation calls them for each frame with the stride position of a StrideClock."""

    def __init__(self, algorithm='curves', proportions=STANDARD_PROPORTIONS, tuning=DEFAULT_TUNING):
        self.algorithm = algorithm
        self.proportions = proportions
        self.tuning = tuning
        self.body = body_from_proportions(proportions)

    def with_tuning(self, **changes):
        return FigureModel(self.algorithm, self.proportions, replace(self.tuning, **changes))

    def climbs(self, gradient):
        """Whether the figure climbs on a gradient (rise over run, uphill positive; a wall is any very large one
        or math.inf): from walk_climb_deg up or down."""
        return abs(math.atan(gradient) / DEG) >= self.tuning.walk_climb_deg - 1e-9

    def strides_per_second(self, speed_kmh, gradient=0.0):
        """Strides a second at a speed on a gradient: how fast the stride position goes round. A climbing
        stride is four moves, one of each hand and foot."""
        if self.climbs(gradient):
            return climb_strides_per_second(speed_kmh)
        return strides_per_second(speed_kmh, self.tuning.walk_run_kmh)

    def stride_length(self, speed_kmh, gradient=0.0):
        """Ground covered in one stride, along the ground, in standing heights. Climbing, it is what a hold moves
        by while a hand or foot is on it, the hold being passed over in stance of the stride."""
        t = self.tuning
        if not self.climbs(gradient):
            return stride_length(speed_kmh, t.walk_run_kmh)
        drawn_kmh = effective_speed(max(0.0, speed_kmh), t.fullest_bend_kmh, t.walk_run_kmh)
        return 2 * CLIMB.travel / CLIMB.stance * moving_share(drawn_kmh / 3.6)

    def pose(self, speed_kmh, stride_position, gradient=0.0):
        """The joint angles at a speed (km/h), stride position (0..1, 0 = the near foot lands) and gradient
        (rise over run, uphill positive; a wall is any very large one or math.inf)."""
        t = self.tuning
        drawn_kmh = effective_speed(max(0.0, speed_kmh), t.fullest_bend_kmh, t.walk_run_kmh)
        position = wrap(stride_position)
        if self.climbs(gradient):
            return climb_pose(self.body, math.atan(gradient) / DEG, position, moving_share(drawn_kmh / 3.6))
        pose = self._tuned_pose(drawn_kmh, position, t.foot_slide)
        if t.foot_slide != 1 and self.algorithm != 'footpath':
            _keep_feet_down(pose, self._tuned_pose(drawn_kmh, position, 1), self.body)
        _standing_arms(pose, drawn_kmh, t.standing_arm_bend_deg, self.body)
        _on_slope(pose, gradient, drawn_kmh)
        if self.algorithm == 'flatcurves':
            _hold_flat(pose, drawn_kmh, position, gradient, t.foot_slide)
        return _landing_flat(pose, self.body, gradient)

    def _tuned_pose(self, drawn_kmh, position, foot_slide):
        """The algorithm's pose with the bend and the forward lean."""
        t = self.tuning
        pose = algorithm_pose(self.algorithm, drawn_kmh, position, self.body, foot_slide)
        g = t.bend
        if g != 1:
            pose.lean *= g
            pose.neck *= g
            for key in ('shoulder', 'elbow', 'hip', 'knee', 'ankle'):
                pair = getattr(pose, key)
                setattr(pose, key, [pair[0] * g, pair[1] * g])
        if t.max_lean_deg is not None:
            top = algorithm_pose(self.algorithm, TOP_KMH, 0, self.body, 1).lean * g
            _change_lean(pose, (pose.lean * t.max_lean_deg / top if top > 0.01 else 0) - pose.lean)
        return pose

    def points(self, pose, gradient=0.0):
        return skeleton(pose, self.body, gradient)

    def points_at(self, speed_kmh, stride_position, gradient=0.0):
        return self.points(self.pose(speed_kmh, stride_position, gradient), gradient)


# How far a foot is held by _keep_feet_down, as shares of the leg's length: fully while it is no higher than
# the first above the ground and not at all from the second; and from not at all with the ankle under the
# hip to fully this far behind it.
HOLD_LIFT = (0.05, 0.25)
HOLD_BEHIND = 0.15


def _keep_feet_down(pose, unslid, body):
    """The foot slide on a pose whose feet follow no path of their own: a thigh turned further back (or less
    far) by the slide keeps its foot at the height under the hip it has with no slide, at the same angle, by
    the bend of its knee. So a foot stays on the ground for as long as it does with no slide, and lifts
    further back (or nearer). Where even a straight leg cannot reach that far back, the thigh turns back only
    as far as a straight leg reaches. The hold is for a foot down behind the hip: it fades out as the foot
    lifts and as it comes forward under the hip, so a foot in the air or in front follows the slide alone."""
    T, S = body.thigh, body.shank
    low = [min(leg.ankle.y, leg.toe.y) for leg in skeleton(unslid, body).legs]
    for i in range(2):
        unslid_thigh = unslid.hip[i] - unslid.lean
        unslid_shank = unslid_thigh - unslid.knee[i]
        ankle_x = T * math.sin(unslid_thigh * DEG) + S * math.sin(unslid_shank * DEG)
        hold = ((1 - smoothstep(HOLD_LIFT[0] * (T + S), HOLD_LIFT[1] * (T + S), low[i]))
                * smoothstep(0, -HOLD_BEHIND * (T + S), ankle_x))
        if hold == 0:
            continue
        thigh = pose.hip[i] - pose.lean
        foot_angle = unslid_shank + 90 + unslid.ankle[i]
        ankle_y = -T * math.cos(unslid_thigh * DEG) - S * math.cos(unslid_shank * DEG)
        # The shank's angle that puts the ankle at that height, turned back.
        leg, shank = thigh, -math.acos(clamp((-ankle_y - T * math.cos(thigh * DEG)) / S, -1, 1)) / DEG
        if shank > thigh:
            leg = -math.acos(clamp(-ankle_y / (T + S), -1, 1)) / DEG
            shank = leg
        pose.hip[i] = lerp(pose.hip[i], leg + pose.lean, hold)
        pose.knee[i] = lerp(pose.knee[i], leg - shank, hold)
        pose.ankle[i] = lerp(pose.ankle[i], foot_angle - 90 - shank, hold)


def _standing_arms(pose, speed_kmh, bend_deg, body):
    """The arms held a little away from the body when standing, so they show: the front upper arm turned a
    quarter of the bend forward and its elbow bent by the bend, and the back upper arm turned back until its
    elbow is two thirds as far behind the body as the front hand is in front of it, with the back hand in
    front of that elbow, half as far behind the body. It fades out as the figure starts to move."""
    share = 1 - moving_share(speed_kmh / 3.6)
    still = bend_deg * share
    if still == 0:
        return
    front, front_elbow = pose.shoulder[0] + 0.25 * still, pose.elbow[0] + still
    ahead = body.upper_arm * math.sin(front * DEG) + body.forearm * math.sin((front + front_elbow) * DEG)
    behind = 2 * ahead / 3
    back = -math.asin(clamp(behind / body.upper_arm, -1, 1)) / DEG
    back_forearm = math.asin(clamp(behind / 2 / body.forearm, -1, 1)) / DEG
    pose.shoulder = [front, lerp(pose.shoulder[1], back, share)]
    pose.elbow = [front_elbow, lerp(pose.elbow[1], back_forearm - back, share)]


def _change_lean(pose, change):
    """Changes a pose's lean, keeping the legs' angle to the ground and the head as upright as before."""
    pose.lean += change
    pose.neck -= 0.5 * change
    pose.hip = [pose.hip[0] + change, pose.hip[1] + change]


def _on_slope(pose, gradient, speed_kmh):
    """The stride on a slope: the legs turn half way to it, each foot keeps its level-ground angle to the
    ground; uphill the trunk leans in and the knees drive higher, downhill the trunk is more upright."""
    if not gradient:
        return pose
    slope = math.atan(gradient) / DEG
    move = moving_share(speed_kmh / 3.6)
    up = clamp(gradient / STEEPEST, 0, 1) * move
    down = clamp(-gradient / STEEPEST, 0, 1) * move
    turned = 0.5 * move * slope
    _change_lean(pose, 9 * up - 6 * down)
    for i in range(2):
        thigh = pose.hip[i] - pose.lean
        foot = thigh - pose.knee[i] + pose.ankle[i] + slope
        thigh += turned
        if thigh > 0:
            thigh *= 1 + 0.3 * up + 0.1 * down
        pose.hip[i] = thigh + pose.lean
        pose.knee[i] = pose.knee[i] * (1 + 0.2 * up) + 8 * down
        pose.ankle[i] = foot - (thigh - pose.knee[i])
    return pose


_touchdowns = {}


def _curves_touchdown(speed_kmh, gradient, foot_slide):
    """Where in its stride the near foot of the Gait curves first touches the ground."""
    key = (round(speed_kmh * 20), round(gradient * 1000), round(foot_slide * 100))
    if key in _touchdowns:
        return _touchdowns[key]
    found = 0.0
    for k in range(90):
        p = -0.15 + k * 0.005
        pose = _on_slope(curve_pose(speed_kmh, wrap(p), foot_slide), gradient, speed_kmh)
        leg = skeleton(pose, DEFAULT_BODY, gradient).legs[0]
        if min(leg.ankle.y - gradient * leg.ankle.x, leg.toe.y - gradient * leg.toe.x) < 0.003:
            found = p
            break
    _touchdowns[key] = found
    return found


def _hold_flat(pose, speed_kmh, position, gradient, foot_slide):
    """Each foot held flat on the ground from its touchdown for half as long as Foot path's lies flat."""
    v = speed_kmh / 3.6
    move = moving_share(v)
    if move <= 0:
        return pose
    hold = 0.5 * foot_path_flat_share(v, foot_slide)
    touch = _curves_touchdown(speed_kmh, gradient, foot_slide)
    slope = math.atan(gradient) / DEG
    for i in range(2):
        p = wrap(position + 0.5 * i)
        if p > 0.75:
            p -= 1
        w = move * smoothstep(touch - 0.05, touch, p) * (1 - smoothstep(touch + hold, touch + hold + 0.05, p))
        flat = slope + pose.knee[i] - (pose.hip[i] - pose.lean)
        pose.ankle[i] = lerp(pose.ankle[i], flat, w)
    return pose


def _landing_flat(pose, body, gradient):
    """As a heel nears the ground, toes raised to the slope are brought down to it."""
    points = skeleton(pose, body, gradient)
    slope = math.atan(gradient) / DEG
    for i in range(2):
        leg = points.legs[i]
        pitch = math.atan2(leg.toe.y - leg.ankle.y, leg.toe.x - leg.ankle.x) / DEG - slope
        heel = leg.ankle.y - gradient * leg.ankle.x
        if pitch > 0:
            pose.ankle[i] -= pitch * (1 - smoothstep(0.01, 0.06, heel))
    return pose
