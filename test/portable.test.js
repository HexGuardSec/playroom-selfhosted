// Portable version: setup code and local launcher
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'playroom-portable-'));

test('setup code: a well formed SETUP_CODE is used, anything else is ignored', async () => {
  process.env.SETUP_CODE = ' abcd-ef23 ';
  const given = await import('../src/auth.js?given');
  assert.equal(given.getSetupCode(), 'ABCD-EF23');
  process.env.SETUP_CODE = '1111';
  const ignored = await import('../src/auth.js?ignored');
  assert.match(ignored.getSetupCode(), /^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  delete process.env.SETUP_CODE;
});

test('launcher: data outside the program folder, local only, private by default', async () => {
  const { dataDirFor, portableEnv, newSetupCode } = await import('../portable/launcher.js');
  assert.equal(dataDirFor('win32', { LOCALAPPDATA: 'C:\\L' }, 'C:\\U'), path.join('C:\\L', 'Playroom'));
  assert.equal(dataDirFor('linux', {}, '/home/a'), path.join('/home/a', '.local', 'share', 'playroom'));
  assert.equal(dataDirFor('linux', { XDG_DATA_HOME: '/x' }, '/home/a'), path.join('/x', 'playroom'));
  const env = portableEnv({ HOST: '0.0.0.0', TRUST_PROXY: 'true', DEMO: 'true' }, { port: 8081, dataDir: '/d', code: 'ABCD-EF23' });
  assert.deepEqual([env.HOST, env.PORT, env.DATA_DIR, env.SETUP_CODE], ['127.0.0.1', '8081', '/d', 'ABCD-EF23']);
  assert.deepEqual([env.TRUST_PROXY, env.VISIBILITY], ['false', 'private']);
  assert.match(newSetupCode(), /^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
});

test('launcher: a busy port is skipped', async () => {
  const { findPort } = await import('../portable/launcher.js');
  const busy = net.createServer();
  await new Promise((r) => busy.listen(0, '127.0.0.1', r));
  const { port } = busy.address();
  try {
    const free = await findPort(port);
    assert.notEqual(free, port);
    assert.ok(free > port);
  } finally {
    busy.close();
  }
});

test('build: a download must match the published SHA-256', async () => {
  const { checksumFor, verify, toCrlf } = await import('../scripts/build-portable.mjs');
  assert.equal(toCrlf('a\nb\r\nc'), 'a\r\nb\r\nc');
  const sums = `${'a'.repeat(64)}  node-v1-linux-x64.tar.gz\n${'b'.repeat(64)}  node-v1-win-x64.zip\n`;
  assert.equal(checksumFor(sums, 'node-v1-win-x64.zip'), 'b'.repeat(64));
  assert.throws(() => checksumFor(sums, 'node-v1-win-x64.7z'));
  assert.throws(() => verify(Buffer.from('tampered'), 'a'.repeat(64)));
});

test('launcher: --background starts without opening the browser', async () => {
  const { wantsBrowser } = await import('../portable/launcher.js');
  assert.equal(wantsBrowser(['node', 'launcher.js']), true);
  assert.equal(wantsBrowser(['node', 'launcher.js', '--background']), false);
});

test('update: only a genuine, newer, expected archive is accepted', async () => {
  const crypto = await import('node:crypto');
  const { verifyUpdate, manifestText, archiveName, unsafeEntries } = await import('../portable/update.js');
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const other = crypto.generateKeyPairSync('ed25519');
  const archive = Buffer.from('archive bytes');
  const sha256 = crypto.createHash('sha256').update(archive).digest('hex');
  const make = (version, key = privateKey) => {
    const file = archiveName(version, 'win32');
    return { version, file, sha256, signature: crypto.sign(null, Buffer.from(manifestText({ version, file, sha256 })), key).toString('base64') };
  };
  const ok = (manifest, extra = {}) => verifyUpdate({ manifest, archive, publicKey, current: '2.1.0', platform: 'win32', ...extra });
  assert.equal(ok(make('2.1.1')), '2.1.1');
  assert.throws(() => ok(make('2.1.0')), /newer/);
  assert.throws(() => ok(make('2.0.9')), /newer/);
  assert.throws(() => ok(make('2.1.1', other.privateKey)), /signature/);
  assert.throws(() => ok({ ...make('2.1.1'), file: 'evil.zip' }), /file name/);
  assert.throws(() => ok(make('2.1.1'), { archive: Buffer.from('tampered') }), /Checksum/);
  assert.throws(() => ok(make('2.1.1'), { publicKey: null }), /disabled/);
  const root = 'Playroom-2.1.1-windows-x64/';
  assert.deepEqual(unsafeEntries([`${root}app/a.js`, `${root}Playroom.cmd`], '2.1.1', 'win32'), []);
  assert.equal(unsafeEntries([`${root}../x`, '/etc/x', 'C:/x', 'other/x', `${root}a\\..\\b`], '2.1.1', 'win32').length, 5);
});

test('update: the new app replaces the old one, or the old one is restored', async () => {
  const { swapApp } = await import('../portable/update.js');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'playroom-swap-'));
  const app = (p, version, server = true) => {
    fs.mkdirSync(p, { recursive: true });
    fs.writeFileSync(path.join(p, 'package.json'), JSON.stringify({ version }));
    if (server) fs.writeFileSync(path.join(p, 'server.js'), '');
  };
  app(path.join(dir, 'app'), '2.1.0');
  app(path.join(dir, 'bad'), '9.9.9');
  assert.throws(() => swapApp(dir, path.join(dir, 'bad'), '2.1.1'), /restored/);
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'app', 'package.json'))).version, '2.1.0');
  app(path.join(dir, 'good'), '2.1.1');
  swapApp(dir, path.join(dir, 'good'), '2.1.1');
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'app', 'package.json'))).version, '2.1.1');
  assert.ok(fs.existsSync(path.join(dir, 'app.old')));
});

