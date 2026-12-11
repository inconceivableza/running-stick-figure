#!/bin/bash
# Compiles the Kotlin library and its case test with the Kotlin compiler alone (no Gradle project), and
# runs the test against cases/figure-cases.json. KOTLIN_LIB is a folder holding the compiler's jars and
# kotlinx-serialization-json (default: Gradle's own lib folder, which has both).

die() { echo "test.sh: $*" >&2; exit 1; }

HERE="$(cd "$(dirname "$0")" && pwd)" || die "cannot find the script's folder"
L="${KOTLIN_LIB:-/opt/gradle/lib}"
KV="${KOTLIN_VERSION:-1.9.24}"
COMPILER="$L/kotlin-compiler-embeddable-$KV.jar:$L/kotlin-stdlib-$KV.jar:$L/kotlin-script-runtime-$KV.jar:$L/kotlin-reflect-$KV.jar:$L/kotlin-daemon-embeddable-$KV.jar:$(ls "$L"/trove4j-*.jar | head -1):$(ls "$L"/annotations-*.jar | head -1)"
JSON="$(ls "$L"/kotlinx-serialization-json-jvm-*.jar | head -1):$(ls "$L"/kotlinx-serialization-core-jvm-*.jar | head -1)"
[ -f "$L/kotlin-compiler-embeddable-$KV.jar" ] || die "no Kotlin compiler $KV in $L"
OUT="${OUT:-$(mktemp -d)}" || die "no folder for the classes"

java -Xmx700m -cp "$COMPILER" org.jetbrains.kotlin.cli.jvm.K2JVMCompiler -no-stdlib -no-reflect \
  -cp "$L/kotlin-stdlib-$KV.jar:$JSON" -d "$OUT" \
  "$HERE"/src/main/kotlin/fit/livepace/stickfigure/*.kt "$HERE"/src/test/kotlin/fit/livepace/stickfigure/*.kt \
  || die "compile failed"
java -cp "$OUT:$L/kotlin-stdlib-$KV.jar:$JSON" fit.livepace.stickfigure.FigureCasesTestKt "$HERE/../cases/figure-cases.json" \
  || die "cases failed"
