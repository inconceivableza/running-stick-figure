import Foundation

/// The gradient of the fullest uphill or downhill change of gait.
public let steepest = 0.2

/// bend scales every joint's angle. fullestBendKmh is the pace drawn as a sprint. maxLeanDeg is the trunk's
/// forward lean at the fullest bend on level ground (nil: the algorithm's own). footSlide is how far a foot
/// slides back on the ground before it lifts, as a share of the algorithm's own. standingArmBendDeg is how far the
/// arms are held away from the body when standing still (0: hanging straight). walkRunKmh is the pace at which
/// walking changes to running: walking speeds are stretched so that it is drawn where the algorithms change from
/// walking to running (changeKmh), and the step rate changes with it. walkClimbDeg is the slope, in degrees up or
/// down, from which the figure climbs on its hands and feet rather than walks.
public struct Tuning: Equatable {
    public var bend: Double
    public var fullestBendKmh: Double
    public var maxLeanDeg: Double?
    public var footSlide: Double
    public var standingArmBendDeg: Double
    public var walkRunKmh: Double
    public var walkClimbDeg: Double

    public init(bend: Double = 1, fullestBendKmh: Double = topKmh, maxLeanDeg: Double? = nil, footSlide: Double = 1,
                standingArmBendDeg: Double = 0, walkRunKmh: Double = changeKmh, walkClimbDeg: Double = 70) {
        self.bend = bend
        self.fullestBendKmh = fullestBendKmh
        self.maxLeanDeg = maxLeanDeg
        self.footSlide = footSlide
        self.standingArmBendDeg = standingArmBendDeg
        self.walkRunKmh = walkRunKmh
        self.walkClimbDeg = walkClimbDeg
    }
}

/// A figure with its algorithm, proportions and tuning. pose() gives the joint angles (level 1) for a speed,
/// stride position and gradient; points() turns a pose into the figure's points. Both are pure: an animation
/// calls them for each frame with the stride position of a StrideClock.
public struct FigureModel {
    public let algorithm: Algorithm
    public let proportions: Proportions
    public let tuning: Tuning
    public let body: Body

    public init(algorithm: Algorithm = .curves, proportions: Proportions = .standard, tuning: Tuning = Tuning()) {
        self.algorithm = algorithm
        self.proportions = proportions
        self.tuning = tuning
        self.body = Body(proportions: proportions)
    }

    /// Whether the figure climbs on a gradient (rise over run, uphill positive; a wall is any very large one or
    /// infinity): from walkClimbDeg up or down.
    public func climbs(_ gradient: Double) -> Bool {
        abs(atan(gradient) / deg) >= tuning.walkClimbDeg - 1e-9
    }

    /// Strides a second at a speed on a gradient: how fast the stride position goes round. A climbing stride is
    /// four moves, one of each hand and foot.
    public func stridesPerSecond(_ speedKmh: Double, gradient: Double = 0) -> Double {
        climbs(gradient) ? Climb.stridesPerSecond(speedKmh) : Stride.stridesPerSecond(speedKmh, walkRunKmh: tuning.walkRunKmh)
    }

    /// Ground covered in one stride, along the ground, in standing heights. Climbing, it is what a hold moves by
    /// while a hand or foot is on it, the hold being passed over in stance of the stride.
    public func strideLength(_ speedKmh: Double, gradient: Double = 0) -> Double {
        if !climbs(gradient) { return Stride.strideLength(speedKmh, walkRunKmh: tuning.walkRunKmh) }
        let drawnKmh = Stride.effectiveSpeed(max(0, speedKmh), fullestBendKmh: tuning.fullestBendKmh, walkRunKmh: tuning.walkRunKmh)
        return 2 * Climb.travel / Climb.stance * Stride.movingShare(drawnKmh / 3.6)
    }

    /// The joint angles at a speed (km/h), stride position (0..1, 0 = the near foot lands) and gradient (rise
    /// over run, uphill positive; a wall is any very large one or infinity).
    public func pose(speedKmh: Double, stridePosition: Double, gradient: Double = 0) -> Pose {
        let t = tuning
        let drawnKmh = Stride.effectiveSpeed(max(0, speedKmh), fullestBendKmh: t.fullestBendKmh, walkRunKmh: t.walkRunKmh)
        let position = wrap(stridePosition)
        if climbs(gradient) {
            return Climb.pose(body: body, slopeDeg: atan(gradient) / deg, position: position, move: Stride.movingShare(drawnKmh / 3.6))
        }
        var pose = tunedPose(drawnKmh, position, t.footSlide)
        if t.footSlide != 1 && algorithm != .footPath {
            Self.keepFeetDown(&pose, tunedPose(drawnKmh, position, 1), body)
        }
        Self.standingArms(&pose, drawnKmh, t.standingArmBendDeg, body)
        Self.onSlope(&pose, gradient, drawnKmh)
        if algorithm == .flatCurves { Self.holdFlat(&pose, drawnKmh, position, gradient, t.footSlide) }
        Self.landingFlat(&pose, body, gradient)
        return pose
    }

