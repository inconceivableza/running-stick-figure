/// A figure in motion. Call frame(seconds:) from the display's frame callback (a TimelineView's date, a
/// CADisplayLink) with the seconds since the last frame, and draw the points it gives through
/// FigureDrawing. While paused the figure holds its stride position, which may still be set by hand (a
/// slider); stop() goes back to the resting position.
public struct FigureAnimation {
    public var model: FigureModel
    public var speedKmh: Double
    public var gradient: Double
    /// 1 = real time, 0.5 = half speed.
    public var rate: Double = 1
    public private(set) var playing = false
    public let restingPosition: Double
    public private(set) var clock: StrideClock

    public init(model: FigureModel, speedKmh: Double, gradient: Double = 0, restingPosition: Double = 0) {
        self.model = model
        self.speedKmh = speedKmh
        self.gradient = gradient
        self.restingPosition = restingPosition
        self.clock = StrideClock(position: restingPosition)
    }

    public var stridePosition: Double {
        get { clock.position }
        set { clock.reset(position: newValue) }
    }

    public mutating func play() { playing = true }
    public mutating func pause() { playing = false }
    public mutating func stop() {
        playing = false
        clock.reset(position: restingPosition)
    }

    /// The pose shown after seconds more of the animation (none move it while paused).
    public mutating func poseAfter(seconds: Double) -> Pose {
        if playing {
            clock.reset(position: clock.position + seconds * model.stridesPerSecond(speedKmh, gradient: gradient) * rate)
        }
        return model.pose(speedKmh: speedKmh, stridePosition: clock.position, gradient: gradient)
    }

    /// The points shown after seconds more of the animation.
    public mutating func frame(seconds: Double) -> FigurePoints {
        model.points(poseAfter(seconds: seconds), gradient: gradient)
    }

    /// The points at count evenly spaced stride positions of one stride, from the current one: the frames of a
    /// looped animation lasting 1 / model.stridesPerSecond(speedKmh, gradient: gradient) seconds.
    public func loopFrames(count: Int) -> [FigurePoints] {
        let start = clock.position
        return (0..<count).map { model.pointsAt(speedKmh: speedKmh, stridePosition: start + Double($0) / Double(count), gradient: gradient) }
    }
}
