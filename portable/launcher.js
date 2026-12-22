// Portable Playroom: runs the server on this computer only, then opens the browser.
//   node portable/launcher.js           start, or open the running instance
//   node portable/launcher.js --stop    stop the running instance
import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FIRST_PORT = 8080;

/** Outside the program folder, so that an update can never erase the collection */
export function dataDirFor(platform = process.platform, env = process.env, home = os.homedir()) {
  if (env.PLAYROOM_DATA) return env.PLAYROOM_DATA;
  if (platform === 'win32') return path.join(env.LOCALAPPDATA || path.join(home, 'AppData', 'Local'), 'Playroom');
  if (platform === 'darwin') return path.join(home, 'Library', 'Application Support', 'Playroom');
  return path.join(env.XDG_DATA_HOME || path.join(home, '.local', 'share'), 'playroom');
}

export function newSetupCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const pick = () => Array.from({ length: 4 }, () => alphabet[crypto.randomInt(alphabet.length)]).join('');
  return `${pick()}-${pick()}`;
}

/** Server settings forced by the portable version: never reachable from the network */
export function portableEnv(env, { port, dataDir, code }) {
  return {
    ...env,
    HOST: '127.0.0.1',
    PORT: String(port),
    DATA_DIR: dataDir,
    SETUP_CODE: code,
    TRUST_PROXY: 'false',
    DEMO: env.PLAYROOM_DEMO === 'true' ? 'true' : 'false',
    VISIBILITY: 'private',
  };
}

const connects = (port) => new Promise((resolve) => {
  const s = net.connect({ port, host: '127.0.0.1' });
  s.once('connect', () => { s.destroy(); resolve(true); });
  s.once('error', () => resolve(false));
});

const listens = (port) => new Promise((resolve) => {
  const s = net.createServer();
  s.once('error', () => resolve(false));
  s.listen(port, '127.0.0.1', () => s.close(() => resolve(true)));
});

export async function findPort(first = FIRST_PORT) {
  for (let port = first; port < first + 50 && port < 65536; port++) {
    if (!(await connects(port)) && (await listens(port))) return port;
  }
  throw new Error('No free port found');
}

/** The instance described by the lock file, only if it still answers like Playroom */
async function runningInstance(lockFile) {
  try {
    const lock = JSON.parse(fs.readFileSync(lockFile, 'utf8'));
    const res = await fetch(`http://127.0.0.1:${lock.port}/api/me`, { signal: AbortSignal.timeout(3000) });
    const me = await res.json();
    return typeof me.setup === 'boolean' && typeof me.demo === 'boolean' ? { ...lock, setup: me.setup } : null;
  } catch {
    return null;
  }
}

/** --background (start with the computer): keep running without opening the browser */
export const wantsBrowser = (argv = process.argv) => !argv.includes('--background');

function openBrowser(url) {
  if (process.env.PLAYROOM_NO_BROWSER || !wantsBrowser()) return;
  const [cmd, args] = process.platform === 'win32' ? ['rundll32', ['url.dll,FileProtocolHandler', url]]
    : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
  const child = spawn(cmd, args, { stdio: 'ignore', detached: true });
  child.on('error', () => console.log(`Open ${url}`));
  child.unref();
}

// The code travels in the fragment: the browser never sends it over the network
const address = (port, code, setup) => `http://127.0.0.1:${port}/${setup ? `#setup=${code}` : ''}`;

/** The window is hidden: keep the messages of the last run in a file */
function logToFile(file) {
  fs.writeFileSync(file, '', { mode: 0o600 });
  for (const stream of [process.stdout, process.stderr]) {
    const write = stream.write.bind(stream);
    stream.write = (chunk, ...rest) => {
      try { fs.appendFileSync(file, chunk); } catch {}
      return write(chunk, ...rest);
    };
  }
}

async function main() {
  const dataDir = dataDirFor();
  fs.mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  const lockFile = path.join(dataDir, 'launcher.json');
  const running = await runningInstance(lockFile);

  if (process.argv.includes('--stop')) {
    if (running) process.kill(running.pid);
    fs.rmSync(lockFile, { force: true });
    console.log(running ? 'Playroom stopped' : 'Playroom is not running');
    return;
  }
  if (running) return openBrowser(address(running.port, running.code, running.setup));

  logToFile(path.join(dataDir, 'playroom.log'));
  const port = await findPort();
  const code = newSetupCode();
  Object.assign(process.env, portableEnv(process.env, { port, dataDir, code }));
  await import(pathToFileURL(path.join(APP, 'server.js')).href);

  fs.writeFileSync(lockFile, JSON.stringify({ pid: process.pid, port, code }), { mode: 0o600 });
  process.on('exit', () => fs.rmSync(lockFile, { force: true }));
  for (let i = 0; i < 50 && !(await connects(port)); i++) await new Promise((r) => setTimeout(r, 100));
  const { hasAccount } = await import('../src/auth.js');
  openBrowser(address(port, code, !hasAccount()));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
