import Foundation

/// A point in standing heights: x forward, y up.
public struct Point: Equatable {
    public var x: Double
    public var y: Double

    public init(x: Double, y: Double) {
        self.x = x
        self.y = y
    }
}

public struct LegPoints: Equatable {
    public let knee: Point
    public let ankle: Point
    public let toe: Point
}

public struct ArmPoints: Equatable {
    public let elbow: Point
    public let hand: Point
}

/// The figure's points, x forward and y up. The ground is the line through (0, 0) at the gradient's slope
/// (y = gradient * x, or x = 0 for a wall), with the lowest point of the feet on it (or the pose's lift off it, square to it).
/// On slopes up to 30 degrees the figure is raised straight up to it, so the hip is above x = 0; from 60 degrees it
/// is moved square to the slope and then along it until the hip is as high as a standing figure's (thigh and shank),
/// so that a figure climbing a wall is in the same view as one walking. Between the two it goes from the one to the
/// other.
/// legs and arms are [near, far].
public struct FigurePoints: Equatable {
    public let hip: Point
    public let shoulder: Point
    public let neckTop: Point
    public let headCenter: Point
    public let headRadius: Double
    /// Unit vector from the neck to the head's centre.
    public let headDirection: Point
    public let legs: [LegPoints]
    public let arms: [ArmPoints]
}

private func down(_ angle: Double) -> Point { Point(x: sin(angle * deg), y: -cos(angle * deg)) }

private func from(_ p: Point, _ direction: Point, _ length: Double) -> Point {
    Point(x: p.x + direction.x * length, y: p.y + direction.y * length)
}

public func skeleton(_ pose: Pose, body: Body = .standard, gradient: Double = 0) -> FigurePoints {
    let hip = Point(x: 0, y: 0)
    let shoulder = from(hip, Point(x: sin(pose.lean * deg), y: cos(pose.lean * deg)), body.trunk)
    let headAngle = pose.lean + pose.neck
    let headDirection = Point(x: sin(headAngle * deg), y: cos(headAngle * deg))
    var legs: [LegPoints] = []
    var arms: [ArmPoints] = []
    let slope = atan(gradient), cosine = cos(slope), sine = sin(slope)
    var lowest = Double.infinity                // the feet's lowest point square to the ground line through the hip
    for i in 0..<2 {
        let thighAngle = pose.hip[i] - pose.lean
        let shankAngle = thighAngle - pose.knee[i]
        let knee = from(hip, down(thighAngle), body.thigh)
        let ankle = from(knee, down(shankAngle), body.shank)
        let toe = from(ankle, down(shankAngle + 90 + pose.ankle[i]), body.foot)
        lowest = min(lowest, min(ankle.y * cosine - ankle.x * sine, toe.y * cosine - toe.x * sine))
        legs.append(LegPoints(knee: knee, ankle: ankle, toe: toe))
        let upperArmAngle = pose.shoulder[i] - pose.lean
        let elbow = from(shoulder, down(upperArmAngle), body.upperArm)
        arms.append(ArmPoints(elbow: elbow, hand: from(elbow, down(upperArmAngle + pose.elbow[i]), body.forearm)))
    }
    let square = pose.lift - lowest             // how far the figure moves square to the slope
    let steep = smoothstep(30, 60, abs(slope) / deg)
    var along = 0.0                             // and how far up it
    if steep < 1 { along += (1 - steep) * square * sine / cosine }
    if steep > 0 { along += steep * (body.thigh + body.shank - square * cosine) / sine }
    let forward = along * cosine - square * sine, raise = square * cosine + along * sine
    func lifted(_ p: Point) -> Point { Point(x: p.x + forward, y: p.y + raise) }
    let neckTop = from(shoulder, headDirection, body.neck)
    let headCenter = from(neckTop, headDirection, body.headRadius)
    return FigurePoints(
        hip: lifted(hip), shoulder: lifted(shoulder), neckTop: lifted(neckTop), headCenter: lifted(headCenter),
        headRadius: body.headRadius, headDirection: headDirection,
        legs: legs.map { LegPoints(knee: lifted($0.knee), ankle: lifted($0.ankle), toe: lifted($0.toe)) },
        arms: arms.map { ArmPoints(elbow: lifted($0.elbow), hand: lifted($0.hand)) })
}
