#!/usr/bin/env bash
# CrowsNest OpLead - portable Linux launcher (bundled Electron + patched app code).
# Works on any x86_64 Linux distro (Arch/CachyOS, Debian/Ubuntu/Mint, Fedora/Nobara/Bazzite, openSUSE, SteamOS ...).
#   CROWSNEST_NO_SANDBOX=1   force Electron's --no-sandbox
#   CROWSNEST_DATA_DIR=...   change where settings are stored
#   CROWSNEST_SC_LIVE=...    path to your Star Citizen LIVE folder
#   --install-shortcut       create a desktop menu entry and exit
SCRIPT_DIR="$(cd "$(dirname "$(readlink -f "${BASH_SOURCE[0]}")")" && pwd)"
APP_ID="crowsnest-oplead"
export CROWSNEST_LAUNCHER="$SCRIPT_DIR/crowsnest-oplead.sh"
export CROWSNEST_DATA_DIR="${CROWSNEST_DATA_DIR:-${XDG_DATA_HOME:-$HOME/.local/share}/crowsnest-oplead}"
mkdir -p "$CROWSNEST_DATA_DIR"

if [ "$1" = "--install-shortcut" ]; then
  APPS="${XDG_DATA_HOME:-$HOME/.local/share}/applications"
  mkdir -p "$APPS"
  cat > "$APPS/$APP_ID.desktop" <<DESKTOP
[Desktop Entry]
Type=Application
Name=CrowsNest OpLead
Exec="$SCRIPT_DIR/crowsnest-oplead.sh"
Path=$SCRIPT_DIR
Icon=$SCRIPT_DIR/src/ui/logo.png
Terminal=false
Categories=Game;
DESKTOP
  echo "Menu entry written to $APPS/$APP_ID.desktop"
  exit 0
fi

# Electron's sandbox needs unprivileged user namespaces. Some systems restrict them:
#  - Debian/older kernels: kernel.unprivileged_userns_clone = 0
#  - Ubuntu 23.10+/24.04+ (AppArmor): kernel.apparmor_restrict_unprivileged_userns = 1
#  - hardened systems: user.max_user_namespaces = 0
# In those cases (or with CROWSNEST_NO_SANDBOX=1) we start with --no-sandbox.
EXTRA=()
NOSANDBOX=0
[ "$CROWSNEST_NO_SANDBOX" = "1" ] && NOSANDBOX=1
[ "$(cat /proc/sys/kernel/unprivileged_userns_clone 2>/dev/null || echo 1)" = "0" ] && NOSANDBOX=1
[ "$(cat /proc/sys/kernel/apparmor_restrict_unprivileged_userns 2>/dev/null || echo 0)" = "1" ] && NOSANDBOX=1
[ "$(cat /proc/sys/user/max_user_namespaces 2>/dev/null || echo 1)" = "0" ] && NOSANDBOX=1
if [ "$NOSANDBOX" = "1" ]; then
  EXTRA+=(--no-sandbox)
  echo "crowsnest: user namespaces restricted (or CROWSNEST_NO_SANDBOX=1); starting with --no-sandbox" >&2
fi

# Friendly hint if system libraries are missing (minimal installs)
if command -v ldd >/dev/null 2>&1; then
  MISSING="$(ldd "$SCRIPT_DIR/electron/electron" 2>/dev/null | grep 'not found' | awk '{print $1}' | tr '\n' ' ')"
  if [ -n "$MISSING" ]; then
    echo "crowsnest: missing system libraries: $MISSING" >&2
    echo "crowsnest: install your distro's packages for them (see README: Troubleshooting)." >&2
  fi
fi

cd "$SCRIPT_DIR"
exec "$SCRIPT_DIR/electron/electron" "$SCRIPT_DIR/src" "${EXTRA[@]}" "$@"
