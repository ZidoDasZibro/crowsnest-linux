# CrowsNest for Linux (unofficial)

Unofficial Linux packaging of the **CrowsNest Companion** (Star Citizen telemetry and Game.log recorder) in its two editions. It repackages the official Windows releases onto a bundled Linux Electron runtime and adds a small patch layer so the game is found under Wine/Proton. It is **not** affiliated with or endorsed by the CrowsNest authors. The app code itself is theirs; this repo only contains the Linux launchers, the patches and build tooling.

**Works on any modern x86_64 Linux distro** (glibc, X11 or Wayland): Arch / CachyOS / Manjaro, Debian / Ubuntu / Mint, Fedora / Nobara / Bazzite, openSUSE, SteamOS (desktop mode) and others. No installation, no root.

| Edition | For | Download |
|---|---|---|
| **Crew** | Org members who join operations | [`CrowsNest-Crew-0.6.7-linux-x64.tar.gz`](https://github.com/ZidoDasZibro/crowsnest-linux/releases/download/v0.6.7/CrowsNest-Crew-0.6.7-linux-x64.tar.gz) |
| **OpLead** | Approved Discord OpLeads who create and manage operations | [`CrowsNest-OpLead-0.6.7-linux-x64.tar.gz`](https://github.com/ZidoDasZibro/crowsnest-linux/releases/download/v0.6.7/CrowsNest-OpLead-0.6.7-linux-x64.tar.gz) |

Latest release: <https://github.com/ZidoDasZibro/crowsnest-linux/releases/latest>

SHA-256 (v0.6.7, also in `SHA256SUMS.txt`):

```
a804efe6e1531546d5c12cbb5c23fc47378c5811d3b86ad99908fafc2e747134  CrowsNest-Crew-0.6.7-linux-x64.tar.gz
ce67de6d4d3a65d5b5d0f6e40a9af4294455131ca4e9c48ac376c482f0459efc  CrowsNest-OpLead-0.6.7-linux-x64.tar.gz
```

## Install and run

```bash
# download the tarball and SHA256SUMS.txt from the release page, then:
sha256sum -c --ignore-missing SHA256SUMS.txt

tar -xzf CrowsNest-Crew-0.6.7-linux-x64.tar.gz        # or the OpLead tarball
cd CrowsNest-Crew-0.6.7-linux-x64
./crowsnest-crew.sh                                     # OpLead: ./crowsnest-oplead.sh
```

- **Crew:** enter your RSI handle and the operation join code, then click **Join**.
- **OpLead:** sign in with Discord. Your Discord account must be an approved OpLead; then create or manage operations.

Optional desktop menu entry (written to `~/.local/share/applications/`):

```bash
./crowsnest-crew.sh --install-shortcut     # or ./crowsnest-oplead.sh --install-shortcut
```

## Star Citizen setup (5.0+)

1. In game open **Options > Comms, FOIP, VR & Head Tracking** and enable **Game Telemetry**. For personal ship controls also enable **Game Telemetry Actions**. Keep **Local Services Access** on **Local Only**.
2. Restart the game fully so the setting applies.
3. Start CrowsNest. It finds the game automatically:
   - a running `StarCitizen.exe` (any Wine/Proton prefix, found via `/proc`)
   - `$CROWSNEST_SC_LIVE` and `$WINEPREFIX`
   - the [LUG Helper](https://github.com/starcitizen-lug) config (`~/.config/starcitizen-lug`)
   - `~/Games/*` (incl. `~/Games/star-citizen`, `~/Games/lutris/star-citizen`), Heroic prefixes, `~/.wine`
   - Lutris and Bottles prefixes, **native and Flatpak** (`~/.var/app/net.lutris.Lutris`, `~/.var/app/com.usebottles.bottles`)

   If it is not found, click the folder picker and choose your **LIVE** (or PTU/EPTU) folder, the one containing `Bin64/StarCitizen.exe`. Or point to it explicitly:

   ```bash
   CROWSNEST_SC_LIVE="/path/to/StarCitizen/LIVE" ./crowsnest-crew.sh
   ```

## Where data is stored

| Edition | Folder |
|---|---|
| Crew | `~/.local/share/crowsnest-crew` (or `$XDG_DATA_HOME/crowsnest-crew`) |
| OpLead | `~/.local/share/crowsnest-oplead` (or `$XDG_DATA_HOME/crowsnest-oplead`) |

Override with `CROWSNEST_DATA_DIR=/some/path`. Never share that folder: it holds your settings and sign-in/membership. The program folder holds no personal data, so you can delete and replace it to update.

## Troubleshooting

- **Window does not open / sandbox error.** Electron's sandbox needs unprivileged user namespaces. The launcher automatically adds `--no-sandbox` when they are restricted: `kernel.unprivileged_userns_clone=0` (Debian-style kernels), `kernel.apparmor_restrict_unprivileged_userns=1` (Ubuntu 23.10+/24.04+) or `user.max_user_namespaces=0`. You can also force it: `CROWSNEST_NO_SANDBOX=1 ./crowsnest-crew.sh`.
- **`error while loading shared libraries` on a minimal install.** The launcher prints the missing libraries. Install your distro's packages:
  - Debian / Ubuntu / Mint: `sudo apt install libnss3 libgtk-3-0 libasound2 libgbm1 libxss1 libxtst6` (Ubuntu 24.04+: `libasound2t64`)
  - Fedora / Nobara / Bazzite: `sudo dnf install nss gtk3 alsa-lib mesa-libgbm libXScrnSaver libXtst`
  - Arch / CachyOS / SteamOS: `sudo pacman -S nss gtk3 alsa-lib libxss libxtst`
  - openSUSE: `sudo zypper install mozilla-nss gtk3 libasound2 libgbm1 libXss1 libXtst6`
- **Wayland vs X11.** Electron picks XWayland or native Wayland by itself. To force one: `./crowsnest-crew.sh --ozone-platform=x11` or `--ozone-platform=wayland`.
- **Game not detected.** Use the folder picker or `CROWSNEST_SC_LIVE` (see above). Make sure Game Telemetry is enabled and the game was restarted.
- **Updating (auto-update supported on Linux).** When a newer CrowsNest release is required, click **Update and restart** in the app. On Linux, CrowsNest fetches the matching Crew or OpLead tarball and `SHA256SUMS.txt` from this repo's latest GitHub Release, verifies the SHA-256 checksum, atomically swaps `src/` (and `electron/` if the bundled Electron version changed), and relaunches with automatic rollback on failure. Your data folder is never touched. If the Linux repackaging for a brand-new upstream version is not published yet, it tells you and lets you use **Manual download** (which opens this repo's Releases page).
- Sandboxed Flatpak/Snap installs of CrowsNest are not provided; this is a plain portable tarball.

## What the Linux patch changes

- `patches/linux-shim.cjs`: game detection on Linux (see list above).
- `patches/detection.cjs.patch` and `patches/telemetry-setup.cjs.patch`: hook the shim in and skip Windows-registry/PowerShell steps on Linux.
- `patches/telemetry-auth.cjs.patch` (fixes Star Citizen 5.0 telemetry authentication on Linux): the Windows-only PowerShell check that the local telemetry connection belongs to the game is replaced by a pure /proc check (no ss or lsof needed). Under Wine/Proton the connection is held by wineserver, which is accepted when it runs as your user in the game's network namespace and Wine prefix. IPv4-mapped loopback addresses are accepted, and USER/Client/0/Profiles/default/attributes.xml and user.cfg are found regardless of letter case on case-sensitive filesystems (also used by patches/telemetry-setup.cjs.patch).
- `patches/linux-update.cjs` and `patches/main.cjs.patch` (added in 0.6.7): wires CrowsNest's in-app **Update and restart** and **Manual download** buttons on Linux to `ZidoDasZibro/crowsnest-linux` GitHub Releases, verifying tarballs against `SHA256SUMS.txt` and atomically swapping `src/` (plus `electron/` when changed) with rollback on failure.
- `patches/telemetry-port.cjs.patch` (added in 0.6.0): replaces the Windows-only PowerShell listener check for **Match port** with a pure `/proc` loopback listener + process start-time check (accepting `wineserver` in the game's network namespace and Wine prefix), and resolves `user.cfg` and `Game.log` case-insensitively.
- Removed: the Windows `.exe` helpers (`process-query.exe`, `app-update.exe`).
- Added: `crowsnest-crew.sh` / `crowsnest-oplead.sh` launchers and a bundled Electron 45.5.0 runtime ([license](https://github.com/electron/electron/blob/main/LICENSE)).

## Build it yourself / update to a new CrowsNest version

Needs `bash unzip patch node npx tar` and an unpacked Linux x64 Electron (set `ELECTRON_DIR`) or internet access to download one.

```bash
./scripts/build-linux.sh crew   /path/to/CrowsNest-Crew-<ver>-win64.zip   ./out
./scripts/build-linux.sh oplead /path/to/CrowsNest-OpLead-<ver>-win64.zip ./out
```

The script extracts the official `app.asar`, applies the patches, removes the Windows helpers, bundles Electron, adds the launcher and packs a tarball with root ownership (no personal metadata). Archives are never committed to git; they are attached to GitHub Releases.

Repo layout: `patches/` (Linux patch layer), `scripts/` (launchers, build script, per-edition README-LINUX templates), `SHA256SUMS.txt` (checksums of the current release).
