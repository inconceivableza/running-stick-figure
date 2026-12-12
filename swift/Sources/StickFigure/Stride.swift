import Foundation

/// The runner the speeds are scaled to, in metres.
public let heightM = 1.75
/// The speed of the fullest bend, in km/h.
public let topKmh = 24.0
/// About where walking becomes running, in km/h.
public let changeKmh = 7.5

/// Stride timing: how fast the legs turn over at a speed.
public enum Stride {
    /// 0 = walking, 1 = running (v in m/s).
    public static func runShare(_ v: Double) -> Double { smoothstep(1.9, 2.4, v) }

    /// 0 = standing, 1 = moving (v in m/s).
    public static func movingShare(_ v: Double) -> Double { smoothstep(0, 0.8, v) }

    /// A walk's steps a minute, changing to a run's where walking becomes running (walkRunKmh).
    public static func stepsPerMinute(_ speedKmh: Double, walkRunKmh: Double = changeKmh) -> Double {
        let v = speedKmh / 3.6
        return lerp(60 + 40 * v, 148 + 7 * v, runShare(v * changeKmh / (walkRunKmh > 0 ? walkRunKmh : changeKmh)))
    }

    /// Strides (two steps) a second: how fast the stride position goes round.
    public static func stridesPerSecond(_ speedKmh: Double, walkRunKmh: Double = changeKmh) -> Double {
        stepsPerMinute(speedKmh, walkRunKmh: walkRunKmh) / 120
    }

    /// Ground covered in one stride, in standing heights.
    public static func strideLength(_ speedKmh: Double, walkRunKmh: Double = changeKmh) -> Double {
        speedKmh / 3.6 / heightM / stridesPerSecond(speedKmh, walkRunKmh: walkRunKmh)
    }

    public static func walkStance(_ v: Double) -> Double { clamp(0.68 - 0.045 * v, 0.5, 0.7) }

    public static func runStance(_ v: Double) -> Double {
        let vr = max(v, 1.5)
        let contactS = 0.8 * 0.915 / pow(vr, 0.87)
        return clamp(contactS * (148 + 7 * vr) / 120, 0.2, 0.5)
    }

    /// The share of a stride for which one foot is on the ground (v in m/s).
    public static func stanceShare(_ v: Double) -> Double { lerp(walkStance(v), runStance(v), runShare(v)) }

    /// The speed drawn for a speed: walking speeds are stretched so that walkRunKmh is drawn as changeKmh, where
    /// the algorithms change from walking to running, and running speeds so that fullestBendKmh is drawn as
    /// topKmh (a fullestBendKmh of 0, or of topKmh or more, stretches nothing beyond the walk).
    public static func effectiveSpeed(_ speedKmh: Double, fullestBendKmh: Double, walkRunKmh: Double = changeKmh) -> Double {
        let walkRun = walkRunKmh > 0 ? walkRunKmh : changeKmh
        if speedKmh <= walkRun { return speedKmh * changeKmh / walkRun }
        let stretched = fullestBendKmh > 0 && fullestBendKmh < topKmh
        let fullest = max(stretched ? fullestBendKmh : topKmh, walkRun + 0.5)
        let drawn = changeKmh + (speedKmh - walkRun) * (topKmh - changeKmh) / (fullest - walkRun)
        return stretched ? min(topKmh, drawn) : drawn
    }

    public static func gaitName(_ speedKmh: Double) -> String {
        switch speedKmh {
        case ..<0.5: return "Standing"
        case ..<7: return "Walk"
        case ..<10: return "Jog"
        case ..<15: return "Run"
        case ..<19.5: return "Fast run"
        default: return "Sprint"
        }
    }
}

/// The stride position of an animation: advance it by each frame's elapsed time at the speed shown.
/// Position 0 is the near foot landing; the far foot lands at 0.5.
public struct StrideClock {
    public private(set) var position: Double

    public init(position: Double = 0) {
        self.position = wrap(position)
    }

    /// Moves on by seconds at a speed (rate 0.5 plays at half speed) and gives the new position.
    @discardableResult
    public mutating func advance(seconds: Double, speedKmh: Double, rate: Double = 1, walkRunKmh: Double = changeKmh) -> Double {
        position = wrap(position + seconds * Stride.stridesPerSecond(speedKmh, walkRunKmh: walkRunKmh) * rate)
        return position
    }

    public mutating func reset(position: Double = 0) {
        self.position = wrap(position)
    }
}
