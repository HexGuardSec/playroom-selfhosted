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
