#!/bin/sh
# Builds the release files into dist/. Usage: build.sh 0.1.0
set -eu
cd "$(dirname "$0")"
mkdir -p dist
for arch in amd64 arm64; do
  CGO_ENABLED=0 GOOS=linux GOARCH=$arch go build -trimpath -ldflags "-s -w -X main.version=$1" -o "dist/cmdreel-linux-$arch" .
done
cd dist && sha256sum cmdreel-linux-* > SHA256SUMS