test('server on this computer only: a foreign Host name is refused (DNS rebinding)', async () => {
  const { spawn } = await import('node:child_process');
  const http = await import('node:http');
  const port = 20000 + Math.floor(Math.random() * 20000);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'playroom-host-'));
  const child = spawn(process.execPath, ['server.js'], {
    env: { ...process.env, HOST: '127.0.0.1', PORT: String(port), DATA_DIR: dir, DEMO: 'false', UPDATE_CHECK: 'false' },
    stdio: 'ignore',
  });
  const get = (host) => new Promise((resolve, reject) => {
    const r = http.request({ port, host: '127.0.0.1', path: '/api/me', headers: { Host: host } }, (res) => { res.resume(); resolve(res.statusCode); });
    r.on('error', reject);
    r.end();
  });
  try {
    for (let i = 0; i < 50; i++) {
      try { await get('127.0.0.1'); break; } catch { await new Promise((r) => setTimeout(r, 100)); }
    }
    assert.equal(await get(`localhost:${port}`), 200);
    assert.equal(await get(`127.0.0.1:${port}`), 200);
    assert.equal(await get('evil.example'), 421);
    assert.equal(await get(`evil.example:${port}`), 421);
  } finally {
    child.kill();
  }
});

test('macOS: data folder in Application Support, targets and checksums pinned', async () => {
  const { dataDirFor } = await import('../portable/launcher.js');
  assert.equal(dataDirFor('darwin', {}, '/Users/x'), path.join('/Users/x', 'Library', 'Application Support', 'Playroom'));
  const src = fs.readFileSync(new URL('../scripts/build-portable.mjs', import.meta.url), 'utf8');
  for (const f of ['node-v24.23.0-darwin-arm64.tar.gz', 'node-v24.23.0-darwin-x64.tar.gz']) assert.match(src, new RegExp(`'${f}': '[0-9a-f]{64}'`));
  assert.match(src, /'macos-arm64':/);
  assert.match(src, /'macos-x64':/);
  const plist = fs.readFileSync(new URL('../portable/macos/Info.plist', import.meta.url), 'utf8');
  assert.match(plist, /__VERSION__/);
});
