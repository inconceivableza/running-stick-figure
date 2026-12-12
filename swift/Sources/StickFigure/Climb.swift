import Foundation

/// The climbing gait: on a slope too steep to walk, the figure climbs on its hands and feet.
///
/// The climb's shape: the hip is held hipOff of the leg's length off the slope and the shoulders shoulderOff of
/// the arm's length; at the middle of its hold a leg reaches legReach of its length and an arm armReach of its.
/// Each hold moves travel (standing heights) either side of its middle while the limb is on it, and a limb is
/// lifted lift (standing heights) off the slope on its way to the next. A limb is on the slope for stance of the
/// stride, so three are on it at any time.
public enum Climb {
    public static let hipOff = 0.55
    public static let shoulderOff = 0.65
    public static let legReach = 0.88
    public static let armReach = 0.85
    public static let travel = 0.05
    public static let lift = 0.07
    public static let stance = 0.75

    /// Where in the stride each limb lands on its next hold: [near, far]. Each foot is followed by the other hand.
    private static let footLands = [0.0, 0.5]
    private static let handLands = [0.75, 0.25]

    /// Strides (four moves, one of each limb) a second when climbing: a walk's, halved, at most one.
    public static func stridesPerSecond(_ speedKmh: Double) -> Double {
        min(1, (60 + 40 * max(0, speedKmh) / 3.6) / 240)
    }

    /// A limb's hold at its own share of the stride (0: it lands): along the slope from the middle, and off it.
    private static func holdAt(_ p: Double, _ move: Double) -> (along: Double, off: Double) {
        if p < stance { return (travel * (1 - 2 * p / stance) * move, 0) }
        let u = (p - stance) / (1 - stance)
        let e = smoothstep(0, 1, u)
        return (travel * (2 * e - 1) * move, lift * 4 * u * (1 - u) * move)
    }

    /// A two-part limb from its root to a point: the first part's angle from straight down (forward positive) and
    /// the bend between the parts, with the joint forward of the line (a knee) or behind it (an elbow).
    private static func reachFor(_ dx: Double, _ dy: Double, _ a: Double, _ b: Double,
                                 jointForward: Bool) -> (first: Double, bend: Double) {
        let r = clamp((dx * dx + dy * dy).squareRoot(), abs(a - b) + 1e-9, a + b)
        let toward = atan2(dx, -dy) / deg
        let atRoot = acos(clamp((a * a + r * r - b * b) / (2 * a * r), -1, 1)) / deg
        let atJoint = acos(clamp((a * a + b * b - r * r) / (2 * a * b), -1, 1)) / deg
        return (jointForward ? toward + atRoot : toward - atRoot, 180 - atJoint)
    }

    /// The pose seen from the other side: facing back, every angle turned the other way.
    private static func mirrored(_ p: Pose) -> Pose {
        Pose(lean: -p.lean, neck: -p.neck, lift: p.lift,
             shoulder: [-p.shoulder[0], -p.shoulder[1]], elbow: [-p.elbow[0], -p.elbow[1]],
             hip: [-p.hip[0], -p.hip[1]], knee: [-p.knee[0], -p.knee[1]],
             ankle: [-180 - p.ankle[0], -180 - p.ankle[1]])
    }

    /// The climbing pose on a slope (degrees, uphill positive) at a stride position, with move the share of a
    /// moving stride (0 holds still). Going up, the trunk leans along the slope so the hands reach it ahead of the
    /// head, the feet below the hip, toes into the slope. Going down, the figure faces the slope: the climb up seen
    /// from the other side, its stride run backwards.
    public static func pose(body: Body, slopeDeg: Double, position: Double, move: Double) -> Pose {
        if slopeDeg < 0 { return mirrored(pose(body: body, slopeDeg: -slopeDeg, position: wrap(1 - position), move: move)) }
        let c = cos(slopeDeg * deg), s = sin(slopeDeg * deg)
        let leg = body.thigh + body.shank, arm = body.upperArm + body.forearm
        let hipHeld = hipOff * leg, shoulderHeld = shoulderOff * arm
        let lean = acos(clamp((shoulderHeld - hipHeld) / body.trunk, -1, 1)) / deg - slopeDeg
        let shoulderX = body.trunk * sin(lean * deg), shoulderY = body.trunk * cos(lean * deg)
        let footOff = body.foot * s                                  // toes square to the fall line, into the slope
        let legLength = legReach * leg, armLength = armReach * arm
        let feetAt = -max(0, legLength * legLength - (hipHeld - footOff) * (hipHeld - footOff)).squareRoot()
        let handsAt = shoulderX * c + shoulderY * s + max(0, armLength * armLength - shoulderHeld * shoulderHeld).squareRoot()
        // A point along the slope from the hip's foot on it, and off it; the hip is at (0, 0).
        func onSlope(_ along: Double, _ off: Double) -> Point {
            Point(x: along * c - (off - hipHeld) * s, y: along * s + (off - hipHeld) * c)
        }
        var pose = Pose(lean: lean, neck: -0.5 * lean)
        for i in 0..<2 {
            let f = holdAt(wrap(position - footLands[i]), move)
            let ankle = onSlope(feetAt + f.along, footOff + f.off)
            let l = reachFor(ankle.x, ankle.y, body.thigh, body.shank, jointForward: true)
            pose.hip[i] = l.first + lean
            pose.knee[i] = l.bend
            pose.ankle[i] = l.bend - l.first
            let h = holdAt(wrap(position - handLands[i]), move)
            let hand = onSlope(handsAt + h.along, h.off)
            let a = reachFor(hand.x - shoulderX, hand.y - shoulderY, body.upperArm, body.forearm, jointForward: false)
            pose.shoulder[i] = a.first + lean
            pose.elbow[i] = a.bend
        }
        return pose
    }
}
