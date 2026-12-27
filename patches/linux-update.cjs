'use strict';
// Linux self-updater for CrowsNest (unofficial Linux repackaging).
// Downloads the matching edition tarball + SHA256SUMS.txt from
// https://github.com/ZidoDasZibro/crowsnest-linux/releases/latest,
// verifies SHA-256, atomically swaps src/ (and electron/ if version changed),
// and relaunches the app. Never touches CROWSNEST_DATA_DIR.
const fs = require('node:fs');
const path = require('node:path');
const { createHash, randomBytes } = require('node:crypto');
const { execFile, spawn } = require('node:child_process');
const { promisify } = require('node:util');
const { pipeline } = require('node:stream/promises');

const execFileAsync = promisify(execFile);
const policy = path.join(__dirname, '../local-relay/companion-version.mjs');
const { supported } = require(fs.existsSync(policy) ? policy : '../../relay/companion-version.mjs');

const LINUX_RELEASES_PAGE = 'https://github.com/ZidoDasZibro/crowsnest-linux/releases/latest';
const LINUX_RELEASE_API = 'https://api.github.com/repos/ZidoDasZibro/crowsnest-linux/releases/latest';
const LINUX_DOWNLOAD_PREFIX = 'https://github.com/ZidoDasZibro/crowsnest-linux/releases/download/';
const STAGE_RE = /^\.cn-update-[a-f0-9]{24}$/;
const activeStages = new Set();

function installRootFromDir(dir = __dirname) {
  return path.resolve(dir, '../..');
}

function parseSha256Sums(text, assetName) {
  for (const rawLine of String(text).split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const match = line.match(/^([a-fA-F0-9]{64})\s+\*?(.+)$/);
    if (match && match[2].trim() === assetName) return match[1].toLowerCase();
  }
  return null;
}