    /// The algorithm's pose with the bend and the forward lean.
    private func tunedPose(_ drawnKmh: Double, _ position: Double, _ footSlide: Double) -> Pose {
        let t = tuning
        var pose = Algorithms.pose(algorithm, drawnKmh, position, body, footSlide)
        let g = t.bend
        if g != 1 {
            pose.lean *= g
            pose.neck *= g
            pose.shoulder = pose.shoulder.map { $0 * g }
            pose.elbow = pose.elbow.map { $0 * g }
            pose.hip = pose.hip.map { $0 * g }
            pose.knee = pose.knee.map { $0 * g }
            pose.ankle = pose.ankle.map { $0 * g }
        }
        if let maxLean = t.maxLeanDeg {
            let top = Algorithms.pose(algorithm, topKmh, 0, body, 1).lean * g
            Self.changeLean(&pose, (top > 0.01 ? pose.lean * maxLean / top : 0) - pose.lean)
        }
        return pose
    }

    /// The figure's points for a pose: one from pose(), or one set by hand.
    public func points(_ pose: Pose, gradient: Double = 0) -> FigurePoints {
        skeleton(pose, body: body, gradient: gradient)
    }

    public func pointsAt(speedKmh: Double, stridePosition: Double, gradient: Double = 0) -> FigurePoints {
        points(pose(speedKmh: speedKmh, stridePosition: stridePosition, gradient: gradient), gradient: gradient)
    }

    /// How far a foot is held by keepFeetDown, as shares of the leg's length: fully while it is no higher than
    /// the first above the ground and not at all from the second; and from not at all with the ankle under the
    /// hip to fully this far behind it.
    private static let holdLift = (0.05, 0.25), holdBehind = 0.15

    /// The foot slide on a pose whose feet follow no path of their own: a thigh turned further back (or less
    /// far) by the slide keeps its foot at the height under the hip it has with no slide, at the same angle, by
    /// the bend of its knee. So a foot stays on the ground for as long as it does with no slide, and lifts
    /// further back (or nearer). Where even a straight leg cannot reach that far back, the thigh turns back only
    /// as far as a straight leg reaches. The hold is for a foot down behind the hip: it fades out as the foot
    /// lifts and as it comes forward under the hip, so a foot in the air or in front follows the slide alone.
    private static func keepFeetDown(_ pose: inout Pose, _ unslid: Pose, _ body: Body) {
        let t = body.thigh, s = body.shank
        let low = skeleton(unslid, body: body).legs.map { min($0.ankle.y, $0.toe.y) }
        for i in 0..<2 {
            let unslidThigh = unslid.hip[i] - unslid.lean
            let unslidShank = unslidThigh - unslid.knee[i]
            let ankleX = t * sin(unslidThigh * deg) + s * sin(unslidShank * deg)
            let hold = (1 - smoothstep(holdLift.0 * (t + s), holdLift.1 * (t + s), low[i]))
                * smoothstep(0, -holdBehind * (t + s), ankleX)
            if hold == 0 { continue }
            let thigh = pose.hip[i] - pose.lean
            let footAngle = unslidShank + 90 + unslid.ankle[i]
            let ankleY = -t * cos(unslidThigh * deg) - s * cos(unslidShank * deg)
            // The shank's angle that puts the ankle at that height, turned back.
            var leg = thigh
            var shank = -acos(clamp((-ankleY - t * cos(thigh * deg)) / s, -1, 1)) / deg
            if shank > thigh {
                leg = -acos(clamp(-ankleY / (t + s), -1, 1)) / deg
                shank = leg
            }
            pose.hip[i] = lerp(pose.hip[i], leg + pose.lean, hold)
            pose.knee[i] = lerp(pose.knee[i], leg - shank, hold)
            pose.ankle[i] = lerp(pose.ankle[i], footAngle - 90 - shank, hold)
        }
    }

    /// The arms held a little away from the body when standing, so they show: the front upper arm turned a
    /// quarter of the bend forward and its elbow bent by the bend, and the back upper arm turned back until its
    /// elbow is two thirds as far behind the body as the front hand is in front of it, with the back hand in
    /// front of that elbow, half as far behind the body. It fades out as the figure starts to move.
    private static func standingArms(_ pose: inout Pose, _ speedKmh: Double, _ bendDeg: Double, _ body: Body) {
        let share = 1 - Stride.movingShare(speedKmh / 3.6)
        let still = bendDeg * share
        if still == 0 { return }
        let front = pose.shoulder[0] + 0.25 * still, frontElbow = pose.elbow[0] + still
        let ahead = body.upperArm * sin(front * deg) + body.forearm * sin((front + frontElbow) * deg)
        let behind = 2 * ahead / 3
        let back = -asin(clamp(behind / body.upperArm, -1, 1)) / deg
        let backForearm = asin(clamp(behind / 2 / body.forearm, -1, 1)) / deg
        pose.shoulder = [front, lerp(pose.shoulder[1], back, share)]
        pose.elbow = [frontElbow, lerp(pose.elbow[1], backForearm - back, share)]
    }

