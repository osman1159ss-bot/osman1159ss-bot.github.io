#!/bin/sh
# Installs gridshow into ~/.local/bin (or $GRIDSHOW_BIN). Usage: install.sh [version]
set -eu
repo=${GRIDSHOW_BASE:-https://github.com/osman1159ss-bot/gridshow/releases}
version=${1:-latest}
bin=${GRIDSHOW_BIN:-$HOME/.local/bin}
ext=

fail() { echo "gridshow: $*" >&2; exit 1; }
case $(uname -s) in
  Linux) os=linux ;;
  Darwin) os=darwin ;;
  MINGW* | MSYS* | CYGWIN*) os=windows ext=.exe ;;
  *) fail "there is no build for $(uname -s)" ;;
esac
case $(uname -m) in
  x86_64 | amd64) arch=amd64 ;;
  aarch64 | arm64) arch=arm64 ;;
  *) fail "there is no build for $(uname -m)" ;;
esac
case $version in
  latest) url=$repo/latest/download ;;
  v[0-9]* | [0-9]*) url=$repo/download/v${version#v} ;;
  *) fail "not a version: $version" ;;
esac

file=gridshow-$os-$arch$ext
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
get() {
  if command -v curl >/dev/null; then curl -fsSL --retry 3 -o "$tmp/$1" "$url/$1"
  elif command -v wget >/dev/null; then wget -q -O "$tmp/$1" "$url/$1"
  else fail "curl or wget is needed"; fi || fail "could not download $url/$1"
}
get "$file"
get SHA256SUMS
grep " \*\{0,1\}$file\$" "$tmp/SHA256SUMS" > "$tmp/sum" || fail "SHA256SUMS does not list $file"
if command -v sha256sum >/dev/null; then sum="sha256sum -c"; else sum="shasum -a 256 -c"; fi
(cd "$tmp" && $sum sum >/dev/null) || fail "the checksum does not match; nothing was installed"
mkdir -p "$bin"
chmod 755 "$tmp/$file"
mv "$tmp/$file" "$bin/gridshow$ext"
echo "Installed $("$bin/gridshow$ext" --version) in $bin"
case :$PATH: in *:"$bin":*) ;; *) echo "Add $bin to your PATH to use it." ;; esac
