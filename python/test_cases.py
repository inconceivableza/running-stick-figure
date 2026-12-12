"""Holds the Python library to the shared case file written from the JavaScript library.

Run from anywhere:  python3 -B plans/stick-figure/python/test_cases.py
"""

import json
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import stickfigure as sf  # noqa: E402

CASES = json.load(open(os.path.join(HERE, '..', 'cases', 'figure-cases.json')))
TOL = CASES['tolerance']


def tuning_of(t):
    return sf.Tuning(bend=t['bend'], fullest_bend_kmh=t['fullestBendKmh'], max_lean_deg=t['maxLeanDeg'],
                     foot_slide=t['footSlide'], standing_arm_bend_deg=t['standingArmBendDeg'], walk_run_kmh=t['walkRunKmh'],
                     walk_climb_deg=t['walkClimbDeg'])


def model_of(case):
    return sf.FigureModel(case['algorithm'], sf.proportion_preset(case['proportions']).proportions, tuning_of(case['tuning']))


def point(p):
    return {'x': p.x, 'y': p.y}


def points_dict(p):
    return {
        'hip': point(p.hip), 'shoulder': point(p.shoulder), 'neckTop': point(p.neck_top), 'headCenter': point(p.head_center),
        'headRadius': p.head_radius, 'headDirection': point(p.head_direction),
        'legs': [{'knee': point(l.knee), 'ankle': point(l.ankle), 'toe': point(l.toe)} for l in p.legs],
        'arms': [{'elbow': point(a.elbow), 'hand': point(a.hand)} for a in p.arms],
    }


def drawing_dict(d):
    items = []
    for it in d.items:
        if it.kind == 'stroke':
            items.append({'kind': 'stroke', 'layer': it.layer, 'ink': it.ink, 'width': it.width,
                          'points': [point(p) for p in it.points]})
        else:
            items.append({'kind': 'circle', 'layer': it.layer, 'ink': it.ink, 'center': point(it.center),
                          'radius': it.radius, 'strokeWidth': it.stroke_width})
    return {'viewBox': {'x': d.view_box.x, 'y': d.view_box.y, 'width': d.view_box.width, 'height': d.view_box.height},
            'farOpacity': d.far_opacity, 'items': items}


def differences(expected, actual, where=''):
    """Paths where the two differ by more than the tolerance."""
    if isinstance(expected, dict):
        out = []
        for k in expected:
            out += differences(expected[k], actual.get(k) if isinstance(actual, dict) else None, where + '.' + k)
        return out
    if isinstance(expected, list):
        if not isinstance(actual, list) or len(actual) != len(expected):
            return [where + ' length']
        out = []
        for i, (e, a) in enumerate(zip(expected, actual)):
            out += differences(e, a, where + '[' + str(i) + ']')
        return out
    if isinstance(expected, (int, float)) and not isinstance(expected, bool) and isinstance(actual, (int, float)):
        return [] if abs(expected - actual) <= TOL else [where + ': ' + repr(expected) + ' vs ' + repr(actual)]
    return [] if expected == actual else [where + ': ' + repr(expected) + ' vs ' + repr(actual)]


class FigureCases(unittest.TestCase):

    def test_bodies(self):
        for c in CASES['bodies']:
            b = sf.body_from_proportions(sf.proportion_preset(c['preset']).proportions)
            got = {'thigh': b.thigh, 'shank': b.shank, 'foot': b.foot, 'trunk': b.trunk, 'neck': b.neck,
                   'headRadius': b.head_radius, 'upperArm': b.upper_arm, 'forearm': b.forearm}
            self.assertEqual([], differences(c['body'], got), c['preset'])

    def test_stride(self):
        for c in CASES['stride']:
            v = c['speedKmh']
            got = {'speedKmh': v, 'stepsPerMinute': sf.steps_per_minute(v), 'stridesPerSecond': sf.strides_per_second(v),
                   'strideLength': sf.stride_length(v), 'stanceShare': sf.stance_share(v / 3.6),
                   'effectiveSpeedAt12': sf.effective_speed(v, 12), 'gaitName': sf.gait_name(v),
                   'stepsPerMinuteWalkRun9': sf.steps_per_minute(v, 9), 'effectiveSpeedAt12WalkRun9': sf.effective_speed(v, 12, 9),
                   'effectiveSpeedWalkRun6': sf.effective_speed(v, 24, 6)}
            self.assertEqual([], differences(c, got), v)

    def test_gaits(self):
        for c in CASES['gaits']:
            model = sf.FigureModel('curves', sf.proportion_preset(c['proportions']).proportions, tuning_of(c['tuning']))
            g, v = c['gradient'], c['speedKmh']
            got = dict(c, climbs=model.climbs(g), stridesPerSecond=model.strides_per_second(v, g),
                       strideLength=model.stride_length(v, g))
            self.assertEqual([], differences(c, got), (c['proportions'], g, v))

    def test_clock(self):
        clock = sf.StrideClock(CASES['clock']['start'])
        for step in CASES['clock']['steps']:
            got = clock.advance(step['seconds'], step['speedKmh'], step['rate'], step['walkRunKmh'])
            self.assertAlmostEqual(step['position'], got, delta=TOL)

    def test_poses_and_points(self):
        failures = []
        for n, c in enumerate(CASES['poses']):
            model = model_of(c)
            pose = model.pose(c['speedKmh'], c['stridePosition'], c['gradient'])
            found = differences(c['pose'], pose.to_dict(), 'pose') + \
                differences(c['points'], points_dict(model.points(pose, c['gradient'])), 'points')
            if found:
                failures.append('case %d %s %s %s km/h at %s g %s: %s' % (
                    n, c['algorithm'], c['proportions'], c['speedKmh'], c['stridePosition'], c['gradient'], found[:3]))
        self.assertEqual([], failures[:5], '%d of %d cases differ' % (len(failures), len(CASES['poses'])))

    def test_points_from_pose_set_by_hand(self):
        c = CASES['poses'][0]
        model = model_of(c)
        self.assertEqual([], differences(c['points'], points_dict(model.points(sf.Pose.from_dict(c['pose']), c['gradient']))))

    def test_drawings(self):
        for c in CASES['drawings']:
            pc = CASES['poses'][c['poseCase']]
            model = model_of(pc)
            d = sf.draw_figure(model.points(sf.Pose.from_dict(pc['pose']), pc['gradient']), sf.style_by_id(c['style']),
                               c['pxPerHeight'])
            self.assertEqual([], differences(c['drawing'], drawing_dict(d)), c['style'])

    def test_grounds(self):
        for c in CASES['grounds']:
            pc = CASES['poses'][c['poseCase']]
            points = model_of(pc).points(sf.Pose.from_dict(pc['pose']), pc['gradient'])
            got = sf.figure_svg(points, sf.style_by_id(c['style']), c['heightPx'], colours=sf.PAGE_COLOURS,
                                ground_gradient=c['groundGradient'])
            self.assertEqual(c['svg'], got, c['groundGradient'])

    def test_svg_is_well_formed(self):
        import xml.dom.minidom
        model = sf.FigureModel('flatcurves', sf.proportion_preset('human').proportions)
        frames = [model.points_at(12, i / 8, 0.1) for i in range(8)]
        for style in sf.STYLES:
            xml.dom.minidom.parseString(sf.figure_svg(frames[0], style, 64, ground_gradient=0.1))
            xml.dom.minidom.parseString(sf.animated_figure_svg(frames, style, 0.7, 64))


if __name__ == '__main__':
    unittest.main()
