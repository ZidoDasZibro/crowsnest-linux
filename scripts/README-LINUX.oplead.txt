CrowsNest OpLead @@VER@@ - Linux x64 build
=============================================

Unofficial Linux repackaging of the official CrowsNest OpLead @@VER@@ (Windows) release.
It runs the same app code on a bundled Linux Electron runtime, with a small Linux patch for
finding Star Citizen under Wine/Proton. OpLead can create and manage operations; sign in with Discord (your Discord account must be an approved OpLead).
Project page: https://github.com/ZidoDasZibro/crowsnest-linux

WORKS ON ANY modern x86_64 Linux desktop (glibc, X11 or Wayland): Arch/CachyOS/Manjaro, Debian/Ubuntu/Mint,
Fedora/Nobara/Bazzite, openSUSE, SteamOS (desktop mode), ... No installation and no root needed.

RUN
  tar -xzf CrowsNest-OpLead-@@VER@@-linux-x64.tar.gz
  cd CrowsNest-OpLead-@@VER@@-linux-x64
  ./crowsnest-oplead.sh

Then sign in with Discord (needs OpLead approval) and create or manage your operation.

OPTIONAL: MENU ENTRY
  ./crowsnest-oplead.sh --install-shortcut      (writes ~/.local/share/applications/crowsnest-oplead.desktop)

WHERE DATA IS SAVED
  ~/.local/share/crowsnest-oplead   (or $XDG_DATA_HOME/crowsnest-oplead)
Override with: CROWSNEST_DATA_DIR=/some/path ./crowsnest-oplead.sh
Never share that folder; it contains your settings and sign-in/membership. The program folder holds no personal data.

STAR CITIZEN 5.0 SETUP
1. In game: Options > Comms, FOIP, VR & Head Tracking > enable "Game Telemetry".
   (For personal ship controls also enable "Game Telemetry Actions". Keep "Local Services Access" on Local Only.)
2. Restart the game fully so the setting applies.
3. CrowsNest looks for your game automatically while it is running (any Wine/Proton prefix), and in:
   $CROWSNEST_SC_LIVE, $WINEPREFIX, the LUG Helper config (~/.config/starcitizen-lug), ~/Games/star-citizen,
   ~/Games/*, ~/Games/lutris/star-citizen, Heroic prefixes, ~/.wine, and Lutris / Bottles prefixes
   (native and Flatpak: ~/.var/app/net.lutris.Lutris, ~/.var/app/com.usebottles.bottles).
   If your game is not found, pick the LIVE (or PTU/EPTU) folder, the one containing Bin64/StarCitizen.exe, in the app.
   Or start it with:  CROWSNEST_SC_LIVE="/path/to/StarCitizen/LIVE" ./crowsnest-oplead.sh

TROUBLESHOOTING
- Sandbox error / window does not open: the launcher adds --no-sandbox automatically when user namespaces are
  restricted (Debian kernel.unprivileged_userns_clone=0, Ubuntu 24.04+ AppArmor apparmor_restrict_unprivileged_userns=1,
  user.max_user_namespaces=0). Force it with:  CROWSNEST_NO_SANDBOX=1 ./crowsnest-oplead.sh
- "error while loading shared libraries": install the missing library (minimal installs). The launcher lists them.
    Debian/Ubuntu/Mint: sudo apt install libnss3 libgtk-3-0 libasound2 libgbm1 libxss1 libxtst6   (libasound2t64 on Ubuntu 24.04+)
    Fedora/Nobara/Bazzite: sudo dnf install nss gtk3 alsa-lib mesa-libgbm libXScrnSaver libXtst
    Arch/CachyOS/SteamOS: sudo pacman -S nss gtk3 alsa-lib libxss libxtst
    openSUSE: sudo zypper install mozilla-nss gtk3 libasound2 libgbm1 libXss1 libXtst6
- Wayland / blurry or missing window: Electron picks X11 (XWayland) or Wayland itself. To force one, run
  ./crowsnest-oplead.sh --ozone-platform=x11   or  --ozone-platform=wayland
- Updating: when a newer CrowsNest release is required, click "Update and restart" in the app to
  auto-update from https://github.com/ZidoDasZibro/crowsnest-linux/releases/latest (verified against
  SHA256SUMS.txt; your data folder is kept). Or download the newest tarball manually.
