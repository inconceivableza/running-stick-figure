/// Segment lengths on any common scale (the presets use percent of the height). The head is given by its
/// height (diameter). Head, neck, trunk, thigh and shank together make the standing height.
public struct Proportions: Equatable, Codable {
    public var head: Double
    public var neck: Double
    public var upperArm: Double
    public var forearm: Double
    public var trunk: Double
    public var thigh: Double
    public var shank: Double
    public var foot: Double

    public init(head: Double, neck: Double, upperArm: Double, forearm: Double, trunk: Double, thigh: Double, shank: Double,
                foot: Double) {
        self.head = head
        self.neck = neck
        self.upperArm = upperArm
        self.forearm = forearm
        self.trunk = trunk
        self.thigh = thigh
        self.shank = shank
        self.foot = foot
    }

    public static let standard = Proportions(head: 17, neck: 3.5, upperArm: 17, forearm: 17.5, trunk: 30, thigh: 24.5, shank: 24.5,
                                             foot: 11.5)
}

public struct ProportionPreset {
    public let id: String
    public let name: String
    public let note: String
    public let proportions: Proportions
}

public let proportionPresets: [ProportionPreset] = [
    ProportionPreset(id: "standard", name: "Standard", note: "About seven heads tall, legs half the height.",
                     proportions: .standard),
    ProportionPreset(id: "athletic", name: "Athletic", note: "A small head, long legs and a longer reach: a runner's build.",
                     proportions: Proportions(head: 14, neck: 4, upperArm: 18, forearm: 17, trunk: 29, thigh: 26.5, shank: 27, foot: 11)),
    ProportionPreset(id: "classical", name: "Eight heads", note: "The classical figure drawing canon: a head an eighth of the height.",
                     proportions: Proportions(head: 12.5, neck: 3, upperArm: 19, forearm: 16, trunk: 31, thigh: 25, shank: 25, foot: 13)),
    ProportionPreset(id: "icon", name: "Icon", note: "A large head and short limbs, so the figure reads at text size.",
                     proportions: Proportions(head: 26, neck: 2, upperArm: 15, forearm: 15, trunk: 27, thigh: 22, shank: 22, foot: 13)),
    ProportionPreset(id: "human", name: "Human", note: "A longer neck and long arms, the hands reaching to mid-thigh.",
                     proportions: Proportions(head: 18.5, neck: 5, upperArm: 20, forearm: 19.5, trunk: 29.5, thigh: 24.5, shank: 24.5,
                                              foot: 10.5))
]

public func proportionPreset(_ id: String) -> ProportionPreset? {
    proportionPresets.first { $0.id == id }
}

/// Segment lengths as fractions of the standing height.
public struct Body: Equatable {
    public let thigh: Double
    public let shank: Double
    public let foot: Double
    public let trunk: Double
    public let neck: Double
    public let headRadius: Double
    public let upperArm: Double
    public let forearm: Double

    public init(proportions p: Proportions) {
        let height = p.head + p.neck + p.trunk + p.thigh + p.shank
        let k = height > 0 ? 1 / height : 1
        thigh = p.thigh * k
        shank = p.shank * k
        foot = p.foot * k
        trunk = p.trunk * k
        neck = p.neck * k
        headRadius = p.head * k / 2
        upperArm = p.upperArm * k
        forearm = p.forearm * k
    }

    public static let standard = Body(proportions: .standard)
}
