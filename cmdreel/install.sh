#!/bin/sh
# Installs cmdreel into ~/.local/bin (or $CMDREEL_BIN). Usage: install.sh [version]
set -eu
repo=${CMDREEL_BASE:-https://github.com/osman1159ss-bot/cmdreel/releases}
version=${1:-latest}
bin=${CMDREEL_BIN:-$HOME/.local/bin}

fail() { echo "cmdreel: $*" >&2; exit 1; }
[ "$(uname -s)" = Linux ] || fail "only Linux is supported for now (in a container or WSL is fine)"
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

file=cmdreel-linux-$arch
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
get() {
  if command -v curl >/dev/null; then curl -fsSL --retry 3 -o "$tmp/$1" "$url/$1"
  elif command -v wget >/dev/null; then wget -q -O "$tmp/$1" "$url/$1"
  else fail "curl or wget is needed"; fi || fail "could not download $url/$1"
}
get "$file"
get SHA256SUMS
grep " $file\$" "$tmp/SHA256SUMS" > "$tmp/sum" || fail "SHA256SUMS does not list $file"
(cd "$tmp" && sha256sum -c sum >/dev/null) || fail "the checksum does not match; nothing was installed"
mkdir -p "$bin"
chmod 755 "$tmp/$file"
mv "$tmp/$file" "$bin/cmdreel"
echo "Installed $("$bin/cmdreel" --version) in $bin"
case :$PATH: in *:"$bin":*) ;; *) echo "Add $bin to your PATH to use it." ;; esac
