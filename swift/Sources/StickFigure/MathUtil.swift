import Foundation

let deg = Double.pi / 180

func clamp(_ x: Double, _ low: Double, _ high: Double) -> Double {
    x < low ? low : x > high ? high : x
}

func lerp(_ a: Double, _ b: Double, _ t: Double) -> Double {
    a + (b - a) * t
}

func smoothstep(_ edge0: Double, _ edge1: Double, _ x: Double) -> Double {
    let t = clamp((x - edge0) / (edge1 - edge0), 0, 1)
    return t * t * (3 - 2 * t)
}

/// x wrapped into [0, 1).
func wrap(_ x: Double) -> Double {
    x - floor(x)
}

/// One cosine cycle per unit of x.
func wave(_ x: Double) -> Double {
    cos(2 * Double.pi * x)
}

/// A periodic curve through turning points (position, value), eased between them by half cosines.
func throughTurns(_ turns: [(Double, Double)], _ position: Double) -> Double {
    let points = turns.map { (wrap($0.0), $0.1) }.sorted { $0.0 < $1.0 }
    let n = points.count
    var p = wrap(position)
    if p < points[0].0 { p += 1 }
    for i in 0..<n {
        let a = points[i]
        let b = points[(i + 1) % n]
        let end = b.0 + (i == n - 1 ? 1 : 0)
        if p <= end {
            let s = end > a.0 ? (p - a.0) / (end - a.0) : 0
            return a.1 + (b.1 - a.1) * (1 - cos(Double.pi * s)) / 2
        }
    }
    return points[0].1
}

/// A periodic smooth curve through evenly spaced keys (Catmull-Rom).
func throughKeys(_ keys: [Double], _ position: Double) -> Double {
    let n = keys.count
    let x = wrap(position) * Double(n)
    let i = Int(floor(x)) % n
    let t = x - floor(x)
    let p0 = keys[(i + n - 1) % n], p1 = keys[i], p2 = keys[(i + 1) % n], p3 = keys[(i + 2) % n]
    let linear = 2 * p1 + (p2 - p0) * t
    let square = (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t
    let cube = (3 * p1 - p0 - 3 * p2 + p3) * t * t * t
    return 0.5 * (linear + square + cube)
}
