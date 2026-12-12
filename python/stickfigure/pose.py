"""Level 1: a pose is the bend of each joint, in degrees, 0 = standing straight with the arms hanging."""

from dataclasses import dataclass, field
from typing import List

NEAR = 0
FAR = 1


def _pair():
    return [0.0, 0.0]


@dataclass
class Pose:
    """Joint angles. A sided joint is a list [near, far].

    lean: trunk forward of upright. neck: head forward of the trunk's line. lift: how far the lowest foot
    is off the ground, square to it, in standing heights. shoulder: upper arm forward of the trunk's line. elbow: forearm
    bent up from the upper arm. hip: thigh forward of the trunk's line. knee: shank bent back from the
    thigh. ankle: toes raised from square to the shank.
    """
    lean: float = 0.0
    neck: float = 0.0
    lift: float = 0.0
    shoulder: List[float] = field(default_factory=_pair)
    elbow: List[float] = field(default_factory=_pair)
    hip: List[float] = field(default_factory=_pair)
    knee: List[float] = field(default_factory=_pair)
    ankle: List[float] = field(default_factory=_pair)

    def copy(self):
        return Pose(self.lean, self.neck, self.lift, list(self.shoulder), list(self.elbow), list(self.hip),
                    list(self.knee), list(self.ankle))

    def to_dict(self):
        return {'lean': self.lean, 'neck': self.neck, 'lift': self.lift, 'shoulder': list(self.shoulder),
                'elbow': list(self.elbow), 'hip': list(self.hip), 'knee': list(self.knee), 'ankle': list(self.ankle)}

    @staticmethod
    def from_dict(d):
        return Pose(d['lean'], d['neck'], d['lift'], list(d['shoulder']), list(d['elbow']), list(d['hip']),
                    list(d['knee']), list(d['ankle']))


def standing_pose():
    return Pose()


@dataclass(frozen=True)
class JointInfo:
    """A pose's parameter, for a screen that sets it by hand: the range a control should offer."""
    key: str
    name: str
    sided: bool
    min: float
    max: float
    unit: str


JOINTS = (
    JointInfo('ankle', 'Ankle', True, -50, 45, 'degrees'),
    JointInfo('knee', 'Knee', True, 0, 150, 'degrees'),
    JointInfo('hip', 'Hip', True, -45, 110, 'degrees'),
    JointInfo('neck', 'Neck', False, -30, 30, 'degrees'),
    JointInfo('shoulder', 'Shoulder', True, -90, 90, 'degrees'),
    JointInfo('elbow', 'Elbow', True, 0, 150, 'degrees'),
    JointInfo('lean', 'Lean', False, -10, 30, 'degrees'),
    JointInfo('lift', 'Lift', False, 0, 0.15, 'heights'),
)
