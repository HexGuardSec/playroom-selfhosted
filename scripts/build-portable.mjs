// Builds the portable archives: official Node.js (checked against its SHA-256) + Playroom.
//   node scripts/build-portable.mjs [windows] [linux] [--out <folder>]
// The Linux and macOS archives must be built on Linux or macOS, to keep the executable bits.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const NODE_VERSION = '24.23.0';
// SHA-256 of the official archives, pinned here: SHASUMS256.txt comes from the same server as the archive
const PINNED = {
  'node-v24.23.0-win-x64.zip': '7f8cb5585b380e593928948c25f94dedea987f5f5a8d51fbbf3b2a1511cc8772',
  'node-v24.23.0-linux-x64.tar.gz': '87245483164e626bcc267117435d5642609c53df37a26cc51d9545cc9956b49a',
  'node-v24.23.0-darwin-arm64.tar.gz': 'fceeebf57c1f4f18aa6aa92114e60e3a55fa8a31210fffac52a2886b24a957c6',
  'node-v24.23.0-darwin-x64.tar.gz': 'fea7684ed898b204119a840a8283e7062eb61c5a185c1965996d2ebfc36ef666',
};
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = `https://nodejs.org/dist/v${NODE_VERSION}`;
const WIN = process.platform === 'win32';
// Windows: its own tar also reads and writes zip, unlike the GNU tar of Git Bash
const TAR = WIN ? path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe') : 'tar';

const TARGETS = {
  windows: { node: `node-v${NODE_VERSION}-win-x64`, nodeArchive: 'zip', archive: 'zip', binary: 'node.exe', runtime: 'node.exe', label: 'windows-x64' },
  linux: { node: `node-v${NODE_VERSION}-linux-x64`, nodeArchive: 'tar.gz', archive: 'tar.gz', binary: 'bin/node', runtime: 'node', label: 'linux-x64' },
  // Playroom.app: the whole program lives inside it (Contents/Resources), so one drag moves everything
  'macos-arm64': { node: `node-v${NODE_VERSION}-darwin-arm64`, nodeArchive: 'tar.gz', archive: 'zip', binary: 'bin/node', runtime: 'node', label: 'macos-arm64', mac: true },
  'macos-x64': { node: `node-v${NODE_VERSION}-darwin-x64`, nodeArchive: 'tar.gz', archive: 'zip', binary: 'bin/node', runtime: 'node', label: 'macos-x64', mac: true },
};

/** Windows batch files need CRLF line ends, whatever the checkout used */
export const toCrlf = (text) => text.replace(/\r?\n/g, '\r\n');

export function checksumFor(shasums, name) {
  const line = shasums.split('\n').map((l) => l.trim().split(/\s+/)).find(([, file]) => file === name);
  if (!line) throw new Error(`No checksum published for ${name}`);
  return line[0];
}

export function verify(data, expected) {
  const actual = crypto.createHash('sha256').update(data).digest('hex');
  if (actual !== expected) throw new Error(`Checksum mismatch: expected ${expected}, got ${actual}`);
}

