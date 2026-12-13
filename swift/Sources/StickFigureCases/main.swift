// Holds the Swift library to the shared case file written from the JavaScript library. A plain executable,
// so it runs with swiftc alone (test.sh) or `swift run StickFigureCases <case file>`; each check prints its
// name and the cases that differ.

import Foundation
import StickFigure

let path = CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : "plans/stick-figure/cases/figure-cases.json"
guard let data = FileManager.default.contents(atPath: path),
      let cases = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] else {
    print("cannot read \(path)")
    exit(2)
}
let tolerance = cases["tolerance"] as? Double ?? 1e-6

func number(_ x: Any?) -> Double { (x as? NSNumber)?.doubleValue ?? .nan }

// A field of the case file read as the type the check needs; a field missing or of another type is reported and
// stops the check.
func field<T>(_ o: [String: Any], _ key: String) -> T {
    guard let value = o[key] as? T else {
        print("case file: \(key) is not \(T.self)")
        exit(2)
    }
    return value
}

func tuningOf(_ t: [String: Any]) -> Tuning {
    Tuning(bend: number(t["bend"]), fullestBendKmh: number(t["fullestBendKmh"]),
           maxLeanDeg: t["maxLeanDeg"] is NSNull ? nil : number(t["maxLeanDeg"]), footSlide: number(t["footSlide"]),
           standingArmBendDeg: number(t["standingArmBendDeg"]), walkRunKmh: number(t["walkRunKmh"]),
           walkClimbDeg: number(t["walkClimbDeg"]))
}

func modelOf(_ c: [String: Any]) -> FigureModel {
    FigureModel(algorithm: Algorithm(rawValue: field(c, "algorithm"))!,
                proportions: proportionPreset(field(c, "proportions"))!.proportions,
                tuning: tuningOf(field(c, "tuning")))
}

func poseOf(_ o: [String: Any]) -> Pose {
    func pair(_ k: String) -> [Double] { (field(o, k) as [Any]).map(number) }
    return Pose(lean: number(o["lean"]), neck: number(o["neck"]), lift: number(o["lift"]), shoulder: pair("shoulder"),
                elbow: pair("elbow"), hip: pair("hip"), knee: pair("knee"), ankle: pair("ankle"))
}

// Our values as plain dictionaries and arrays, to compare with the case file's JSON.
func pt(_ p: Point) -> [String: Any] { ["x": p.x, "y": p.y] }

func poseValue(_ p: Pose) -> [String: Any] {
    ["lean": p.lean, "neck": p.neck, "lift": p.lift, "shoulder": p.shoulder, "elbow": p.elbow, "hip": p.hip, "knee": p.knee,
     "ankle": p.ankle]
}

func pointsValue(_ p: FigurePoints) -> [String: Any] {
    ["hip": pt(p.hip), "shoulder": pt(p.shoulder), "neckTop": pt(p.neckTop), "headCenter": pt(p.headCenter),
     "headRadius": p.headRadius, "headDirection": pt(p.headDirection),
     "legs": p.legs.map { ["knee": pt($0.knee), "ankle": pt($0.ankle), "toe": pt($0.toe)] },
     "arms": p.arms.map { ["elbow": pt($0.elbow), "hand": pt($0.hand)] }]
}

func drawingValue(_ d: FigureDrawing) -> [String: Any] {
    let items: [[String: Any]] = d.items.map { item in
        switch item {
        case let .stroke(layer, ink, width, points):
            return ["kind": "stroke", "layer": layer.rawValue, "ink": ink.rawValue, "width": width, "points": points.map(pt)]
        case let .circle(layer, ink, center, radius, strokeWidth):
            return ["kind": "circle", "layer": layer.rawValue, "ink": ink.rawValue, "center": pt(center), "radius": radius,
                    "strokeWidth": strokeWidth.map { $0 as Any } ?? NSNull()]
        }
    }
    return ["viewBox": ["x": d.viewBox.x, "y": d.viewBox.y, "width": d.viewBox.width, "height": d.viewBox.height],
            "farOpacity": d.farOpacity, "items": items]
}

func differences(_ expected: Any, _ actual: Any?, _ at: String = "") -> [String] {
    switch expected {
    case let e as [String: Any]:
        guard let a = actual as? [String: Any] else { return ["\(at) not an object"] }
        return e.keys.sorted().flatMap { differences(e[$0]!, a[$0], "\(at).\($0)") }
    case let e as [Any]:
        guard let a = actual as? [Any], a.count == e.count else { return ["\(at) length"] }
        return e.indices.flatMap { differences(e[$0], a[$0], "\(at)[\($0)]") }
    case is NSNull:
        return actual == nil || actual is NSNull ? [] : ["\(at): null vs \(actual!)"]
    case let e as String:
        return e == actual as? String ? [] : ["\(at): \(e) vs \(String(describing: actual))"]
    case let e as NSNumber:
        guard let a = actual as? Double else { return ["\(at): \(e) vs \(String(describing: actual))"] }
        return abs(e.doubleValue - a) <= tolerance ? [] : ["\(at): \(e) vs \(a)"]
    default:
        return ["\(at): cannot compare"]
    }
}

