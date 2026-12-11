import Foundation

/// Level 2: the algorithms that give a pose for a speed and a stride position, on level ground.
public enum Algorithm: String, CaseIterable {
    case eased
    case keys
    case curves
    case flatCurves = "flatcurves"
    case footPath = "footpath"

    public var id: String { rawValue }

    public var name: String {
        switch self {
        case .eased: return "Eased bend"
        case .keys: return "Key poses"
        case .curves: return "Gait curves"
        case .flatCurves: return "Curves, flat foot"
        case .footPath: return "Foot path"
        }
    }

    public var note: String {
        switch self {
        case .eased:
            return "One stride shape, with every joint's bend rising quickly at low speeds and levelling off towards a sprint."
        case .keys:
            return "A walk, a jog, a run and a sprint, each set by hand as eight poses, blended by speed."
        case .curves:
            return "Each joint follows a curve of its own shaped on measured strides. Walking and running are different strides, "
                + "changing over near 7.5 km/h."
        case .flatCurves:
            return "Gait curves, with each foot held flat on the ground after it lands for about half as long as Foot path holds it."
        case .footPath:
            return "The feet are placed first: still on the ground while down, lifted higher behind as the speed rises. "
                + "Hips and knees follow."
        }
    }
}

struct LegAngles {
    let thigh: Double
    let knee: Double
    let ankle: Double
}

struct ArmAngles {
    let shoulder: Double
    let elbow: Double
}

enum Algorithms {

    /// A thigh behind (negative) goes further back by footSlide, so the foot slides further back before it lifts.
    private static func slid(_ leg: LegAngles, _ footSlide: Double) -> LegAngles {
        leg.thigh < 0 ? LegAngles(thigh: leg.thigh * footSlide, knee: leg.knee, ankle: leg.ankle) : leg
    }

    /// The far side does what the near side does, half a stride later.
    private static func buildPose(_ position: Double, lean: Double, neck: Double, lift: Double,
                                  leg: (Double) -> LegAngles, arm: (Double) -> ArmAngles) -> Pose {
        let p0 = wrap(position), p1 = wrap(position + 0.5)
        let l0 = leg(p0), l1 = leg(p1), a0 = arm(p0), a1 = arm(p1)
        return Pose(lean: lean, neck: neck, lift: max(0, lift),
                    shoulder: [a0.shoulder, a1.shoulder],
                    elbow: [max(0, a0.elbow), max(0, a1.elbow)],
                    hip: [l0.thigh + lean, l1.thigh + lean],
                    knee: [max(0, l0.knee), max(0, l1.knee)],
                    ankle: [l0.ankle, l1.ankle])
    }

    // MARK: Eased bend

    private static func easedPose(_ speedKmh: Double, _ position: Double, _ footSlide: Double) -> Pose {
        let b = clamp(pow(max(speedKmh, 0) / topKmh, 0.6), 0, 1.1)
        let leg = { (p: Double) -> LegAngles in
            let kick = (1 + wave(p - 0.66)) / 2
            let ankle = b * (-6 + 12 * wave(2 * (p - 0.12)) + 10 * wave(p - 0.05))
            return slid(LegAngles(thigh: b * (14 + 46 * wave(p - 0.86)), knee: b * (20 + 105 * kick * kick), ankle: ankle), footSlide)
        }
        let arm = { (p: Double) in ArmAngles(shoulder: b * (-6 + 50 * wave(p - 0.36)), elbow: b * (92 + 16 * wave(p - 0.36))) }
        let lean = 16 * b
        let lift = 0.045 * smoothstep(7, 20, speedKmh) * max(0, wave(2 * (position - 0.43)))
        return buildPose(position, lean: lean, neck: -0.5 * lean, lift: lift, leg: leg, arm: arm)
    }

    // MARK: Key poses

    private struct Gait {
        let kmh: Double, lean: Double, neck: Double
        let thigh: [Double], knee: [Double], ankle: [Double], shoulder: [Double], elbow: [Double], lift: [Double]
    }