async function download(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(300_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return Buffer.from(await res.arrayBuffer());
}

const copy = (from, to) => fs.cpSync(path.join(ROOT, from), to, { recursive: true });

/** Playroom.exe: a small program compiled with the C# compiler that comes with Windows */
function compileWindows(dir) {
  // Product name and version written into the program (required to sign it)
  const { version } = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const info = path.join(dir, 'AssemblyInfo.cs');
  fs.writeFileSync(info, ['AssemblyTitle("Playroom")', 'AssemblyProduct("Playroom")', 'AssemblyCompany("Nillume")',
    `AssemblyVersion("${version}.0")`, `AssemblyFileVersion("${version}.0")`, `AssemblyInformationalVersion("${version}")`]
    .map((a) => `[assembly: System.Reflection.${a}]`).join('\n'));
  if (!WIN) throw new Error('Build the Windows archive on Windows (needs the C# compiler of .NET Framework)');
  const csc = path.join(process.env.SystemRoot || 'C:\\Windows', 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe');
  execFileSync(csc, ['/nologo', '/target:winexe', '/optimize+', `/out:${path.join(dir, 'Playroom.exe')}`,
    `/win32icon:${path.join(ROOT, 'portable/windows/Playroom.ico')}`, '/r:System.Windows.Forms.dll', '/r:System.Drawing.dll',
    path.join(ROOT, 'portable/windows/Playroom.cs'), info], { stdio: 'inherit' });
  fs.rmSync(info);
}

/** Playroom.app skeleton: Info.plist, the program that starts Playroom, and the stop script */
function addMacApp(dir) {
  const { version } = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const contents = path.join(dir, 'Playroom.app', 'Contents');
  fs.mkdirSync(path.join(contents, 'MacOS'), { recursive: true });
  fs.writeFileSync(path.join(contents, 'Info.plist'), fs.readFileSync(path.join(ROOT, 'portable/macos/Info.plist'), 'utf8').replaceAll('__VERSION__', version));
  fs.copyFileSync(path.join(ROOT, 'portable/macos/Playroom'), path.join(contents, 'MacOS', 'Playroom'));
  fs.copyFileSync(path.join(ROOT, 'portable/macos/Stop Playroom.command'), path.join(dir, 'Stop Playroom.command'));
}

async function build(name, out, version, shasums) {
  const target = TARGETS[name];
  if ((name === 'linux' || target.mac) && WIN) throw new Error(`Build the ${name} archive on Linux or macOS`);
  const file = `${target.node}.${target.nodeArchive}`;
  console.log(`Downloading ${file}`);
  const data = await download(`${DIST}/${file}`);
  const pinned = PINNED[file];
  if (!pinned) throw new Error(`No pinned SHA-256 for ${file}: update PINNED when changing NODE_VERSION`);
  verify(data, pinned);
  verify(data, checksumFor(shasums, file));

  const work = fs.mkdtempSync(path.join(out, '.work-'));
  const downloaded = path.join(work, file);
  fs.writeFileSync(downloaded, data);
  const wanted = [`${target.node}/${target.binary}`, `${target.node}/LICENSE`];
  if (target.nodeArchive === 'zip' && !WIN) execFileSync('unzip', ['-q', downloaded, ...wanted, '-d', work]);
  else execFileSync(TAR, ['-xf', downloaded, '-C', work, ...wanted]);

  const folder = `Playroom-${version}-${target.label}`;
  const dir = path.join(out, folder);
  fs.rmSync(dir, { recursive: true, force: true });
  // macOS: everything inside Playroom.app; elsewhere: next to the launcher
  const base = target.mac ? path.join(dir, 'Playroom.app', 'Contents', 'Resources') : dir;
  fs.mkdirSync(path.join(base, 'runtime'), { recursive: true });
  fs.copyFileSync(path.join(work, wanted[0]), path.join(base, 'runtime', target.runtime));
  fs.copyFileSync(path.join(work, wanted[1]), path.join(base, 'runtime', 'LICENSE'));
  for (const f of ['server.js', 'package.json', 'LICENSE', 'src', 'public']) copy(f, path.join(base, 'app', f));
  copy('portable/launcher.js', path.join(base, 'app', 'portable', 'launcher.js'));
  copy('portable/update.js', path.join(base, 'app', 'portable', 'update.js'));
  if (fs.existsSync(path.join(ROOT, 'portable/update-key.pem'))) copy('portable/update-key.pem', path.join(base, 'app', 'portable', 'update-key.pem'));
  for (const f of ['GUIDE.md', 'GUIDE_fr.md']) copy(`portable/${f}`, path.join(dir, f));
  if (name === 'linux') copy('portable/linux', dir);
  else if (target.mac) addMacApp(dir);
  else compileWindows(dir);
  if (name === 'linux') for (const f of ['playroom.sh', 'runtime/node']) fs.chmodSync(path.join(dir, f), 0o755);
  if (target.mac) for (const f of ['Playroom.app/Contents/MacOS/Playroom', 'Playroom.app/Contents/Resources/runtime/node', 'Stop Playroom.command']) fs.chmodSync(path.join(dir, f), 0o755);

  const archive = path.join(out, `${folder}.${target.archive}`);
  fs.rmSync(archive, { force: true });
  if (target.archive === 'tar.gz') execFileSync(TAR, ['-czf', archive, '-C', out, folder]);
  else if (WIN) execFileSync(TAR, ['-a', '-cf', archive, '-C', out, folder]);
  else execFileSync('zip', ['-qry', archive, folder], { cwd: out });
  fs.rmSync(work, { recursive: true, force: true });
  console.log(`Built ${archive}`);
}

async function main(args) {
  const at = args.indexOf('--out');
  const out = path.resolve(at >= 0 ? args[at + 1] : path.join(ROOT, 'dist'));
  const names = args.filter((a) => TARGETS[a]);
  fs.mkdirSync(out, { recursive: true });
  const { version } = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const shasums = (await download(`${DIST}/SHASUMS256.txt`)).toString('utf8');
  for (const name of names.length ? names : WIN ? ['windows'] : Object.keys(TARGETS)) await build(name, out, version, shasums);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}