    /// Changes a pose's lean, keeping the legs' angle to the ground and the head as upright as before.
    private static func changeLean(_ pose: inout Pose, _ change: Double) {
        pose.lean += change
        pose.neck -= 0.5 * change
        pose.hip = [pose.hip[0] + change, pose.hip[1] + change]
    }

    /// The stride on a slope: the legs turn half way to it, each foot keeps its level-ground angle to the
    /// ground; uphill the trunk leans in and the knees drive higher, downhill the trunk is more upright.
    private static func onSlope(_ pose: inout Pose, _ gradient: Double, _ speedKmh: Double) {
        if gradient == 0 { return }
        let slope = atan(gradient) / deg
        let move = Stride.movingShare(speedKmh / 3.6)
        let up = clamp(gradient / steepest, 0, 1) * move, down = clamp(-gradient / steepest, 0, 1) * move
        let turned = 0.5 * move * slope
        changeLean(&pose, 9 * up - 6 * down)
        for i in 0..<2 {
            var thigh = pose.hip[i] - pose.lean
            let foot = thigh - pose.knee[i] + pose.ankle[i] + slope
            thigh += turned
            if thigh > 0 { thigh *= 1 + 0.3 * up + 0.1 * down }
            pose.hip[i] = thigh + pose.lean
            pose.knee[i] = pose.knee[i] * (1 + 0.2 * up) + 8 * down
            pose.ankle[i] = foot - (thigh - pose.knee[i])
        }
    }

    private struct TouchdownKey: Hashable {
        let speed: Int, gradient: Int, footSlide: Int
    }

    private static let touchdownLock = NSLock()
    nonisolated(unsafe) private static var touchdowns: [TouchdownKey: Double] = [:]

    private static func jsRound(_ x: Double) -> Int { Int(floor(x + 0.5)) }

    /// Where in its stride the near foot of the Gait curves first touches the ground.
    private static func curvesTouchdown(_ speedKmh: Double, _ gradient: Double, _ footSlide: Double) -> Double {
        let key = TouchdownKey(speed: jsRound(speedKmh * 20), gradient: jsRound(gradient * 1000), footSlide: jsRound(footSlide * 100))
        touchdownLock.lock()
        let known = touchdowns[key]
        touchdownLock.unlock()
        if let known { return known }
        var found = 0.0
        for k in 0..<90 {
            let p = -0.15 + Double(k) * 0.005
            var pose = Algorithms.curvePose(speedKmh, wrap(p), footSlide)
            onSlope(&pose, gradient, speedKmh)
            let leg = skeleton(pose, body: .standard, gradient: gradient).legs[0]
            if min(leg.ankle.y - gradient * leg.ankle.x, leg.toe.y - gradient * leg.toe.x) < 0.003 {
                found = p
                break
            }
        }
        touchdownLock.lock()
        touchdowns[key] = found
        touchdownLock.unlock()
        return found
    }

    /// Each foot held flat on the ground from its touchdown for half as long as Foot path's lies flat.
    private static func holdFlat(_ pose: inout Pose, _ speedKmh: Double, _ position: Double, _ gradient: Double, _ footSlide: Double) {
        let v = speedKmh / 3.6, move = Stride.movingShare(v)
        if move <= 0 { return }
        let hold = 0.5 * Algorithms.footPathFlatShare(v, footSlide), touch = curvesTouchdown(speedKmh, gradient, footSlide)
        let slope = atan(gradient) / deg
        for i in 0..<2 {
            var p = wrap(position + 0.5 * Double(i))
            if p > 0.75 { p -= 1 }
            let w = move * smoothstep(touch - 0.05, touch, p) * (1 - smoothstep(touch + hold, touch + hold + 0.05, p))
            let flat = slope + pose.knee[i] - (pose.hip[i] - pose.lean)
            pose.ankle[i] = lerp(pose.ankle[i], flat, w)
        }
    }

    /// As a heel nears the ground, toes raised to the slope are brought down to it.
    private static func landingFlat(_ pose: inout Pose, _ body: Body, _ gradient: Double) {
        let points = skeleton(pose, body: body, gradient: gradient)
        let slope = atan(gradient) / deg
        for i in 0..<2 {
            let leg = points.legs[i]
            let pitch = atan2(leg.toe.y - leg.ankle.y, leg.toe.x - leg.ankle.x) / deg - slope
            let heel = leg.ankle.y - gradient * leg.ankle.x
            if pitch > 0 { pose.ankle[i] -= pitch * (1 - smoothstep(0.01, 0.06, heel)) }
        }
    }
}