    private static let gaits: [Gait] = [
        Gait(kmh: 0, lean: 0, neck: 0, thigh: Array(repeating: 0, count: 8), knee: Array(repeating: 0, count: 8),
             ankle: Array(repeating: 0, count: 8), shoulder: Array(repeating: 0, count: 8), elbow: Array(repeating: 0, count: 8),
             lift: Array(repeating: 0, count: 4)),
        Gait(kmh: 5, lean: 3, neck: -2,
             thigh: [24, 14, 0, -12, -20, -12, 10, 26], knee: [5, 18, 10, 5, 12, 42, 62, 28],
             ankle: [0, 4, 10, 12, 0, -18, -5, 3], shoulder: [-22, -16, -4, 10, 18, 12, -2, -16],
             elbow: [12, 10, 12, 20, 28, 24, 16, 12], lift: [0, 0, 0, 0]),
        Gait(kmh: 8.5, lean: 6, neck: -3,
             thigh: [24, 10, -6, -18, -20, -4, 18, 28], knee: [15, 36, 28, 18, 45, 78, 70, 32],
             ankle: [3, 24, 10, -15, -20, -10, 0, 5], shoulder: [-32, -22, -5, 12, 20, 12, -6, -24],
             elbow: [78, 80, 85, 92, 95, 90, 84, 78], lift: [0, 0, 0, 0.01]),
        Gait(kmh: 13, lean: 9, neck: -4,
             thigh: [28, 8, -14, -26, -18, 8, 32, 38], knee: [18, 42, 26, 22, 70, 100, 84, 40],
             ankle: [5, 26, 8, -22, -18, -8, 0, 6], shoulder: [-42, -30, -8, 16, 28, 18, -6, -30],
             elbow: [80, 84, 90, 98, 102, 96, 88, 80], lift: [0, 0, 0.004, 0.028]),
        Gait(kmh: 22, lean: 14, neck: -7,
             thigh: [30, 2, -24, -30, -8, 30, 58, 56], knee: [22, 40, 18, 45, 105, 128, 95, 50],
             ankle: [-2, 20, -20, -28, -15, -5, 0, 0], shoulder: [-60, -40, -5, 30, 48, 32, -5, -42],
             elbow: [72, 80, 95, 108, 112, 102, 88, 74], lift: [0, 0, 0.03, 0.05])
    ]

    private static func keyPose(_ speedKmh: Double, _ position: Double, _ footSlide: Double) -> Pose {
        var i = 0
        while i < gaits.count - 2 && speedKmh > gaits[i + 1].kmh { i += 1 }
        let g0 = gaits[i], g1 = gaits[i + 1]
        let t = clamp((speedKmh - g0.kmh) / (g1.kmh - g0.kmh), 0, 1)
        func mix(_ keys: (Gait) -> [Double], _ p: Double) -> Double { lerp(throughKeys(keys(g0), p), throughKeys(keys(g1), p), t) }
        let leg = { (p: Double) in
            slid(LegAngles(thigh: mix({ $0.thigh }, p), knee: mix({ $0.knee }, p), ankle: mix({ $0.ankle }, p)), footSlide)
        }
        let arm = { (p: Double) in ArmAngles(shoulder: mix({ $0.shoulder }, p), elbow: mix({ $0.elbow }, p)) }
        return buildPose(position, lean: lerp(g0.lean, g1.lean, t), neck: lerp(g0.neck, g1.neck, t),
                         lift: mix({ $0.lift }, position * 2), leg: leg, arm: arm)
    }

    // MARK: Gait curves

    static func leanFor(_ v: Double) -> Double {
        Stride.movingShare(v) * lerp(1 + 2 * min(v, 2.4), 5 + 1.6 * (max(v, 1.9) - 2), Stride.runShare(v))
    }

    /// The arm swings against its own side's leg: furthest back as that foot lands.
    private static func armCurves(_ v: Double) -> (Double) -> ArmAngles {
        let run = Stride.runShare(v), move = Stride.movingShare(v)
        let vw = min(v, 2.4), vr = max(v, 1.9) - 2
        let back = move * lerp(-(6 + 12 * vw), -(28 + 6 * vr), run)
        let fwd = move * lerp(12 * vw - 2, 8 + 7 * vr, run)
        let bentBack = move * lerp(6 + 5 * vw, 78 - 3 * vr, run)
        let bentFwd = move * lerp(14 + 14 * vw, 88 + 4 * vr, run)
        return { p in
            ArmAngles(shoulder: throughTurns([(0.02, back), (0.52, fwd)], p), elbow: throughTurns([(0.02, bentBack), (0.52, bentFwd)], p))
        }
    }

    private static func slidRunStance(_ v: Double, _ footSlide: Double) -> Double {
        let d = Stride.runStance(v)
        return footSlide == 1 ? d : clamp(d * footSlide, 0.1, 0.6)
    }

