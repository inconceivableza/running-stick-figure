#!/bin/bash
# Builds the Swift library as a module with swiftc alone (no package resolution) and runs the case check
# against cases/figure-cases.json. On a Mac `swift run StickFigureCases ../cases/figure-cases.json` does the same.

die() { echo "test.sh: $*" >&2; exit 1; }

HERE="$(cd "$(dirname "$0")" && pwd)" || die "cannot find the script's folder"
SWIFTC="${SWIFTC:-$(command -v swiftc || echo /opt/swift/usr/bin/swiftc)}"
[ -x "$SWIFTC" ] || die "no swiftc (set SWIFTC)"
OUT="${OUT:-$(mktemp -d)}" || die "no folder for the build"

"$SWIFTC" -O -module-name StickFigure -emit-module -emit-module-path "$OUT/StickFigure.swiftmodule" \
  -emit-library -static -o "$OUT/libStickFigure.a" -parse-as-library "$HERE"/Sources/StickFigure/*.swift \
  || die "library build failed"
"$SWIFTC" -O -I "$OUT" -L "$OUT" -lStickFigure -o "$OUT/StickFigureCases" "$HERE/Sources/StickFigureCases/main.swift" \
  || die "case check build failed"
"$OUT/StickFigureCases" "$HERE/../cases/figure-cases.json" || die "cases failed"