async function resolveLinuxRelease(edition, installed, minimum, opts = {}) {
  const title = edition === 'crew' ? 'Crew' : edition === 'oplead' ? 'OpLead' : null;
  if (!title) throw Error('Unknown CrowsNest edition for Linux auto-update.');

  const fetcher = opts.fetch || fetch;
  const apiUrl = opts.apiUrl || LINUX_RELEASE_API;
  const downloadPrefix = opts.downloadPrefix ?? LINUX_DOWNLOAD_PREFIX;

  const res = await fetcher(apiUrl, {
    redirect: 'follow',
    cache: 'no-store',
    credentials: 'omit',
    headers: {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'CrowsNest-Linux/' + installed,
    },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw Error('Could not reach GitHub Releases for Linux updates (HTTP ' + res.status + '). Try Manual download.');
  const release = await res.json();
  const rawTag = typeof release?.tag_name === 'string' ? release.tag_name.trim() : '';
  const version = rawTag.replace(/^v/, '');
  if (!supported(version, version)) {
    throw Error('Latest crowsnest-linux release has an unrecognized version tag.');
  }
  if (!supported(version, minimum) || !supported(version, installed) || supported(installed, version)) {
    throw Error('Linux build v' + minimum + ' is not published yet on crowsnest-linux (latest: v' + version + '). Try again shortly or use Manual download.');
  }

  const assets = Array.isArray(release.assets) ? release.assets : [];
  const assetName = 'CrowsNest-' + title + '-' + version + '-linux-x64.tar.gz';
  const tarball = assets.find(a => a && a.name === assetName);
  const sums = assets.find(a => a && a.name === 'SHA256SUMS.txt');
  if (!tarball || !sums) {
    throw Error('Linux release v' + version + ' is missing ' + assetName + ' or SHA256SUMS.txt.');
  }
  if (typeof tarball.browser_download_url !== 'string' || !tarball.browser_download_url.startsWith(downloadPrefix) ||
      typeof sums.browser_download_url !== 'string' || !sums.browser_download_url.startsWith(downloadPrefix)) {
    throw Error('Unexpected download origin in crowsnest-linux release.');
  }
  if (!Number.isSafeInteger(tarball.size) || tarball.size <= 0 || tarball.size > 512 * 1024 * 1024) {
    throw Error('Unexpected Linux update archive size.');
  }

  const sumsRes = await fetcher(sums.browser_download_url, {
    redirect: 'follow',
    cache: 'no-store',
    credentials: 'omit',
    headers: { 'User-Agent': 'CrowsNest-Linux/' + installed },
    signal: AbortSignal.timeout(15000),
  });
  if (!sumsRes.ok) throw Error('Could not download SHA256SUMS.txt (HTTP ' + sumsRes.status + ').');
  const sha256 = parseSha256Sums(await sumsRes.text(), assetName);
  if (!sha256) throw Error('SHA256SUMS.txt does not contain a valid checksum for ' + assetName + '.');

  return { version, edition, title, name: assetName, size: tarball.size, sha256, url: tarball.browser_download_url };
}

async function downloadTarball(file, output, progress, opts = {}) {
  const fetcher = opts.fetch || fetch;
  const response = await fetcher(file.url, {
    redirect: 'follow',
    cache: 'no-store',
    credentials: 'omit',
    headers: { 'User-Agent': 'CrowsNest-Linux/' + file.version },
    signal: AbortSignal.timeout(600000),
  });
  if (!response.ok || !response.body) {
    throw Error('The Linux update download failed (HTTP ' + response.status + '). Try again later.');
  }
  const contentLength = Number(response.headers.get('content-length'));
  if (contentLength && contentLength !== file.size) {
    await response.body.cancel();
    throw Error('The release changed during download. Please retry.');
  }
  let count = 0;
  let last = -1;
  const hash = createHash('sha256');
  await pipeline(response.body, async function* (chunks) {
    for await (const chunk of chunks) {
      count += chunk.length;
      if (count > file.size) throw Error('Unexpected download size.');
      hash.update(chunk);
      const percent = Math.floor((count * 100) / file.size);
      if (percent !== last) {
        last = percent;
        progress('Downloading ' + file.title + ' (Linux) · ' + percent + '%');
      }
      yield chunk;
    }
  }, fs.createWriteStream(output, { flags: 'wx' }));

  if (count !== file.size || hash.digest('hex') !== file.sha256) {
    throw Error('The downloaded Linux update failed SHA-256 verification. Please retry.');
  }
}

async function extractAndValidate(archive, extractDir, file) {
  await fs.promises.mkdir(extractDir, { recursive: true });
  await execFileAsync('tar', ['-xzf', archive, '-C', extractDir], { timeout: 120000 });
  const extractedRoot = path.join(extractDir, 'CrowsNest-' + file.title + '-' + file.version + '-linux-x64');
  const pkgPath = path.join(extractedRoot, 'src', 'package.json');
  if (!fs.existsSync(pkgPath) || !fs.existsSync(path.join(extractedRoot, 'electron', 'electron'))) {
    throw Error('The downloaded Linux archive is incomplete.');
  }
  const pkg = JSON.parse(await fs.promises.readFile(pkgPath, 'utf8'));
  if (pkg.version !== file.version || pkg.crowsnestEdition !== file.edition) {
    throw Error('The downloaded Linux archive does not match the expected edition/version.');
  }
  return extractedRoot;
}

const APPLY_SCRIPT = [
  '#!/usr/bin/env bash',
  'set -u',
  'PARENT_PID="$1"',
  'ROOT="$2"',
  'STAGE="$3"',
  'EXTRACTED="$4"',
  'EDITION="$5"',
  'LAUNCHER="$6"',
  'STAGE_NAME="$(basename "$STAGE")"',
  '',
  "printf 'READY\\n'",
  'IFS= read -r CMD || exit 1',
  '[ "$CMD" = "INSTALL" ] || exit 1',
  '',
  'i=0',
  'while kill -0 "$PARENT_PID" 2>/dev/null; do',
  '  i=$((i + 1))',
  '  [ "$i" -ge 300 ] && exit 1',
  '  sleep 0.1',
  'done',
  '',
  'relaunch() {',
  '  local result="$1"',
  '  export CROWSNEST_UPDATE_RESULT="$result"',
  '  if [ -n "$LAUNCHER" ] && [ -x "$LAUNCHER" ]; then',
  '    nohup "$LAUNCHER" </dev/null >/dev/null 2>&1 &',
  '  elif [ -x "$ROOT/crowsnest-$EDITION.sh" ]; then',
  '    nohup "$ROOT/crowsnest-$EDITION.sh" </dev/null >/dev/null 2>&1 &',
  '  else',
  '    nohup "$ROOT/electron/electron" "$ROOT/src" </dev/null >/dev/null 2>&1 &',
  '  fi',
  '}',
  '',
  'SWAPPED_SRC=0',
  'SWAPPED_ELECTRON=0',
  'rollback() {',
  '  if [ "$SWAPPED_ELECTRON" -eq 1 ] && [ -d "$ROOT/electron.cn-backup" ]; then',
  '    rm -rf "$ROOT/electron" 2>/dev/null || true',
  '    mv "$ROOT/electron.cn-backup" "$ROOT/electron" 2>/dev/null || true',
  '  fi',
  '  if [ "$SWAPPED_SRC" -eq 1 ] && [ -d "$ROOT/src.cn-backup" ]; then',
  '    rm -rf "$ROOT/src" 2>/dev/null || true',
  '    mv "$ROOT/src.cn-backup" "$ROOT/src" 2>/dev/null || true',
  '  fi',
  '  relaunch "restored"',
  '  exit 1',
  '}',
  '',
  'rm -rf "$ROOT/src.cn-backup" "$ROOT/electron.cn-backup" 2>/dev/null || true',
  '',
  'mv "$ROOT/src" "$ROOT/src.cn-backup" || rollback',
  'SWAPPED_SRC=1',
  'mv "$EXTRACTED/src" "$ROOT/src" || rollback',
  '',
  'OLD_EL_VER="$(cat "$ROOT/electron/version" 2>/dev/null || true)"',
  'NEW_EL_VER="$(cat "$EXTRACTED/electron/version" 2>/dev/null || true)"',
  'if [ -n "$NEW_EL_VER" ] && [ "$OLD_EL_VER" != "$NEW_EL_VER" ]; then',
  '  mv "$ROOT/electron" "$ROOT/electron.cn-backup" || rollback',
  '  SWAPPED_ELECTRON=1',
  '  mv "$EXTRACTED/electron" "$ROOT/electron" || rollback',
  'fi',
  '',
  'if [ -f "$ROOT/crowsnest-$EDITION.sh" ] && [ -f "$EXTRACTED/crowsnest-$EDITION.sh" ]; then',
  '  cp -f "$EXTRACTED/crowsnest-$EDITION.sh" "$ROOT/crowsnest-$EDITION.sh" 2>/dev/null || true',
  '  chmod 755 "$ROOT/crowsnest-$EDITION.sh" 2>/dev/null || true',
  'fi',
  'if [ -f "$ROOT/README-LINUX.txt" ] && [ -f "$EXTRACTED/README-LINUX.txt" ]; then',
  '  cp -f "$EXTRACTED/README-LINUX.txt" "$ROOT/README-LINUX.txt" 2>/dev/null || true',
  'fi',
  '',
  'relaunch "$STAGE_NAME"',
  'exit 0',
].join('\n') + '\n';

function prepareLinuxRestart(stage, root, extractedRoot, edition, canRestart, opts = {}) {
  return new Promise((resolve, reject) => {
    const scriptPath = path.join(stage, 'apply-update.sh');
    fs.writeFileSync(scriptPath, APPLY_SCRIPT, { mode: 0o755, flag: 'wx' });
    const launcher = opts.launcher ?? process.env.CROWSNEST_LAUNCHER ?? '';
    const parentPid = String(opts.parentPid ?? process.pid);
    const child = spawn('/usr/bin/env', ['bash', scriptPath, parentPid, root, stage, extractedRoot, edition, launcher], {
      cwd: stage,
      detached: true,
      stdio: ['pipe', 'pipe', 'ignore'],
    });
    const fail = () => {
      clearTimeout(timer);
      child.stdin.destroy();
      reject(Error('Could not prepare the Linux update. Check free space and folder permissions, then retry.'));
    };
    const timer = setTimeout(fail, 30000);
    child.once('error', fail);
    child.once('exit', fail);
    child.stdin.once('error', fail);
    let reply = '';
    child.stdout.on('data', chunk => {
      reply += chunk;
      if (!reply.includes('\n')) return;
      if (reply.trim() !== 'READY' || !canRestart()) return fail();
      clearTimeout(timer);
      child.stdin.end('INSTALL\n', err => {
        if (err) return fail();
        child.off('exit', fail);
        child.stdout.destroy();
        child.unref();
        resolve();
      });
    });
  });
}

async function installLinuxUpdate({ manifest, minimum, progress, canRestart, root, opts = {} }) {
  const installRoot = root || installRootFromDir();
  if (!fs.existsSync(path.join(installRoot, 'src', 'package.json')) ||
      !fs.existsSync(path.join(installRoot, 'electron', 'electron'))) {
    throw Error('Automatic Linux updates require the standard tarball layout. Use Manual download instead.');
  }
  await fs.promises.access(installRoot, fs.constants.W_OK);

  progress('Checking crowsnest-linux release…');
  const file = await resolveLinuxRelease(manifest.crowsnestEdition, manifest.version, minimum, opts);

  const stage = path.join(installRoot, '.cn-update-' + randomBytes(12).toString('hex'));
  const archive = path.join(stage, 'release.tar.gz');
  const extractDir = path.join(stage, 'extracted');
  activeStages.add(stage);
  let created = false;
  try {
    await fs.promises.mkdir(stage);
    created = true;
    await downloadTarball(file, archive, progress, opts);
    progress('Verifying and extracting Linux update…');
    const extractedRoot = await extractAndValidate(archive, extractDir, file);
    progress('Preparing to restart…');
    await prepareLinuxRestart(stage, installRoot, extractedRoot, file.edition, canRestart, opts);
  } catch (error) {
    if (created) {
      await fs.promises.rm(stage, { recursive: true, force: true }).catch(() => {});
    }
    throw error;
  } finally {
    activeStages.delete(stage);
  }
}

function confirmLinuxStartup(result, root) {
  const installRoot = root || installRootFromDir();
  const cleanup = async () => {
    if (typeof result === 'string' && STAGE_RE.test(result)) {
      await fs.promises.rm(path.join(installRoot, 'src.cn-backup'), { recursive: true, force: true }).catch(() => {});
      await fs.promises.rm(path.join(installRoot, 'electron.cn-backup'), { recursive: true, force: true }).catch(() => {});
      await fs.promises.rm(path.join(installRoot, result), { recursive: true, force: true }).catch(() => {});
    }
    for (const entry of await fs.promises.readdir(installRoot, { withFileTypes: true }).catch(() => [])) {
      if (!entry.isDirectory() || !STAGE_RE.test(entry.name)) continue;
      const dir = path.join(installRoot, entry.name);
      if (activeStages.has(dir)) continue;
      const stat = await fs.promises.stat(dir).catch(() => null);
      if (!stat || Date.now() - stat.mtimeMs < 86400000) continue;
      await fs.promises.rm(dir, { recursive: true, force: true }).catch(() => {});
    }
  };
  setTimeout(() => cleanup().catch(() => {}), 5000).unref();
}

module.exports = {
  LINUX_RELEASES_PAGE,
  parseSha256Sums,
  resolveLinuxRelease,
  downloadTarball,
  extractAndValidate,
  installLinuxUpdate,
  confirmLinuxStartup,
};