    static func curvePose(_ speedKmh: Double, _ position: Double, _ footSlide: Double) -> Pose {
        let v = speedKmh / 3.6
        let run = Stride.runShare(v), move = Stride.movingShare(v)
        let vw = min(v, 2.4), vr = max(v, 1.9) - 2, d = slidRunStance(v, footSlide)
        let walkThigh: [(Double, Double)] = [(0.52, -(6 + 9 * vw) * footSlide), (0.87, 14 + 9 * vw)]
        let walkKnee: [(Double, Double)] = [(0.13, 8 + 7 * vw), (0.40, 4), (0.73, 56 + 9 * vw), (0.97, 3)]
        let walkAnkle: [(Double, Double)] = [(0.08, -5), (0.46, 11), (0.63, -(12 + 5 * vw)), (0.73, 3)]
        let runThigh: [(Double, Double)] = [(d + 0.04, -(16 + 2.6 * vr) * footSlide), (d + 0.72 * (1 - d), min(66, 22 + 6.5 * vr))]
        let runKnee: [(Double, Double)] = [(0.4 * d, 38 + vr), (0.95 * d, 14 + vr), (d + 0.47 * (1 - d), min(135, 72 + 11 * vr)),
                                           (0.97, 12 + 1.5 * vr)]
        let runAnkle: [(Double, Double)] = [(0, 8 - 2.5 * vr), (0.5 * d, 22 + 0.8 * vr), (d + 0.02, -(16 + 2.5 * vr)),
                                            (d + 0.5 * (1 - d), 3)]
        func mix(_ walk: [(Double, Double)], _ running: [(Double, Double)], _ p: Double) -> Double {
            move * lerp(throughTurns(walk, p), throughTurns(running, p), run)
        }
        let leg = { (p: Double) in
            LegAngles(thigh: mix(walkThigh, runThigh, p), knee: mix(walkKnee, runKnee, p), ankle: mix(walkAnkle, runAnkle, p))
        }

        // Both feet are off the ground between one foot leaving and the other landing.
        var lift = 0.0
        let inStep = wrap(position * 2) / 2
        if run > 0 && d < 0.5 && inStep > d {
            let flightS = (0.5 - d) / Stride.stridesPerSecond(speedKmh)
            let s = (inStep - d) / (0.5 - d)
            lift = run * 2.5 * (9.81 * flightS * flightS / 8 / heightM) * 4 * s * (1 - s)
        }
        let lean = leanFor(v)
        return buildPose(position, lean: lean, neck: -0.5 * lean, lift: lift, leg: leg, arm: armCurves(v))
    }

    // MARK: Foot path

    /// The share of a foot's stance for which Foot path keeps its heel down.
    static func heelDownShare(_ v: Double) -> Double {
        lerp(0.58, lerp(0.5, 0.3, smoothstep(2.4, 6.2, v)), Stride.runShare(v))
    }

    static func footPathStance(_ v: Double, _ footSlide: Double) -> Double {
        let d = Stride.stanceShare(v)
        return footSlide == 1 ? d : clamp(d * footSlide, 0.1, 0.85)
    }

    /// The share of the stride for which Foot path's foot lies flat.
    static func footPathFlatShare(_ v: Double, _ footSlide: Double) -> Double {
        let h = heelDownShare(v)
        return footPathStance(v, footSlide) * (h + 0.25 * (1 - h))
    }

    /// How far behind the hip a foot may leave the ground, as a share of the leg's reach.
    private static let maxBack = 0.8

    private struct FootPathShape {
        let d: Double, foot: Double, covered: Double, landPitch: Double, leavePitch: Double, heelOff: Double
        let midPitch: Double, peak: Double, landX: Double, leaveX: Double, leaveY: Double

        /// The ankle's place and the foot's pitch (toes down positive) at a position of that leg's stride.
        func footAt(_ p: Double) -> (x: Double, y: Double, pitch: Double) {
            if p < d {
                let s = p / d, heelX = landX - covered * s
                let pitch: Double
                if s < 0.14 {
                    pitch = landPitch * (1 - smoothstep(0, 0.14, s))
                } else {
                    let up = smoothstep(heelOff, 1, s)
                    pitch = leavePitch * up * up
                }
                if pitch <= 0 { return (heelX, 0, pitch) }
                return (heelX + foot - foot * cos(pitch * deg), foot * sin(pitch * deg), pitch)
            }
            let u = (p - d) / (1 - d)
            let m = -0.5 * covered * (1 - d) / d
            let u2 = u * u, u3 = u2 * u
            let fromLeave = (2 * u3 - 3 * u2 + 1) * leaveX + (u3 - 2 * u2 + u) * m
            let x = fromLeave + (3 * u2 - 2 * u3) * landX + (u3 - u2) * m
            let rise = pow(sin(Double.pi * pow(u, 0.8)), 1.3)
            let y = leaveY * (1 - u) * (1 - u) + max(0, peak - leaveY * 0.34) * rise
            let pitch = u < 0.5 ? lerp(leavePitch, midPitch, smoothstep(0, 0.5, u)) : lerp(midPitch, landPitch, smoothstep(0.5, 1, u))
            return (x, y, pitch)
        }
    }

