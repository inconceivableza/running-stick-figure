#!/bin/bash
# Type-checks the library and bundles it: dist/stickfigure.js for a page (the global StickFigure, which
# works from a file:// page, where modules do not load) and dist/stickfigure.cjs for Node (the case writer
# and the tests). TOOLS is a node_modules/.bin holding tsc and esbuild (default: the repo's web app's).

die() { echo "build.sh: $*" >&2; exit 1; }

HERE="$(cd "$(dirname "$0")" && pwd)" || die "cannot find the script's folder"
TOOLS="${TOOLS:-$HERE/../../../web/node_modules/.bin}"
[ -x "$TOOLS/tsc" ] || die "no tsc in $TOOLS (set TOOLS to a node_modules/.bin with typescript and esbuild)"
[ -x "$TOOLS/esbuild" ] || die "no esbuild in $TOOLS"

"$TOOLS/tsc" -p "$HERE/tsconfig.json" || die "type check failed"
"$TOOLS/esbuild" "$HERE/src/index.ts" --bundle --format=iife --global-name=StickFigure --target=es2019 \
  --outfile="$HERE/dist/stickfigure.js" --log-level=warning || die "page bundle failed"
"$TOOLS/esbuild" "$HERE/src/index.ts" --bundle --format=cjs --platform=node --target=es2019 \
  --outfile="$HERE/dist/stickfigure.cjs" --log-level=warning || die "node bundle failed"
echo "built dist/stickfigure.js and dist/stickfigure.cjs"
