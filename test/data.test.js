// Tests against the real server: export, backup and restore
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import http from 'node:http';

const PORT = 19000 + Math.floor(Math.random() * 1000);
const BASE = `http://127.0.0.1:${PORT}`;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'playroom-data-'));
const STEAM_KEY = 'ABCDEF0123456789ABCDEF0123456789';
const PASSWORD = 'correct-horse-battery';
let proc;
let logs = '';
let session = '';

const req = (method, url, body, headers = {}) =>
  fetch(BASE + url, {
    method,
    headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(session ? { Cookie: session } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });

before(async () => {
  proc = spawn(process.execPath, ['server.js'], {
    cwd: path.resolve(import.meta.dirname, '..'),
    env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', DATA_DIR: dir, PRESENCE_INTERVAL_SECONDS: '0', SYNC_INTERVAL_HOURS: '0', STEAM_API_KEY: '' },
  });
  proc.stdout.on('data', (d) => (logs += d));
  proc.stderr.on('data', (d) => (logs += d));
  for (let i = 0; i < 50 && !logs.includes('Listening on'); i++) await new Promise((r) => setTimeout(r, 100));
  const code = logs.match(/[A-Z2-9]{4}-[A-Z2-9]{4}/)?.[0];
  // A Steam key without a Steam ID: saved, but no network call is made
  const res = await req('POST', '/api/setup', { code, username: 'owner', password: PASSWORD, settings: { visibility: 'private', steamApiKey: STEAM_KEY } });
  assert.equal(res.status, 200, await res.clone().text());
  session = res.headers.get('set-cookie').split(';')[0];
  // Wait for the first sync (Nintendo example file only)
  for (let i = 0; i < 50 && (await req('GET', '/api/library')).status !== 200; i++) await new Promise((r) => setTimeout(r, 100));
  // A title built to run as a formula in a spreadsheet
  assert.equal((await req('POST', '/api/nintendo', { title: '=HYPERLINK("http://x")', system: 'Switch', hours: 3 })).status, 200);
});
after(() => proc?.kill());

test('export and backup are owner only', async () => {
  for (const url of ['/api/export', '/api/export?format=csv', '/api/backup']) {
    assert.equal((await fetch(BASE + url)).status, 401, url);
  }
  assert.equal((await fetch(BASE + '/api/restore', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).status, 401);
});

test('JSON export: games and notes, no secret', async () => {
  const res = await req('GET', '/api/export');
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-disposition'), /attachment; filename="playroom-\d{4}-\d{2}-\d{2}\.json"/);
  const text = await res.text();
  const data = JSON.parse(text);
  assert.equal(data.format, 'playroom-export');
  assert.ok(data.games.some((g) => g.title.startsWith('=HYPERLINK')));
  assert.ok(!text.includes(STEAM_KEY), 'no API key in the export');
  assert.ok(!/passwordHash|scrypt\$/.test(text), 'no account data in the export');
});

test('CSV export neutralises formulas', async () => {
  const res = await req('GET', '/api/export?format=csv');
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /text\/csv/);
  const bytes = Buffer.from(await res.arrayBuffer());
  // fetch() hides the byte order mark: it is checked on the raw bytes
  assert.deepEqual([...bytes.subarray(0, 3)], [0xef, 0xbb, 0xbf]);
  const text = bytes.toString('utf8');
  assert.ok(text.includes('title,platform,'));
  assert.match(text, /\r\n"'=HYPERLINK\(""http:\/\/x""\)",nintendo,/);
});

test('Playnite import: owner only, imported, shown, removed', async () => {
  const content = 'Name,Source,Playtime\nCeleste,itch.io,3600\nHades,Epic,7200\n';
  assert.equal((await fetch(BASE + '/api/playnite', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fileName: 'a.csv', content }) })).status, 401);
  const bad = await req('POST', '/api/playnite', { fileName: 'a.csv', content: 'Foo\n1\n' });
  assert.equal(bad.status, 400);
  assert.equal((await bad.json()).error, 'playnite.columns');
  const res = await req('POST', '/api/playnite', { fileName: 'a.csv', content });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { imported: 2, skipped: 0, importedAt: (await (await req('GET', '/api/playnite')).json()).importedAt });
  let lib;
  for (let i = 0; i < 50; i++) {
    await new Promise((r) => setTimeout(r, 100));
    lib = await (await req('GET', '/api/library')).json();
    if (lib.games?.some((g) => g.id.startsWith('playnite-'))) break;
  }
  assert.deepEqual(lib.games.filter((g) => g.id.startsWith('playnite-')).map((g) => [g.title, g.store, g.hours]).sort(), [['Celeste', 'itch', 1], ['Hades', 'epic', 2]]);
  assert.equal((await req('DELETE', '/api/playnite')).status, 200);
  assert.equal((await (await req('GET', '/api/playnite')).json()).importedAt, null);
});

