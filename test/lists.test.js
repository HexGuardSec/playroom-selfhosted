// Tests against the real server: wishlist, collections, backup and export of both
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';

const PORT = 20000 + Math.floor(Math.random() * 1000);
const BASE = `http://127.0.0.1:${PORT}`;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'playroom-lists-'));
const PASSWORD = 'correct-horse-battery';
let proc;
let logs = '';
let session = '';

const req = (method, url, body, { auth = true, headers = {} } = {}) =>
  fetch(BASE + url, {
    method,
    headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(auth && session ? { Cookie: session } : {}), ...headers },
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
  const res = await req('POST', '/api/setup', { code, username: 'owner', password: PASSWORD, settings: { visibility: 'public' } }, { auth: false });
  assert.equal(res.status, 200, await res.clone().text());
  session = res.headers.get('set-cookie').split(';')[0];
  for (let i = 0; i < 50 && (await req('GET', '/api/library')).status !== 200; i++) await new Promise((r) => setTimeout(r, 100));
});
after(() => proc?.kill());

test('changes are owner only and same origin', async () => {
  for (const [m, u] of [['POST', '/api/wishlist'], ['POST', '/api/collections'], ['PUT', '/api/collections/col-aaaaaaaaaaaa'], ['DELETE', '/api/wishlist/wish-aaaaaaaaaaaa']]) {
    assert.equal((await req(m, u, m === 'DELETE' ? undefined : { title: 'x', name: 'x' }, { auth: false })).status, 401, `${m} ${u}`);
  }
  const cross = await req('POST', '/api/wishlist', { title: 'x' }, { headers: { Origin: 'https://evil.example' } });
  assert.equal(cross.status, 403);
});

let wishId;
test('wishlist: add, validate, edit, appear in the library, remove', async () => {
  assert.equal((await req('POST', '/api/wishlist', {})).status, 400, 'title required');
  const res = await req('POST', '/api/wishlist', {
    title: '  Silksong  ', system: 'PC', releaseDate: '2027-02-30', cover: 'http://insecure.example/c.jpg', igdbId: 12, note: 'Day one',
  });
  assert.equal(res.status, 200);
  const { wish } = await res.json();
  wishId = wish.id;
  assert.match(wishId, /^wish-[a-f0-9]{12}$/);
  assert.equal(wish.title, 'Silksong');
  assert.equal(wish.releaseDate, null, 'an impossible date is dropped');
  assert.equal(wish.cover, null, 'only https covers');
  assert.equal(wish.igdbId, 12);

  const put = await req('PUT', `/api/wishlist/${wishId}`, { releaseDate: '2030-01-15', note: null });
  assert.equal(put.status, 200);
  const edited = (await put.json()).wish;
  assert.equal(edited.releaseDate, '2030-01-15');
  assert.equal(edited.note, null);
  assert.equal(edited.title, 'Silksong', 'untouched fields are kept');

  const lib = await (await req('GET', '/api/library')).json();
  assert.deepEqual(lib.wishlist.map((w) => w.id), [wishId]);

  assert.equal((await req('PUT', '/api/wishlist/wish-ffffffffffff', { title: 'x' })).status, 404);
  assert.equal((await req('PUT', '/api/wishlist/not-an-id', { title: 'x' })).status, 400);
  assert.equal((await req('POST', `/api/wishlist/${wishId}`, { title: 'x' })).status, 400, 'POST takes no id');
});

let colId;
test('collections: create, order, close, reopen', async () => {
  assert.equal((await req('POST', '/api/collections', { name: '   ' })).status, 400);
  assert.equal((await req('POST', '/api/collections', { name: 'x', games: ['__proto__'] })).status, 400, 'invalid game id');
  assert.equal((await req('POST', '/api/collections', { name: 'x', games: ['steam-1', 'steam-1'] })).status, 400, 'a game only once');

  const res = await req('POST', '/api/collections', { name: 'Zelda marathon', description: 'Retro', games: ['nintendo-a', 'nintendo-b'] });
  assert.equal(res.status, 200);
  const { collection } = await res.json();
  colId = collection.id;
  assert.match(colId, /^col-[a-f0-9]{12}$/);
  assert.deepEqual(collection.games, ['nintendo-a', 'nintendo-b']);
  assert.equal(collection.closedAt, null);

  let c = (await (await req('PUT', `/api/collections/${colId}`, { games: ['nintendo-b', 'nintendo-a', 'nintendo-c'] })).json()).collection;
  assert.deepEqual(c.games, ['nintendo-b', 'nintendo-a', 'nintendo-c']);
  assert.equal(c.name, 'Zelda marathon', 'untouched fields are kept');

  c = (await (await req('PUT', `/api/collections/${colId}`, { closed: true })).json()).collection;
  assert.ok(c.closedAt);
  const firstClose = c.closedAt;
  c = (await (await req('PUT', `/api/collections/${colId}`, { closed: true })).json()).collection;
  assert.equal(c.closedAt, firstClose, 'closing twice keeps the first date');
  assert.equal((await req('PUT', `/api/collections/${colId}`, { closed: 'yes' })).status, 400);
  c = (await (await req('PUT', `/api/collections/${colId}`, { closed: false })).json()).collection;
  assert.equal(c.closedAt, null);

  const lib = await (await req('GET', '/api/library')).json();
  assert.deepEqual(lib.collections.map((x) => x.id), [colId]);
  assert.equal((await req('PUT', '/api/collections/col-ffffffffffff', { name: 'x' })).status, 404);
});

test('export and backup carry both lists, restore validates them', async () => {
  const exp = await (await req('GET', '/api/export')).json();
  assert.equal(exp.wishlist.length, 1);
  assert.equal(exp.collections.length, 1);

  const archive = JSON.parse(zlib.gunzipSync(Buffer.from(await (await req('GET', '/api/backup')).arrayBuffer())).toString('utf8'));
  assert.equal(archive.files['wishlist.json'].length, 1);
  assert.equal(archive.files['collections.json'][0].id, colId);

  const bad = structuredClone(archive);
  bad.files['collections.json'][0].games = ['__proto__'];
  const post = (a) => req('POST', '/api/restore', { password: PASSWORD, backup: a });
  const refused = await post(bad);
  assert.equal(refused.status, 400);
  assert.equal((await refused.json()).error, 'backup.content');
  assert.equal((await (await req('GET', '/api/library')).json()).collections.length, 1, 'nothing changed');

  // A wish removed, then restored from the backup
  assert.equal((await req('DELETE', `/api/wishlist/${wishId}`)).status, 200);
  assert.equal((await (await req('GET', '/api/library')).json()).wishlist.length, 0);
  const ok = await post(archive);
  assert.equal(ok.status, 200, await ok.clone().text());
});

test('delete', async () => {
  // The restore closed every session: sign in again
  const login = await req('POST', '/api/login', { username: 'owner', password: PASSWORD }, { auth: false });
  assert.equal(login.status, 200);
  session = login.headers.get('set-cookie').split(';')[0];
  const lib = await (await req('GET', '/api/library')).json();
  assert.equal(lib.wishlist.length, 1, 'the wish came back with the backup');
  assert.equal((await req('DELETE', `/api/wishlist/${lib.wishlist[0].id}`)).status, 200);
  assert.equal((await req('DELETE', `/api/collections/${colId}`)).status, 200);
  assert.equal((await req('DELETE', `/api/collections/${colId}`)).status, 404);
  const after = await (await req('GET', '/api/library')).json();
  assert.deepEqual([after.wishlist, after.collections], [[], []]);
});
