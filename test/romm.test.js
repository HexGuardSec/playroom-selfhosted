// RomM connector against a fake RomM server: pagination, mapping, errors
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PORT = 20000 + Math.floor(Math.random() * 1000);
const BASE = `http://127.0.0.1:${PORT}`;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'playroom-romm-'));
const TOKEN = `rmm_${'ab12'.repeat(16)}`;
let proc;
let logs = '';
let session = '';
let romm;
let rommUrl;
const seen = [];

// Play sessions: 'ok', 403 (token without the permission), 404 (RomM before 4.9) or 500
let playMode = 403;
const session_ = (id, rom_id, start_time, minutes) => ({ id, rom_id, start_time, end_time: new Date(Date.parse(`${start_time.replace(/Z$/, '')}Z`) + minutes * 60000).toISOString(), duration_ms: minutes * 60000 });
// Two pages: 1000 one-minute sessions on ROM 6, then the rest
const SESSIONS = [
  ...Array.from({ length: 1000 }, (_, i) => session_(i + 1, 6, '2026-09-10T12:00:00Z', 1)),
  session_(1001, 4, '2026-11-02T12:00:00Z', 90),
  session_(1002, 4, '2026-11-03T12:00:00', 30), // no time zone: UTC
  session_(1003, 901, '2026-11-04T12:00:00Z', 60), // another version of ROM 5
  session_(1004, 7, '2026-11-05T12:00:00Z', 1),
  session_(1005, null, '2026-11-05T12:00:00Z', 60),
  session_(1001, 4, '2026-11-02T12:00:00Z', 90), // shifted between two pages
];

// 620 games: two pages of 500 on a recent RomM
const ROMS = Array.from({ length: 620 }, (_, i) => ({
  id: i + 1,
  name: `Game ${String(i + 1).padStart(3, '0')}`,
  platform_id: i % 2 ? 2 : 1,
  url_cover: i === 0 ? 'https://images.igdb.com/igdb/image/upload/t_cover_big/abc.jpg' : i === 1 ? 'http://lan.example/cover.jpg' : null,
  igdb_id: i === 0 ? 1234 : null,
  sibling_roms: i === 4 ? [{ id: 901 }, { id: 6 }] : [],
  rom_user: i === 2 ? { hidden: true } : i === 3 ? { status: 'completed_100', last_played: '2026-10-01T12:00:00Z' } : i === 4 ? { completion: 100 } : {},
}));

const req = (method, url, body) =>
  fetch(BASE + url, { method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(session ? { Cookie: session } : {}) }, body: body ? JSON.stringify(body) : undefined });

async function syncAndRead() {
  assert.equal((await req('POST', '/api/sync')).status, 202);
  for (let i = 0; i < 100; i++) {
    await new Promise((r) => setTimeout(r, 100));
    const st = await (await req('GET', '/api/status')).json();
    if (!st.syncing && st.platforms?.romm) return (await req('GET', '/api/library')).json();
  }
  throw new Error('sync did not finish');
}

before(async () => {
  romm = http.createServer((rq, rs) => {
    seen.push({ url: rq.url, auth: rq.headers.authorization });
    const send = (code, data) => {
      rs.writeHead(code, { 'Content-Type': 'application/json' });
      rs.end(JSON.stringify(data));
    };
    if (rq.headers.authorization !== `Bearer ${TOKEN}`) return send(401, { detail: 'Not authenticated' });
    const u = new URL(rq.url, 'http://x');
    if (u.pathname === '/api/platforms') return send(200, [{ id: 1, name: 'snes', display_name: 'Super Nintendo' }, { id: 2, name: 'gba', display_name: 'Game Boy Advance', custom_name: 'GBA' }]);
    if (u.pathname === '/api/roms') {
      const limit = Number(u.searchParams.get('limit'));
      const offset = Number(u.searchParams.get('offset'));
      return send(200, { items: ROMS.slice(offset, offset + limit), total: ROMS.length, limit, offset });
    }
    if (u.pathname === '/api/play-sessions') {
      if (playMode !== 'ok') return send(playMode, { detail: 'no' });
      const limit = Number(u.searchParams.get('limit'));
      const offset = Number(u.searchParams.get('offset'));
      return send(200, SESSIONS.slice(offset, offset + limit));
    }
    send(404, { detail: 'Not Found' });
  });
  await new Promise((r) => romm.listen(0, '127.0.0.1', r));
  rommUrl = `http://127.0.0.1:${romm.address().port}`;

  proc = spawn(process.execPath, ['server.js'], {
    cwd: path.resolve(import.meta.dirname, '..'),
    env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', DATA_DIR: dir, PRESENCE_INTERVAL_SECONDS: '0', SYNC_INTERVAL_HOURS: '0' },
  });
  proc.stdout.on('data', (d) => (logs += d));
  proc.stderr.on('data', (d) => (logs += d));
  for (let i = 0; i < 50 && !logs.includes('Listening on'); i++) await new Promise((r) => setTimeout(r, 100));
  const code = logs.match(/[A-Z2-9]{4}-[A-Z2-9]{4}/)?.[0];
  const res = await req('POST', '/api/setup', { code, username: 'owner', password: 'correct-horse-battery', settings: { visibility: 'public' } });
  session = res.headers.get('set-cookie').split(';')[0];
});
after(() => {
  proc?.kill();
  romm?.close();
});

