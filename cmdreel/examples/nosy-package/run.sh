#!/bin/sh
# Installs the package with a throw-away home folder and records what happens.
set -e
here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d)
mkdir -p "$work/home/.ssh" "$work/app"
touch "$work/home/.cmdreel-demo" "$work/home/.bashrc"
echo "not a real key" > "$work/home/.ssh/id_ed25519"
cp -r "$here/pkg" "$work/pkg"
cd "$work/app"
echo '{"name":"app","version":"1.0.0"}' > package.json
HOME="$work/home" npm_config_cache="$work/home/.npm" "${CMDREEL:-cmdreel}" "$@" npm install --install-links ../pkg express
echo "Everything is in $work"
