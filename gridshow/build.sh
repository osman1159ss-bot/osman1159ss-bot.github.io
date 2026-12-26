#!/bin/sh
# Builds the release files into dist/. Usage: build.sh 0.1.0
set -eu
cd "$(dirname "$0")"
mkdir -p dist
for target in linux/amd64 linux/arm64 darwin/amd64 darwin/arm64 windows/amd64 windows/arm64; do
  os=${target%/*} arch=${target#*/} ext=
  [ "$os" != windows ] || ext=.exe
  CGO_ENABLED=0 GOOS=$os GOARCH=$arch go build -trimpath -ldflags "-s -w -X main.version=$1" -o "dist/gridshow-$os-$arch$ext" .
done
cd dist
if command -v sha256sum >/dev/null; then sha256sum gridshow-*; else shasum -a 256 gridshow-*; fi > SHA256SUMS
