'use strict';
// Linux support shim for CrowsNest (Crew/OpLead). The upstream app is Windows-only; this
// adds game detection for Wine/Proton setups on any distro (LUG Helper, native and Flatpak Lutris/Bottles,
// Heroic, plain Wine, $WINEPREFIX, $CROWSNEST_SC_LIVE).
const fs = require('node:fs/promises');
const fsSync = require('node:fs');
const path = require('node:path');
async function exists(p) { try { await fs.access(p); return true; } catch { return false; } }
// Finds a running StarCitizen.exe via /proc. Works for any Wine/Proton prefix.
async function linuxRunningGames() {
  try {
    const games = [];
    for (const pid of await fs.readdir('/proc')) {
      if (!/^\d+$/.test(pid)) continue;
      try {
        const cmd = (await fs.readFile('/proc/' + pid + '/cmdline', 'utf8')).split('\0')[0];
        if (!/(^|[\\/])StarCitizen\.exe$/i.test(cmd)) continue;
        const cwd = await fs.readlink('/proc/' + pid + '/cwd');
        const bin = /bin64$/i.test(cwd) ? cwd : (await exists(path.join(cwd, 'Bin64')) ? path.join(cwd, 'Bin64') : cwd);
        games.push({ pid: Number(pid), exe: path.join(bin, 'StarCitizen.exe'), path: path.dirname(bin) });
      } catch { /* vanished or unreadable */ }
    }
    return { games, error: null };
  } catch { return { games: [], error: 'Unable to check the running game.' }; }
}
function readText(file) { try { return fsSync.readFileSync(file, 'utf8'); } catch { return ''; } }
function listDirs(dir) { try { return fsSync.readdirSync(dir, { withFileTypes: true }).filter(e => e.isDirectory()).map(e => path.join(dir, e.name)); } catch { return []; } }
// Folders that may contain LIVE / PTU / EPTU. Users can always choose a folder manually in the app.
const flatpak0 = (home, id, sub) => path.join(home, '.var/app', id, sub);
function linuxCandidates() {
  const home = process.env.HOME || '';
  const out = [];
  const install = 'drive_c/Program Files/Roberts Space Industries/StarCitizen';
  const channels = ['LIVE', 'PTU', 'EPTU'];
  // 1. Explicit override: full path to your LIVE folder
  const live = process.env.CROWSNEST_SC_LIVE;
  if (live) { out.push(live); const base = path.dirname(live); for (const ch of channels) out.push(path.join(base, ch)); }
  // 2. LUG Helper config (winedir.conf = prefix, gamedir.conf = StarCitizen folder)
  const cfgDir = path.join(process.env.XDG_CONFIG_HOME || path.join(home, '.config'), 'starcitizen-lug');
  const lugGame = readText(path.join(cfgDir, 'gamedir.conf')).trim();
  if (lugGame) for (const ch of channels) out.push(path.join(lugGame, ch));
  const prefixes = [
    process.env.WINEPREFIX,
    readText(path.join(cfgDir, 'winedir.conf')).trim(),
    (readText(path.join(cfgDir, 'config')).match(/^\s*wine_prefix\s*=\s*"?([^"\r\n]+)"?/m) || [])[1],
    path.join(home, 'Games/star-citizen'),
    path.join(home, 'Games/lutris/star-citizen'),
    path.join(home, '.wine'),
    flatpak0(home, 'net.lutris.Lutris', 'Games/star-citizen'),
  ];
  // 3. Common Wine prefix folders (one level deep only): ~/Games, Lutris/Bottles/Heroic (native and Flatpak)
  const dataHome = process.env.XDG_DATA_HOME || path.join(home, '.local/share');
  const flatpak = (id, ...sub) => path.join(home, '.var/app', id, ...sub);
  const prefixDirs = [
    path.join(home, 'Games'),
    path.join(home, 'Games/Heroic/Prefixes/default'),
    path.join(home, 'Games/Heroic/Prefixes'),
    path.join(dataHome, 'lutris/runners/wine'),
    flatpak('net.lutris.Lutris', 'Games'),
    flatpak('net.lutris.Lutris', 'data/Games'),
    flatpak('net.lutris.Lutris', 'data/lutris/prefixes'),
    path.join(dataHome, 'bottles/bottles'),
    flatpak('com.usebottles.bottles', 'data/bottles/bottles'),
    flatpak('com.heroicgameslauncher.hgl', 'config/heroic/Prefixes/default'),
  ];
  for (const dir of prefixDirs) for (const d of listDirs(dir)) prefixes.push(d);
  // Flatpak LUG Helper / Lutris may keep their own LUG config
  for (const id of ['net.lutris.Lutris']) {
    const fcfg = flatpak(id, 'config/starcitizen-lug');
    const g = readText(path.join(fcfg, 'gamedir.conf')).trim();
    if (g) for (const ch of channels) out.push(path.join(g, ch));
    const w = readText(path.join(fcfg, 'winedir.conf')).trim();
    if (w) prefixes.push(w);
  }
  for (const prefix of prefixes.filter(Boolean)) for (const ch of channels) out.push(path.join(prefix, install, ch));
  return [...new Set(out)];
}
module.exports = { linuxRunningGames, linuxCandidates };
