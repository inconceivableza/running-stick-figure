"""From a pose to the figure's points."""

import math
from dataclasses import dataclass
from typing import Tuple

from .mathutil import DEG, smoothstep
from .proportions import DEFAULT_BODY


@dataclass(frozen=True)
class Point:
    """A point in standing heights: x forward, y up."""
    x: float
    y: float


@dataclass(frozen=True)
class LegPoints:
    knee: Point
    ankle: Point
    toe: Point


@dataclass(frozen=True)
class ArmPoints:
    elbow: Point
    hand: Point


@dataclass(frozen=True)
class FigurePoints:
    """The figure's points, x forward and y up. The ground is the line through (0, 0) at the gradient's slope
    (y = gradient * x, or x = 0 for a wall), with the lowest point of the feet on it (or the pose's lift off
    it, square to it). On slopes up to 30 degrees the figure is raised straight up to it, so the hip is above x = 0; from 60
    degrees it is moved square to the slope and then along it until the hip is as high as a standing figure's
    (thigh and shank), so that a figure climbing a wall is in the same view as one walking. Between the two it
    goes from the one to the other. legs and arms are (near, far)."""
    hip: Point
    shoulder: Point
    neck_top: Point
    head_center: Point
    head_radius: float
    head_direction: Point
    legs: Tuple[LegPoints, LegPoints]
    arms: Tuple[ArmPoints, ArmPoints]


def _down(angle):
    return Point(math.sin(angle * DEG), -math.cos(angle * DEG))


def _from(p, direction, length):
    return Point(p.x + direction.x * length, p.y + direction.y * length)


def skeleton(pose, body=DEFAULT_BODY, gradient=0.0):
    hip = Point(0.0, 0.0)
    shoulder = _from(hip, Point(math.sin(pose.lean * DEG), math.cos(pose.lean * DEG)), body.trunk)
    head_angle = pose.lean + pose.neck
    head_direction = Point(math.sin(head_angle * DEG), math.cos(head_angle * DEG))
    legs, arms = [], []
    slope = math.atan(gradient)
    cos, sin = math.cos(slope), math.sin(slope)
    lowest = math.inf                       # the feet's lowest point square to the ground line through the hip
    for i in range(2):
        thigh_angle = pose.hip[i] - pose.lean
        shank_angle = thigh_angle - pose.knee[i]
        knee = _from(hip, _down(thigh_angle), body.thigh)
        ankle = _from(knee, _down(shank_angle), body.shank)
        toe = _from(ankle, _down(shank_angle + 90 + pose.ankle[i]), body.foot)
        lowest = min(lowest, ankle.y * cos - ankle.x * sin, toe.y * cos - toe.x * sin)
        legs.append((knee, ankle, toe))
        upper_arm_angle = pose.shoulder[i] - pose.lean
        elbow = _from(shoulder, _down(upper_arm_angle), body.upper_arm)
        arms.append((elbow, _from(elbow, _down(upper_arm_angle + pose.elbow[i]), body.forearm)))
    square = pose.lift - lowest              # how far the figure moves square to the slope
    steep = smoothstep(30, 60, abs(slope) / DEG)
    along = 0.0                              # and how far up it
    if steep < 1:
        along += (1 - steep) * square * sin / cos
    if steep > 0:
        along += steep * (body.thigh + body.shank - square * cos) / sin
    forward = along * cos - square * sin
    raise_by = square * cos + along * sin

    def lifted(p):
        return Point(p.x + forward, p.y + raise_by)

    neck_top = _from(shoulder, head_direction, body.neck)
    head_center = _from(neck_top, head_direction, body.head_radius)
    return FigurePoints(
        hip=lifted(hip), shoulder=lifted(shoulder), neck_top=lifted(neck_top), head_center=lifted(head_center),
        head_radius=body.head_radius, head_direction=head_direction,
        legs=tuple(LegPoints(lifted(k), lifted(a), lifted(t)) for k, a, t in legs),
        arms=tuple(ArmPoints(lifted(e), lifted(h)) for e, h in arms))