test('RomM settings: address and token formats are checked', async () => {
  for (const rommUrlBad of ['ftp://host', 'http://user:pass@host', 'http://host/?x=1', 'javascript:alert(1)']) {
    const res = await req('PUT', '/api/settings', { rommUrl: rommUrlBad });
    assert.equal(res.status, 400, rommUrlBad);
  }
  assert.equal((await req('PUT', '/api/settings', { rommToken: 'short' })).status, 400);
  const ok = await req('PUT', '/api/settings', { rommUrl: `${rommUrl}/`, rommToken: TOKEN });
  assert.equal(ok.status, 200, await ok.clone().text());
  const s = await (await req('GET', '/api/settings')).json();
  assert.equal(s.rommUrl, rommUrl, 'trailing slash removed');
  assert.equal(s.rommToken.set, true);
  assert.ok(!JSON.stringify(s).includes(TOKEN), 'the token is never sent back');
});

test('RomM sync: every page, platforms, covers, completion, hidden games skipped', async () => {
  const lib = await syncAndRead();
  assert.equal(lib.platforms.romm.ok, true, JSON.stringify(lib.platforms.romm));
  const games = lib.games.filter((g) => g.platform === 'romm');
  assert.equal(games.length, 619, 'all pages read, the hidden game left out');
  assert.ok(!games.some((g) => g.id === 'romm-3'));
  const byId = Object.fromEntries(games.map((g) => [g.id, g]));
  assert.equal(byId['romm-1'].system, 'Super Nintendo');
  assert.equal(byId['romm-2'].system, 'GBA', 'custom platform name wins');
  assert.match(byId['romm-1'].cover, /^https:\/\/images\.igdb\.com\//);
  assert.equal(byId['romm-2'].cover, null, 'plain http covers are not used');
  assert.equal(byId['romm-4'].completed, true);
  assert.equal(byId['romm-4'].lastPlayed, '2026-10-01T12:00:00.000Z');
  assert.equal(byId['romm-5'].completed, true);
  assert.equal(byId['romm-6'].completed, false);
  assert.ok(games.every((g) => g.url === null), 'no link to the private RomM address');
  const pages = seen.filter((s) => s.url.startsWith('/api/roms'));
  assert.equal(pages.length, 2);
  assert.match(pages[0].url, /group_by_meta_id=true/);
});

test('RomM token without the play session permission: games synced as before, with a notice', async () => {
  const lib = await syncAndRead(); // playMode is 403 since the first sync
  assert.equal(lib.platforms.romm.ok, true);
  assert.equal(lib.platforms.romm.error, undefined);
  assert.equal(lib.platforms.romm.notice, 'playtime-denied');
  const games = lib.games.filter((g) => g.platform === 'romm');
  assert.equal(games.length, 619);
  assert.ok(games.every((g) => g.hours === null && !('_sessions' in g)));
});

test('RomM play sessions: every page, totals per game, last session, activity days', async () => {
  playMode = 'ok';
  seen.length = 0;
  const lib = await syncAndRead();
  assert.equal(lib.platforms.romm.notice, undefined);
  assert.deepEqual(seen.filter((s) => s.url.startsWith('/api/play-sessions')).map((s) => s.url), [
    '/api/play-sessions?limit=1000&offset=0',
    '/api/play-sessions?limit=1000&offset=1000',
  ]);
  const byId = Object.fromEntries(lib.games.map((g) => [g.id, g]));
  assert.equal(byId['romm-4'].hours, 2, 'a session seen twice counts once');
  assert.equal(byId['romm-4'].lastPlayed, '2026-11-03T12:30:00.000Z');
  assert.equal(byId['romm-5'].hours, 1, 'time of another version, not of a listed ROM');
  assert.equal(byId['romm-6'].hours, 16.7);
  assert.equal(byId['romm-7'].hours, 0.1, 'one minute is not "never launched"');
  assert.equal(byId['romm-1'].hours, null);
  assert.ok(!('_sessions' in byId['romm-4']));

  const daysOf = async (id) => Object.entries((await (await req('GET', '/api/activity')).json()).days).filter(([, d]) => id in d).map(([day, d]) => [day, d[id]]);
  const local = (iso) => new Date(iso).toLocaleDateString('sv-SE');
  assert.deepEqual(await daysOf('romm-4'), [[local('2026-11-02T12:00:00Z'), 1.5], [local('2026-11-03T12:00:00Z'), 0.5]]);
  await syncAndRead();
  assert.deepEqual(await daysOf('romm-6'), [[local('2026-09-10T12:00:00Z'), 16.7]], 'not added twice');
});

test('RomM play sessions failing: the previous playtime is kept; before RomM 4.9, none and no notice', async () => {
  playMode = 500;
  const lib = await syncAndRead();
  assert.equal(lib.platforms.romm.ok, true);
  assert.equal(lib.games.find((g) => g.id === 'romm-4').hours, 2);
  assert.ok(!logs.includes(TOKEN) && !logs.includes(rommUrl));
  playMode = 404;
  const old = await syncAndRead();
  assert.equal(old.platforms.romm.ok, true);
  assert.equal(old.platforms.romm.notice, undefined);
  assert.equal(old.games.find((g) => g.id === 'romm-4').hours, null);
});

test('RomM errors: a clear message, without the address or the token', async () => {
  assert.equal((await req('PUT', '/api/settings', { rommToken: `rmm_${'0'.repeat(64)}` })).status, 200);
  const lib = await syncAndRead();
  const st = lib.platforms.romm;
  assert.equal(st.ok, false);
  assert.match(st.error, /refused the token/);
  assert.ok(!st.error.includes('127.0.0.1') && !st.error.includes('rmm_'));
  assert.equal(lib.games.filter((g) => g.platform === 'romm').length, 619, 'the previous games are kept');

  assert.equal((await req('PUT', '/api/settings', { rommUrl: 'http://127.0.0.1:1', rommToken: TOKEN })).status, 200);
  const lib2 = await syncAndRead();
  assert.match(lib2.platforms.romm.error, /Cannot reach the RomM server/);
  assert.ok(!logs.includes(TOKEN), 'the token never appears in the logs');
});
