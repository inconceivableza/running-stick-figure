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

    public static func stepsPerMinute(_ speedKmh: Double) -> Double {
        let v = speedKmh / 3.6
        return lerp(60 + 40 * v, 148 + 7 * v, runShare(v))
    }

    /// Strides (two steps) a second: how fast the stride position goes round.
    public static func stridesPerSecond(_ speedKmh: Double) -> Double { stepsPerMinute(speedKmh) / 120 }

    /// Ground covered in one stride, in standing heights.
    public static func strideLength(_ speedKmh: Double) -> Double { speedKmh / 3.6 / heightM / stridesPerSecond(speedKmh) }

    public static func walkStance(_ v: Double) -> Double { clamp(0.68 - 0.045 * v, 0.5, 0.7) }

    public static func runStance(_ v: Double) -> Double {
        let vr = max(v, 1.5)
        let contactS = 0.8 * 0.915 / pow(vr, 0.87)
        return clamp(contactS * (148 + 7 * vr) / 120, 0.2, 0.5)
    }

    /// The share of a stride for which one foot is on the ground (v in m/s).
    public static func stanceShare(_ v: Double) -> Double { lerp(walkStance(v), runStance(v), runShare(v)) }

    /// The speed drawn for a speed, so that fullestBendKmh is drawn as topKmh; walking is left as it is.
    public static func effectiveSpeed(_ speedKmh: Double, fullestBendKmh: Double) -> Double {
        if fullestBendKmh == 0 || fullestBendKmh >= topKmh || speedKmh <= changeKmh { return speedKmh }
        return min(topKmh, changeKmh + (speedKmh - changeKmh) * (topKmh - changeKmh) / (fullestBendKmh - changeKmh))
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
    public mutating func advance(seconds: Double, speedKmh: Double, rate: Double = 1) -> Double {
        position = wrap(position + seconds * Stride.stridesPerSecond(speedKmh) * rate)
        return position
    }

    public mutating func reset(position: Double = 0) {
        self.position = wrap(position)
    }
}
