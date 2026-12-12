/// Index of the side nearer the viewer in a pair of joint angles.
public let near = 0
/// Index of the side further from the viewer in a pair of joint angles.
public let far = 1

/// Level 1: the bend of each joint in degrees, 0 = standing straight with the arms hanging. A sided joint
/// is an array [near, far].
///
/// lean: trunk forward of upright. neck: head forward of the trunk's line. lift: how far the lowest foot
/// is off the ground, square to it, in standing heights. shoulder: upper arm forward of the trunk's line. elbow: forearm
/// bent up from the upper arm. hip: thigh forward of the trunk's line. knee: shank bent back from the
/// thigh. ankle: toes raised from square to the shank.
public struct Pose: Equatable {
    public var lean: Double
    public var neck: Double
    public var lift: Double
    public var shoulder: [Double]
    public var elbow: [Double]
    public var hip: [Double]
    public var knee: [Double]
    public var ankle: [Double]

    public init(lean: Double = 0, neck: Double = 0, lift: Double = 0, shoulder: [Double] = [0, 0], elbow: [Double] = [0, 0],
                hip: [Double] = [0, 0], knee: [Double] = [0, 0], ankle: [Double] = [0, 0]) {
        self.lean = lean
        self.neck = neck
        self.lift = lift
        self.shoulder = shoulder
        self.elbow = elbow
        self.hip = hip
        self.knee = knee
        self.ankle = ankle
    }

    public static func standing() -> Pose { Pose() }
}

/// A pose's parameter, for a screen that sets it by hand: the range a control should offer.
public struct JointInfo {
    public let key: String
    public let name: String
    public let sided: Bool
    public let min: Double
    public let max: Double
    public let unit: String
}

public let joints: [JointInfo] = [
    JointInfo(key: "ankle", name: "Ankle", sided: true, min: -50, max: 45, unit: "degrees"),
    JointInfo(key: "knee", name: "Knee", sided: true, min: 0, max: 150, unit: "degrees"),
    JointInfo(key: "hip", name: "Hip", sided: true, min: -45, max: 110, unit: "degrees"),
    JointInfo(key: "neck", name: "Neck", sided: false, min: -30, max: 30, unit: "degrees"),
    JointInfo(key: "shoulder", name: "Shoulder", sided: true, min: -90, max: 90, unit: "degrees"),
    JointInfo(key: "elbow", name: "Elbow", sided: true, min: 0, max: 150, unit: "degrees"),
    JointInfo(key: "lean", name: "Lean", sided: false, min: -10, max: 30, unit: "degrees"),
    JointInfo(key: "lift", name: "Lift", sided: false, min: 0, max: 0.15, unit: "heights")
]
