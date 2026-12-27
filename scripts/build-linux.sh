#!/usr/bin/env bash
# Build a Linux x64 tarball of CrowsNest Crew or OpLead from the official Windows zip.
# Usage: scripts/build-linux.sh <crew|oplead> /path/to/CrowsNest-<Edition>-<ver>-win64.zip [output-dir]
# Needs: bash, unzip, patch, node (+ npx), tar, curl (only if no Electron dir is given)
# Env:   ELECTRON_DIR=/path/to/unpacked/linux-x64/electron  (otherwise Electron $ELECTRON_VERSION is downloaded)
set -euo pipefail
ED="${1:?edition: crew|oplead}"; ZIP="${2:?path to win64 zip}"; OUT="${3:-$PWD}"
ELECTRON_VERSION="${ELECTRON_VERSION:-45.5.0}"
REPO="$(cd "$(dirname "$(readlink -f "$0")")/.." && pwd)"
case "$ED" in crew) NAME=Crew;; oplead) NAME=OpLead;; *) echo "edition must be crew or oplead" >&2; exit 1;; esac
W="$(mktemp -d)"; trap 'rm -rf "$W"' EXIT
# unzip exits 1 on warnings (e.g. Windows backslash separators in 0.6.3+) after successful extraction.
unzip -q "$ZIP" -d "$W/zip" || { rc=$?; [ "$rc" -eq 1 ] || exit "$rc"; }
ASAR="$(find "$W/zip" -name app.asar -path '*resources*' | head -1)"
npx --yes @electron/asar extract "$ASAR" "$W/src"
VER="$(node -p "require('$W/src/package.json').version")"
EDN="$(node -p "require('$W/src/package.json').crowsnestEdition")"
[ "$EDN" = "$ED" ] || { echo "zip is edition '$EDN', expected '$ED'" >&2; exit 1; }
D="$W/CrowsNest-$NAME-$VER-linux-x64"; mkdir -p "$D"
patch -d "$W/src" -p0 < "$REPO/patches/detection.cjs.patch"
patch -d "$W/src" -p0 < "$REPO/patches/telemetry-setup.cjs.patch"
patch -d "$W/src" -p0 < "$REPO/patches/telemetry-auth.cjs.patch"
patch -d "$W/src" -p0 < "$REPO/patches/telemetry-port.cjs.patch"
patch -d "$W/src" -p0 < "$REPO/patches/main.cjs.patch"
cp "$REPO/patches/linux-shim.cjs" "$W/src/src/linux-shim.cjs"
cp "$REPO/patches/linux-update.cjs" "$W/src/src/linux-update.cjs"
rm -rf "$W/src/src/native"; mkdir "$W/src/src/native"   # Windows .exe helpers are not used on Linux
for f in "$W"/src/src/*.cjs; do node --check "$f"; done
mv "$W/src" "$D/src"
if [ -n "${ELECTRON_DIR:-}" ]; then cp -a "$ELECTRON_DIR" "$D/electron"; else
  mkdir -p "$D/electron"
  curl -fL "https://github.com/electron/electron/releases/download/v$ELECTRON_VERSION/electron-v$ELECTRON_VERSION-linux-x64.zip" -o "$W/electron.zip"
  unzip -q "$W/electron.zip" -d "$D/electron"
fi
ln -s src/local-relay "$D/relay"
mkdir "$D/.sites-checkout"; ln -s ../src/fleet "$D/.sites-checkout/dist"
cp "$REPO/scripts/crowsnest-$ED.sh" "$D/"; chmod 755 "$D/crowsnest-$ED.sh"
sed "s/@@VER@@/$VER/g" "$REPO/scripts/README-LINUX.$ED.txt" > "$D/README-LINUX.txt"
cp "$REPO/scripts/LICENSE-electron.txt" "$D/"
mkdir -p "$OUT"
T="$OUT/CrowsNest-$NAME-$VER-linux-x64.tar.gz"
tar --owner=0 --group=0 --numeric-owner --sort=name -C "$W" -czf "$T" "CrowsNest-$NAME-$VER-linux-x64"
echo "$T"; sha256sum "$T"