    private static func footPathPose(_ speedKmh: Double, _ position: Double, _ body: Body, _ footSlide: Double) -> Pose {
        let tl = body.thigh, sl = body.shank, legLength = tl + sl
        let v = speedKmh / 3.6
        let run = Stride.runShare(v), move = Stride.movingShare(v)
        let fast = smoothstep(2.4, 6.2, v)
        let foot = body.foot
        let reach = legLength * (1 - 0.003 * move)
        let perStance = v / heightM / Stride.stridesPerSecond(speedKmh)
        let coveredUnslid = perStance * Stride.stanceShare(v)
        let landX = min(coveredUnslid * lerp(0.33, 0.24, run), reach * 0.6)
        var d = footPathStance(v, footSlide)
        let longest = max(coveredUnslid, landX + maxBack * reach)
        if perStance * d > longest { d = longest / perStance }
        let covered = perStance * d
        let leavePitch = move * lerp(50, lerp(64, 72, fast), run)
        let shape = FootPathShape(
            d: d, foot: foot, covered: covered, landPitch: move * lerp(-18, lerp(-10, 0, fast), run), leavePitch: leavePitch,
            heelOff: heelDownShare(v), midPitch: move * lerp(8, 25, run),
            peak: move * lerp(0.085 + 0.01 * v, 0.15 + 0.036 * (max(v, 1.9) - 2), run),
            landX: landX, leaveX: landX - covered + foot - foot * cos(leavePitch * deg), leaveY: foot * sin(leavePitch * deg))

        func bounce(_ p: Double) -> Double {
            let walkBounce = 0.015 * wave(2 * (p - 0.29))
            let runBounce = -lerp(0.016, 0.024, fast) * wave(2 * (p - 0.4 * d))
            return move * lerp(walkBounce, runBounce, run)
        }

        var hipBase = legLength * (1 - 0.012 * move)
        hipBase = min(hipBase, sqrt(reach * reach - landX * landX) - bounce(0))
        let back = min(abs(shape.leaveX), reach * 0.95)
        hipBase = min(hipBase, shape.leaveY + sqrt(reach * reach - back * back) - bounce(d))

        let hipY = hipBase + bounce(position)
        var lowest = Double.infinity
        let leg = { (p: Double) -> LegAngles in
            let f = shape.footAt(p)
            lowest = min(lowest, min(f.y, f.y - foot * sin(f.pitch * deg)))
            let dx = f.x, dy = f.y - hipY
            let r = clamp(sqrt(dx * dx + dy * dy), abs(tl - sl) + 0.02, reach)
            let toFoot = atan2(dx, -dy) / deg
            let atHip = acos(clamp((tl * tl + r * r - sl * sl) / (2 * tl * r), -1, 1)) / deg
            let atKnee = acos(clamp((tl * tl + sl * sl - r * r) / (2 * tl * sl), -1, 1)) / deg
            let thigh = toFoot + atHip, knee = 180 - atKnee
            return LegAngles(thigh: thigh, knee: knee, ankle: -f.pitch - (thigh - knee))
        }
        let lean = leanFor(v)
        var pose = buildPose(position, lean: lean, neck: -0.5 * lean, lift: 0, leg: leg, arm: armCurves(v))
        pose.lift = max(0, lowest)
        return pose
    }

    /// An algorithm's pose on level ground, before the tuning's bend and lean.
    static func pose(_ algorithm: Algorithm, _ speedKmh: Double, _ position: Double, _ body: Body, _ footSlide: Double) -> Pose {
        switch algorithm {
        case .eased: return easedPose(speedKmh, position, footSlide)
        case .keys: return keyPose(speedKmh, position, footSlide)
        case .footPath: return footPathPose(speedKmh, position, body, footSlide)
        case .curves, .flatCurves: return curvePose(speedKmh, position, footSlide)
        }
    }
}
