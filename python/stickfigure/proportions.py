"""How long each part of the body is."""

from dataclasses import dataclass, asdict


@dataclass(frozen=True)
class Proportions:
    """Segment lengths on any common scale (the presets use percent of the height). The head is given by its
    height (diameter). Head, neck, trunk, thigh and shank together make the standing height."""
    head: float
    neck: float
    upper_arm: float
    forearm: float
    trunk: float
    thigh: float
    shank: float
    foot: float

    def to_dict(self):
        d = asdict(self)
        d['upperArm'] = d.pop('upper_arm')
        return d

    @staticmethod
    def from_dict(d):
        return Proportions(d['head'], d['neck'], d.get('upperArm', d.get('upper_arm')), d['forearm'], d['trunk'],
                           d['thigh'], d['shank'], d['foot'])


PROPORTION_KEYS = ('head', 'neck', 'upper_arm', 'forearm', 'trunk', 'thigh', 'shank', 'foot')


@dataclass(frozen=True)
class ProportionPreset:
    id: str
    name: str
    note: str
    proportions: Proportions


PROPORTION_PRESETS = (
    ProportionPreset('standard', 'Standard', 'About seven heads tall, legs half the height.',
                     Proportions(17, 3.5, 17, 17.5, 30, 24.5, 24.5, 11.5)),
    ProportionPreset('athletic', 'Athletic', "A small head, long legs and a longer reach: a runner's build.",
                     Proportions(14, 4, 18, 17, 29, 26.5, 27, 11)),
    ProportionPreset('classical', 'Eight heads', 'The classical figure drawing canon: a head an eighth of the height.',
                     Proportions(12.5, 3, 19, 16, 31, 25, 25, 13)),
    ProportionPreset('icon', 'Icon', 'A large head and short limbs, so the figure reads at text size.',
                     Proportions(26, 2, 15, 15, 27, 22, 22, 13)),
    ProportionPreset('human', 'Human', 'A longer neck and long arms, the hands reaching to mid-thigh.',
                     Proportions(18.5, 5, 20, 19.5, 29.5, 24.5, 24.5, 10.5)),
)


def proportion_preset(preset_id):
    for p in PROPORTION_PRESETS:
        if p.id == preset_id:
            return p
    return None


@dataclass(frozen=True)
class Body:
    """Segment lengths as fractions of the standing height."""
    thigh: float
    shank: float
    foot: float
    trunk: float
    neck: float
    head_radius: float
    upper_arm: float
    forearm: float


def body_from_proportions(p):
    height = p.head + p.neck + p.trunk + p.thigh + p.shank
    k = 1 / height if height > 0 else 1
    return Body(p.thigh * k, p.shank * k, p.foot * k, p.trunk * k, p.neck * k, p.head * k / 2,
                p.upper_arm * k, p.forearm * k)


STANDARD_PROPORTIONS = PROPORTION_PRESETS[0].proportions
DEFAULT_BODY = body_from_proportions(STANDARD_PROPORTIONS)
