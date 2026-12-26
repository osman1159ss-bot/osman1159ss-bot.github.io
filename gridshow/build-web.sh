#!/bin/sh
# Builds the playground into dist/web/.
set -eu
cd "$(dirname "$0")"
mkdir -p dist/web
GOOS=js GOARCH=wasm go build -trimpath -ldflags '-s -w' -o dist/web/gridshow.wasm ./web
cp "$(go env GOROOT)/lib/wasm/wasm_exec.js" web/index.html dist/web/