var failed = 0
func check(_ name: String, _ found: [String]) {
    if found.isEmpty {
        print("ok   \(name)")
    } else {
        failed += 1
        print("FAIL \(name): \(found.count) differences, first \(found.prefix(5))")
    }
}

check("bodies", (field(cases, "bodies") as [[String: Any]]).flatMap { c in
    let b = Body(proportions: proportionPreset(field(c, "preset"))!.proportions)
    return differences(c["body"]!, ["thigh": b.thigh, "shank": b.shank, "foot": b.foot, "trunk": b.trunk, "neck": b.neck,
                                    "headRadius": b.headRadius, "upperArm": b.upperArm, "forearm": b.forearm], field(c, "preset"))
})

check("stride", (field(cases, "stride") as [[String: Any]]).flatMap { c in
    let v = number(c["speedKmh"])
    let got: [String: Any] = [
        "speedKmh": v, "stepsPerMinute": Stride.stepsPerMinute(v), "stridesPerSecond": Stride.stridesPerSecond(v),
        "strideLength": Stride.strideLength(v), "stanceShare": Stride.stanceShare(v / 3.6),
        "effectiveSpeedAt12": Stride.effectiveSpeed(v, fullestBendKmh: 12), "gaitName": Stride.gaitName(v),
        "stepsPerMinuteWalkRun9": Stride.stepsPerMinute(v, walkRunKmh: 9),
        "effectiveSpeedAt12WalkRun9": Stride.effectiveSpeed(v, fullestBendKmh: 12, walkRunKmh: 9),
        "effectiveSpeedWalkRun6": Stride.effectiveSpeed(v, fullestBendKmh: 24, walkRunKmh: 6)]
    return differences(c, got, "\(v) km/h")
})

check("gaits", (field(cases, "gaits") as [[String: Any]]).flatMap { c -> [String] in
    let model = FigureModel(algorithm: .curves, proportions: proportionPreset(field(c, "proportions"))!.proportions,
                            tuning: tuningOf(field(c, "tuning")))
    let g = number(c["gradient"]), v = number(c["speedKmh"])
    let at = "\(c["proportions"]!) g \(g) at \(v) km/h"
    let climbs = (field(c, "climbs") as Bool) == model.climbs(g) ? [] : ["\(at): climbs"]
    return climbs + differences(["stridesPerSecond": c["stridesPerSecond"]!, "strideLength": c["strideLength"]!],
                                ["stridesPerSecond": model.stridesPerSecond(v, gradient: g), "strideLength": model.strideLength(v, gradient: g)], at)
})

let clockCases: [String: Any] = field(cases, "clock")
var clock = StrideClock(position: number(clockCases["start"]))
check("clock", (field(clockCases, "steps") as [[String: Any]]).flatMap { s in
    differences(s["position"]!, clock.advance(seconds: number(s["seconds"]), speedKmh: number(s["speedKmh"]), rate: number(s["rate"]),
                                              walkRunKmh: number(s["walkRunKmh"])), "clock")
})

let poses: [[String: Any]] = field(cases, "poses")
check("poses and points (\(poses.count))", poses.enumerated().flatMap { n, c -> [String] in
    let model = modelOf(c)
    let gradient = number(c["gradient"])
    let pose = model.pose(speedKmh: number(c["speedKmh"]), stridePosition: number(c["stridePosition"]), gradient: gradient)
    let found = differences(c["pose"]!, poseValue(pose), "pose")
        + differences(c["points"]!, pointsValue(model.points(pose, gradient: gradient)), "points")
    return found.isEmpty ? [] : ["case \(n) \(c["algorithm"]!) \(c["proportions"]!) \(c["speedKmh"]!) km/h at \(c["stridePosition"]!) "
        + "g \(gradient): \(found.prefix(2))"]
})

check("drawings", (field(cases, "drawings") as [[String: Any]]).flatMap { c -> [String] in
    let pc = poses[(field(c, "poseCase") as NSNumber).intValue]
    let points = modelOf(pc).points(poseOf(field(pc, "pose")), gradient: number(pc["gradient"]))
    let drawing = FigureDrawing(points: points, style: styleById(field(c, "style")), pxPerHeight: number(c["pxPerHeight"]))
    return differences(c["drawing"]!, drawingValue(drawing), field(c, "style"))
})

var animation = FigureAnimation(model: FigureModel(algorithm: .flatCurves), speedKmh: 12, restingPosition: 0.44)
_ = animation.frame(seconds: 0.5)
let heldWhilePaused = animation.stridePosition
animation.play()
_ = animation.frame(seconds: 0.1)
let moved = animation.stridePosition
animation.stop()
let expectedMove = 0.44 + 0.1 * Stride.stridesPerSecond(12)
check("animation", [
    abs(heldWhilePaused - 0.44) > 1e-12 ? "moved while paused" : nil,
    abs(moved - (expectedMove - floor(expectedMove))) > 1e-12 ? "moved \(moved)" : nil,
    abs(animation.stridePosition - 0.44) > 1e-12 ? "stop did not rest" : nil,
    animation.loopFrames(count: 6).count != 6 ? "loop frames" : nil
].compactMap { $0 })

exit(failed > 0 ? 1 : 0)
