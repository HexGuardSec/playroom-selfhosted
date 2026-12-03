// Portable update: download, verify the signature, replace the app folder, roll back on failure.
//   node portable/update.js check     print the latest version if newer
//   node portable/update.js install   download, verify and install it (stop Playroom first)
// Only the app folder is replaced. The collection lives outside it and is never touched.
// The signature (Ed25519) is made offline by the maintainer; the public key is portable/update-key.pem.
// Without that file, updates are refused.
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = 'https://github.com/HexGuardSec/playroom-selfhosted/releases/download';
const VERSION = /^\d{1,3}\.\d{1,3}\.\d{1,3}$/;
const SIZE_LIMIT = 200 * 1024 * 1024;

export function isNewer(a, b) {
  const pa = String(a).split('.').map(Number);
  const pb = String(b).split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0);
  return false;
}

export const archiveName = (version, platform = process.platform) =>
  `Playroom-${version}-${platform === 'win32' ? 'windows-x64.zip' : 'linux-x64.tar.gz'}`;

/** The exact text that is signed: binds the version, the file name and the content */
export const manifestText = ({ version, file, sha256 }) => `playroom-portable-update\n${version}\n${file}\n${sha256}\n`;

/** Throws unless the archive is the genuine, newer, expected one */
export function verifyUpdate({ manifest, archive, publicKey, current, platform = process.platform }) {
  if (!publicKey) throw new Error('No update key: updates are disabled');
  const { version, file, sha256, signature } = manifest || {};
  if (!VERSION.test(String(version))) throw new Error('Bad version');
  if (file !== archiveName(version, platform)) throw new Error('Unexpected file name');
  if (!isNewer(version, current)) throw new Error('Not newer than the installed version');
  if (crypto.createHash('sha256').update(archive).digest('hex') !== sha256) throw new Error('Checksum mismatch');
  const ok = crypto.verify(null, Buffer.from(manifestText({ version, file, sha256 })), publicKey, Buffer.from(String(signature), 'base64'));
  if (!ok) throw new Error('Bad signature');
  return version;
}

/** Entry names that would leave the folder or are not inside the release folder */
export function unsafeEntries(names, version, platform = process.platform) {
  const root = `Playroom-${version}-${platform === 'win32' ? 'windows' : 'linux'}-x64/`;
  return names.filter((n) => {
    const name = n.replace(/\\/g, '/');
    return name.startsWith('/') || /^[a-zA-Z]:/.test(name) || name.split('/').includes('..') || !name.startsWith(root);
  });
}

function listSymlinks(dir) {
  const found = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isSymbolicLink()) found.push(full);
    else if (entry.isDirectory()) found.push(...listSymlinks(full));
  }
  return found;
}

/** Lists, checks, then extracts into a fresh folder. Returns the new app folder. */
export function extractSafely(archiveFile, staging, version) {
  // Links and special files are refused before anything is written
  const detail = spawnSync('tar', ['-tvf', archiveFile], { encoding: 'utf8' });
  if (detail.status !== 0) throw new Error('Cannot read the archive');
  if (detail.stdout.split(/\r?\n/).some((l) => /^[lhbcps]/.test(l) || / link to | -> /.test(l))) throw new Error('Archive contains links');
  const list = spawnSync('tar', ['-tf', archiveFile], { encoding: 'utf8' });
  if (list.status !== 0) throw new Error('Cannot read the archive');
  const names = list.stdout.split(/\r?\n/).filter(Boolean);
  const bad = unsafeEntries(names, version);
  if (bad.length) throw new Error(`Unsafe archive entry: ${bad[0]}`);
  fs.rmSync(staging, { recursive: true, force: true });
  fs.mkdirSync(staging, { recursive: true });
  const out = spawnSync('tar', ['-xf', archiveFile, '-C', staging]);
  if (out.status !== 0) throw new Error('Extraction failed');
  if (listSymlinks(staging).length) throw new Error('Archive contains links');
  const root = fs.readdirSync(staging)[0];
  return path.join(staging, root, 'app');
}

/** app -> app.old, new -> app. If the new one is not what was announced, put the old one back. */
export function swapApp(installDir, newApp, version) {
  const app = path.join(installDir, 'app');
  const old = path.join(installDir, 'app.old');
  fs.rmSync(old, { recursive: true, force: true });
  fs.renameSync(app, old);
  try {
    fs.renameSync(newApp, app);
    const pkg = JSON.parse(fs.readFileSync(path.join(app, 'package.json'), 'utf8'));
    if (pkg.version !== version || !fs.existsSync(path.join(app, 'server.js'))) throw new Error('New version is not valid');
  } catch (e) {
    fs.rmSync(app, { recursive: true, force: true });
    fs.renameSync(old, app);
    throw new Error(`Update cancelled, previous version restored: ${e.message}`);
  }
}

const getJson = async (url) => {
  const res = await fetch(url, { signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
};

async function latestVersion(current) {
  const rel = await getJson('https://api.github.com/repos/HexGuardSec/playroom-selfhosted/releases/latest');
  const version = String(rel.tag_name || '').replace(/^v/, '');
  return VERSION.test(version) && isNewer(version, current) ? version : null;
}

async function install(current) {
  const keyFile = path.join(APP, 'portable', 'update-key.pem');
  if (!fs.existsSync(keyFile)) throw new Error('No update key: updates are disabled');
  const publicKey = crypto.createPublicKey(fs.readFileSync(keyFile));
  const version = await latestVersion(current);
  if (!version) return console.log('Playroom is up to date');
  const dir = `${BASE}/v${version}`;
  const manifest = await getJson(`${dir}/update-${version}.json`);
  const res = await fetch(`${dir}/${archiveName(version)}`, { signal: AbortSignal.timeout(300_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  if (Number(res.headers.get('content-length')) > SIZE_LIMIT) throw new Error('Archive too large');
  const chunks = [];
  let size = 0;
  for await (const chunk of res.body) {
    size += chunk.length;
    if (size > SIZE_LIMIT) throw new Error('Archive too large');
    chunks.push(chunk);
  }
  const archive = Buffer.concat(chunks);
  verifyUpdate({ manifest, archive, publicKey, current });
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'playroom-update-'));
  try {
    const file = path.join(work, manifest.file);
    fs.writeFileSync(file, archive);
    const newApp = extractSafely(file, path.join(work, 'x'), version);
    swapApp(path.resolve(APP, '..'), newApp, version);
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
  console.log(`Playroom ${version} installed`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const current = JSON.parse(fs.readFileSync(path.join(APP, 'package.json'), 'utf8')).version;
  const run = process.argv[2] === 'install' ? install(current)
    : latestVersion(current).then((v) => console.log(v || 'Playroom is up to date'));
  run.catch((e) => { console.error(e.message); process.exit(1); });
}