test('webhook: saved as a secret, test message delivered', async () => {
  const received = [];
  const hook = http.createServer((rq, rs) => {
    let body = '';
    rq.on('data', (c) => (body += c));
    rq.on('end', () => {
      received.push({ url: rq.url, body });
      rs.writeHead(204).end();
    });
  });
  await new Promise((r) => hook.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${hook.address().port}/hook/SECRET-TOKEN-123`;
  try {
    assert.equal((await req('POST', '/api/webhook/test')).status, 400, 'not set up yet');
    assert.equal((await req('PUT', '/api/settings', { webhookType: 'json', webhookUrl: 'not a url' })).status, 400);
    assert.equal((await req('PUT', '/api/settings', { webhookEvents: 'achievements,hack' })).status, 400);
    const ok = await req('PUT', '/api/settings', { webhookType: 'discord', webhookUrl: url, webhookEvents: 'platinum,completed' });
    assert.equal(ok.status, 200);
    const s = await ok.json();
    assert.equal(s.webhookUrl.set, true);
    assert.ok(!JSON.stringify(s).includes('SECRET-TOKEN-123'), 'the address is never sent back');
    assert.equal((await req('POST', '/api/webhook/test')).status, 200);
    assert.equal(received.length, 1);
    assert.equal(received[0].url, '/hook/SECRET-TOKEN-123');
    assert.match(JSON.parse(received[0].body).content, /Test from Playroom/);
  } finally {
    hook.close();
  }
  // Endpoint down: a clear error, without the address
  const down = await req('POST', '/api/webhook/test');
  assert.equal(down.status, 502);
  assert.ok(!(await down.text()).includes('SECRET-TOKEN-123'));
  assert.equal((await req('PUT', '/api/settings', { webhookType: 'off', webhookUrl: '' })).status, 200);
});

let archive;
test('backup: gzipped JSON with the account, without the sessions', async () => {
  const res = await req('GET', '/api/backup');
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('content-type'), 'application/gzip');
  archive = JSON.parse(zlib.gunzipSync(Buffer.from(await res.arrayBuffer())).toString('utf8'));
  assert.equal(archive.format, 'playroom-backup');
  assert.ok(archive.files['account.json'].passwordHash.startsWith('scrypt$'));
  assert.equal(archive.files['settings.json'].steamApiKey, STEAM_KEY);
  assert.ok(!('sessions.json' in archive.files));
});

test('restore: wrong password and broken archives change nothing', async () => {
  assert.equal((await req('POST', '/api/restore', { password: 'wrong-password!', backup: archive })).status, 403);
  const bad = async (backup, code) => {
    const res = await req('POST', '/api/restore', { password: PASSWORD, backup });
    assert.equal(res.status, 400);
    assert.equal((await res.json()).error, code);
  };
  await bad({ hello: 'world' }, 'backup.format');
  await bad({ ...archive, version: 99 }, 'backup.version');
  await bad({ ...archive, files: { ...archive.files, '../server.js': {} } }, 'backup.content');
  await bad({ ...archive, files: { ...archive.files, 'notes.json': { __proto__: null, 'bad id': {} } } }, 'backup.content');
  await bad({ ...archive, files: { ...archive.files, 'account.json': { username: 'x' } } }, 'backup.account');
  assert.equal((await req('GET', '/api/settings')).status, 200, 'still signed in');
});

test('restore replaces the data and signs everybody out', async () => {
  const changed = structuredClone(archive);
  changed.files['settings.json'].museumName = 'Restored museum';
  const res = await req('POST', '/api/restore', { password: PASSWORD, backup: changed });
  assert.equal(res.status, 200, await res.clone().text());
  assert.match(res.headers.get('set-cookie'), /Max-Age=0/);
  assert.equal((await req('GET', '/api/settings')).status, 401, 'the old session is closed');
  const login = await req('POST', '/api/login', { username: 'owner', password: PASSWORD });
  assert.equal(login.status, 200);
  session = login.headers.get('set-cookie').split(';')[0];
  const settings = await (await req('GET', '/api/settings')).json();
  assert.equal(settings.museumName, 'Restored museum');
  assert.equal(settings.steamApiKey.set, true);
});
