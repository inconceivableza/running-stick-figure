// swift-tools-version:5.9
import PackageDescription

let package = Package(
    name: "StickFigure",
    platforms: [.iOS(.v15), .macOS(.v12)],
    products: [.library(name: "StickFigure", targets: ["StickFigure"])],
    targets: [
        .target(name: "StickFigure"),
        .executableTarget(name: "StickFigureCases", dependencies: ["StickFigure"])
    ]
)
