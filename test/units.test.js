// Module tests, without network or server
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'playroom-units-'));
process.env.STEAM_API_KEY = 'SECRETSTEAMKEY1234567890ABCDEF00';
const { safeUrl, scrub, normTitle } = await import('../src/util.js');
const notes = await import('../src/notes.js');
const settings = await import('../src/settings.js');
const auth = await import('../src/auth.js');
const { mergeVersions } = await import('../src/connectors/playstation.js');
const nintendo = await import('../src/connectors/nintendo.js');
const { config } = await import('../src/config.js');
const playnite = await import('../src/connectors/playnite.js');
const romm = await import('../src/connectors/romm.js');
const notify = await import('../src/notify.js');

test('URLs lose their query string (API keys) in messages', () => {
  assert.equal(safeUrl('https://api.example.com/v1/x?key=SECRET&id=1'), 'https://api.example.com/v1/x');
  assert.ok(!scrub('error SECRETSTEAMKEY1234567890ABCDEF00 here').includes('SECRETSTEAMKEY'));
});

test('game ids: reserved JavaScript names are rejected', () => {
  for (const bad of ['__proto__', 'constructor', 'prototype', '', 'steam-' + 'x'.repeat(200), 'nope']) assert.equal(notes.validGameId(bad), false, bad);
  for (const ok of ['steam-1245620', 'psn-PPSA01234_00', 'nintendo-the-legend-of-zelda']) assert.equal(notes.validGameId(ok), true, ok);
  assert.throws(() => notes.saveNote('__proto__', { tier: 'S' }));
  assert.equal(Object.getPrototypeOf(notes.readNotes()), null);
});

test('notes: values are cleaned and bounded', () => {
  const n = notes.saveNote('steam-1', { tier: 'Z', rating: 12, status: 'hacked', review: 'x'.repeat(3000), cover: 'javascript:alert(1)' });
  assert.equal(n.tier, null);
  assert.equal(n.rating, 10);
  assert.equal(n.status, null);
  assert.equal(n.review.length, 2000);
  assert.equal(n.cover, null);
  assert.equal(notes.saveNote('steam-1', {}), null);
  assert.equal(notes.saveNote('steam-2', { mode: 'both' }).mode, 'both', 'solo + online');
  assert.equal(notes.saveNote('steam-2', { mode: 'coop' }).mode, 'coop');
  assert.equal(notes.saveNote('steam-2', { mode: 'pvp', rating: 5 }).mode, null, 'unknown type refused');
  notes.saveNote('steam-2', {});
});

test('settings: formats checked, secrets never returned', () => {
  settings.loadSettings();
  assert.deepEqual(settings.updateSettings({ steamApiKey: 'not a key' }), ['steamApiKey']);
  assert.deepEqual(settings.updateSettings({ visibility: 'everyone' }), ['visibility']);
  assert.deepEqual(settings.updateSettings({ steamApiKey: 'ABCDEF0123456789ABCDEF0123456789', visibility: 'private' }), []);
  const pub = settings.publicSettings();
  assert.deepEqual(pub.steamApiKey, { set: true, hint: '…6789' });
  assert.equal(config.visibility, 'private');
  assert.ok(!JSON.stringify(pub).includes('ABCDEF0123456789ABCDEF0123456789'));
  const mode = fs.statSync(path.join(process.env.DATA_DIR, 'settings.json')).mode & 0o777;
  assert.equal(mode, 0o600);
});

test('account: setup code, password, sessions', async () => {
  assert.equal(auth.hasAccount(), false);
  const code = auth.getSetupCode();
  assert.match(code, /^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  assert.equal(auth.checkSetupCode('AAAA-AAAA'), false);
  assert.equal(auth.checkSetupCode(code.toLowerCase()), true);
  await auth.createAccount('owner', 'correct-horse-battery');
  assert.equal(auth.getSetupCode(), null);
  await assert.rejects(auth.createAccount('someone', 'correct-horse-battery'));
  assert.ok(!fs.readFileSync(path.join(process.env.DATA_DIR, 'account.json'), 'utf8').includes('correct-horse-battery'));
  assert.equal(await auth.checkLogin('Owner', 'correct-horse-battery'), true);
  assert.equal(await auth.checkLogin('owner', 'wrong-password'), false);
  assert.equal(await auth.checkLogin('nobody', 'correct-horse-battery'), false);
  const s = auth.createSession();
  assert.equal(auth.checkSession(s), true);
  assert.equal(auth.checkSession('faux'), false);
  assert.ok(!fs.readFileSync(path.join(process.env.DATA_DIR, 'sessions.json'), 'utf8').includes(s));
  assert.equal(await auth.changePassword('wrong-password', 'another-long-password'), false);
  assert.equal(await auth.changePassword('correct-horse-battery', 'another-long-password'), true);
  assert.equal(auth.checkSession(s), false, 'changing the password closes every session');
  assert.equal(auth.validUsername('a'), false);
  assert.equal(auth.validPassword('short'), false);
});

test('PlayStation: PS4 and PS5 versions are merged', () => {
  const r = mergeVersions([
    { id: 'psn-A', title: 'Fall Guys', system: 'PS5', hours: 28, achievements: { unlocked: 20, total: 35, percent: 57 } },
    { id: 'psn-B', title: 'Fall Guys', system: 'PS4', hours: 28, achievements: { unlocked: 19, total: 35, percent: 54 } },
    { id: 'psn-C', title: 'Astro Bot', system: 'PS5', hours: 5 },
  ]);
  assert.equal(r.length, 2);
  assert.equal(r[0].system, 'PS5 / PS4');
  assert.equal(r[0].achievements.unlocked, 20);
  assert.deepEqual(r[0].altIds, ['psn-B']);
});

test('Nintendo: add, duplicate, unknown console, delete', () => {
  const dir = process.env.DATA_DIR;
  const id = nintendo.upsertNintendo(dir, { title: 'Mario Kart World', system: 'Switch 2', hours: 31.5 });
  assert.equal(id, 'nintendo-mario-kart-world');
  assert.throws(() => nintendo.upsertNintendo(dir, { title: 'Mario Kart World' }), /already exists/);
  assert.throws(() => nintendo.upsertNintendo(dir, { title: 'X', system: 'PS9' }), /console/);
  assert.throws(() => nintendo.upsertNintendo(dir, { title: '™' }), /title/);
  nintendo.removeNintendo(dir, id);
  assert.equal(nintendo.syncNintendo(dir).games.some((g) => g.id === id), false);
  assert.equal(normTitle('Overwatch® 2'), 'overwatch 2');
});

test('Xbox: an unexpected OpenXBL response is an error, not an empty library', async () => {
  const { syncXbox } = await import('../src/connectors/xbox.js');
  const realFetch = globalThis.fetch;
  const reply = (byPath) => async (url) => {
    const body = byPath(new URL(url).pathname);
    return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  try {
    globalThis.fetch = reply(() => ({ error_message: 'Invalid API key' }));
    await assert.rejects(syncXbox({ openxblKey: 'k', playtimeMaxTitles: 0 }), /Unexpected OpenXBL response \(Invalid API key\)/);

    const title = { titleId: '1', name: 'Sea of Thieves', type: 'Game', devices: ['PC'], achievement: { totalGamerscore: 5000 }, titleHistory: {} };
    globalThis.fetch = reply((p) =>
      p.endsWith('/account')
        ? { content: { profileUsers: [{ settings: [{ id: 'Gamertag', value: 'Tester' }] }] } }
        : { content: { titles: [title, { ...title, titleId: '2', type: 'App' }] } }
    );
    const res = await syncXbox({ openxblKey: 'k', playtimeMaxTitles: 0 });
    assert.equal(res.games.length, 1);
    assert.equal(res.games[0].title, 'Sea of Thieves');
    assert.equal(res.profile.name, 'Tester');
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('Xbox: PC games seen by the Game Bar without Xbox achievements are skipped', async () => {
  const { isXboxGame } = await import('../src/connectors/xbox.js');
  assert.equal(isXboxGame({ devices: ['PC'], achievement: { totalGamerscore: 0, totalAchievements: 0 } }), false);
  assert.equal(isXboxGame({ devices: ['PC'], achievement: { totalGamerscore: 1000, currentAchievements: 3 } }), true);
  assert.equal(isXboxGame({ devices: ['XboxSeries'], achievement: {} }), true);
  assert.equal(isXboxGame({ devices: ['Mobile'], achievement: { currentAchievements: 6 } }), true);
});

test('Playnite: CSV with quotes, separators and playtime formats', () => {
  const csv = '\ufeffName;Platforms;Source;Playtime;CompletionStatus;LastActivity;Hidden\r\n'
    + '"The Witcher 3; GOTY";"PC (Windows), Linux";GOG;36000;Completed;2025-03-01T10:00:00Z;False\r\n'
    + 'Hades;PC (Windows);Epic;12:30:00;Playing;15/02/2025;False\r\n'
    + 'Secret;PC (Windows);Epic;100;Played;;True\r\n'
    + 'Portal 2;PC (Windows);Steam;7200;Beaten;;False\r\n'
    + '"Multi\nline";PC;itch.io;2h 15m;;;False\r\n';
  const games = playnite.parsePlayniteFile('library.csv', csv);
  assert.equal(games.length, 4, 'hidden game left out');
  const [w, h, p, m] = games;
  assert.equal(w.title, 'The Witcher 3; GOTY');
  assert.equal(w.system, 'PC (Windows)');
  assert.equal(w.source, 'GOG');
  assert.equal(w.hours, 10);
  assert.equal(w.completed, true);
  assert.equal(w.lastPlayed, '2025-03-01T10:00:00.000Z');
  assert.equal(h.hours, 12.5);
  assert.equal(h.lastPlayed, '2025-02-15T00:00:00.000Z', 'day first');
  assert.equal(p.completed, false, 'beaten is not 100 %');
  assert.equal(m.title, 'Multi\nline');
  assert.equal(m.hours, 2.3);
  assert.match(w.id, /^playnite-[a-f0-9]{16}$/);
  assert.equal(playnite.parsePlayniteFile('library.csv', csv)[0].id, w.id, 'stable ids');
  assert.equal(playnite.duplicateOf(p), 'steam');
});

test('Playnite: JSON export and bad files', () => {
  const json = JSON.stringify([{ Id: 'a1b2c3d4-0000-1111-2222-333344445555', Name: 'Celeste', Platforms: [{ Name: 'PC (Windows)' }], Source: { Name: 'itch.io' }, Playtime: 3600 }]);
  const [g] = playnite.parsePlayniteFile('lib.json', json);
  assert.equal(g.id, 'playnite-a1b2c3d4-0000-1111-2222-333344445555');
  assert.equal(g.system, 'PC (Windows)');
  assert.equal(g.hours, 1);
  const code = (fn) => {
    try {
      fn();
    } catch (e) {
      return e.code;
    }
  };
  assert.equal(code(() => playnite.parsePlayniteFile('x.csv', '')), 'empty');
  assert.equal(code(() => playnite.parsePlayniteFile('x.json', '{oops')), 'format');
  assert.equal(code(() => playnite.parsePlayniteFile('x.csv', 'Foo,Bar\n1,2\n')), 'columns');
  assert.equal(code(() => playnite.parsePlayniteFile('x.json', '{"__proto__":{"x":1}}')), 'format');
});

test('Playnite: synced platforms are left out, the import is replaced', () => {
  const games = playnite.parsePlayniteFile('a.csv', 'Name,Source\nA,Steam\nB,GOG\nC,Xbox\n');
  const r = playnite.saveImport(config.dataDir, 'a.csv', games, ['steam', 'xbox']);
  assert.deepEqual([r.imported, r.skipped], [1, 2]);
  assert.deepEqual(playnite.syncPlaynite(config.dataDir).games.map((g) => g.title), ['B']);
  playnite.removeImport(config.dataDir);
  assert.equal(playnite.readImport(config.dataDir), null);
});

test('RomM: completion and platform names', () => {
  assert.equal(romm.isCompleted({ status: 'completed_100' }), true);
  assert.equal(romm.isCompleted({ status: 'finished', completion: 80 }), false);
  assert.equal(romm.platformName({ display_name: 'Super Nintendo', custom_name: '' }), 'Super Nintendo');
  assert.equal(romm.mapRom({ id: 'x', name: 'A' }, new Map()), null, 'a ROM without a numeric id is skipped');
  const g = romm.mapRom({ id: 7, fs_name: 'Zelda.sfc', platform_slug: 'snes', url_cover: 'javascript:alert(1)' }, new Map());
  assert.equal(g.title, 'Zelda.sfc');
  assert.equal(g.system, 'snes');
  assert.equal(g.cover, null);
});

test('notifications: only real changes, mentions off, readable headers', () => {
  const prev = { games: [
    { id: 'a', title: 'God of War', platform: 'playstation', achievements: { unlocked: 30, total: 37 }, trophies: { hasPlatinum: false } },
    { id: 'b', title: '@everyone Zelda', platform: 'steam', achievements: { unlocked: 1, total: 10 }, completed: false },
  ], platforms: { xbox: { enabled: true, ok: true } } };
  const next = { games: [
    { id: 'a', title: 'God of War', platform: 'playstation', achievements: { unlocked: 37, total: 37 }, trophies: { hasPlatinum: true }, completed: true },
    { id: 'b', title: '@everyone Zelda', platform: 'steam', achievements: { unlocked: 1, total: 10 }, completed: false },
    { id: 'c', title: 'New game', platform: 'steam', achievements: { unlocked: 5, total: 5 }, completed: true },
  ], platforms: { xbox: { enabled: true, ok: false, error: 'Token expired' } } };
  const ev = notify.diffLibraries(prev, next);
  assert.deepEqual(ev.map((e) => e.type), ['platinum', 'achievements', 'syncError'], 'a platinum replaces the 100 % line, new games are ignored');
  assert.deepEqual(notify.diffLibraries(null, next), [], 'nothing after the first sync');
  const msg = notify.buildMessage(ev, 'Museum');
  assert.match(msg.text, /^Platinum trophy: God of War \(PlayStation\)/);
  assert.match(msg.text, /\+7 achievements: God of War \(37\/37, PlayStation\)/);
  const d = notify.buildRequest('discord', 'https://discord.com/api/webhooks/1/x', { title: 'T', text: '@everyone Zelda' });
  assert.deepEqual(JSON.parse(d.init.body).allowed_mentions, { parse: [] });
  const n = notify.buildRequest('ntfy', 'https://ntfy.sh/topic', { title: 'Musée', text: 'x' });
  assert.equal(n.init.headers.Title, `=?UTF-8?B?${Buffer.from('Musée').toString('base64')}?=`);
  const many = Array.from({ length: 20 }, (_, i) => ({ type: 'achievements', game: `G${i}`, platform: 'steam', count: 1, unlocked: 1, total: 2 }));
  assert.match(notify.buildMessage(many).text, /…and 8 more$/);
});

test('RomM games carry no playtime before sessions are read (null, not 0)', () => {
  const g = romm.mapRom({ id: 1, name: 'A', platform_id: 1 }, new Map([[1, 'SNES']]));
  assert.equal(g.hours, null);
});

test('Playnite: PC games keep their store, the rest is "other"', () => {
  const games = playnite.parsePlayniteFile('a.csv', 'Name,Sources\nA,GOG\nB,Epic\nC,EA app\nD,Ubisoft Connect\nE,itch.io\nF,Origin\nG,Emulator\nH,\nI,Steam\n');
  assert.ok(games.every((g) => g.platform === 'pc'));
  assert.deepEqual(games.map((g) => g.store), ['gog', 'epic', 'ea', 'ubisoft', 'itch', 'ea', 'other', 'other', 'steam']);
  // An import saved before this change is sorted again at sync time
  playnite.saveImport(config.dataDir, 'old.csv', [{ ...games[0], platform: 'playnite', store: undefined }]);
  const [old] = playnite.syncPlaynite(config.dataDir).games;
  assert.deepEqual([old.platform, old.store], ['pc', 'gog']);
  playnite.removeImport(config.dataDir);
});

test('update check: reads the latest release tag, ignores bad answers, sends no personal data', async () => {
  const u = await import('../src/updates.js');
  let seen;
  const ok = async (url, opts) => {
    seen = { url, opts };
    return { ok: true, json: async () => ({ tag_name: 'v9.9.9' }) };
  };
  assert.equal(await u.checkForUpdate(ok), '9.9.9');
  assert.equal(seen.url, 'https://api.github.com/repos/HexGuardSec/playroom-selfhosted/releases/latest');
  assert.deepEqual(Object.keys(seen.opts.headers).sort(), ['Accept', 'User-Agent']);
  const info = u.updateInfo();
  assert.equal(info.available, true);
  assert.equal(info.url, 'https://github.com/HexGuardSec/playroom-selfhosted/releases/tag/v9.9.9');
  // A strange tag or an error keeps the last good value
  assert.equal(await u.checkForUpdate(async () => ({ ok: true, json: async () => ({ tag_name: '<script>' }) })), '9.9.9');
  assert.equal(await u.checkForUpdate(async () => ({ ok: false, status: 403 })), '9.9.9');
  u._setLatest(u.CURRENT);
  assert.equal(u.updateInfo().available, false);
});

test('Steam systems: only native support is kept, unknown stays empty', async () => {
  const { osFromPlatforms } = await import('../src/connectors/steam.js');
  const { runsOnLinux, osLabels } = await import('../public/os.js');
  assert.deepEqual(osFromPlatforms({ windows: true, mac: true, steamos_linux: true, steam_deck_compat_category: 3 }), ['windows', 'mac', 'linux']);
  assert.deepEqual(osFromPlatforms({ windows: true, steam_deck_compat_category: 3 }), ['windows']);
  assert.equal(osFromPlatforms(undefined), null);
  assert.equal(osFromPlatforms({}), null);
  assert.equal(runsOnLinux({ os: ['windows', 'linux'] }), true);
  assert.equal(runsOnLinux({ os: ['windows'] }), false);
  assert.equal(runsOnLinux({}), false);
  assert.deepEqual(osLabels({ os: ['windows', 'mac', 'linux', 'amiga'] }), ['Windows', 'macOS', 'Linux']);
});

test('Steam Deck verdict: Valve categories 1 to 3, anything else is unknown', async () => {
  const { deckFromPlatforms } = await import('../src/connectors/steam.js');
  const of = (c) => deckFromPlatforms({ steam_deck_compat_category: c });
  assert.deepEqual([of(3), of(2), of(1)], ['verified', 'playable', 'unsupported']);
  assert.deepEqual([of(0), of(9), of(undefined), deckFromPlatforms(undefined)], [null, null, null, null]);
});

test('IGDB genres: old cache entries are completed, online Steam games included, without time to beat', async () => {
  const { enrichFromIgdb } = await import('../src/connectors/igdb.js');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'playroom-igdb-'));
  fs.writeFileSync(path.join(dir, 'igdb-cache.json'), JSON.stringify({
    'solo game': { v: 2, id: 1, ttb: 5, ttbDetail: null },
    'online game': { v: 2, id: 2, ttb: 9, ttbDetail: null },
  }));
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, o = {}) => {
    const body = String(url).includes('oauth2') ? { access_token: 'x', expires_in: 3600 }
      : String(o.body).startsWith('fields genres.name') ? [
        { id: 1, genres: [{ name: 'Puzzle' }], themes: [{ name: 'Horror' }] },
        { id: 2, genres: [{ name: 'Shooter' }] },
      ] : [];
    return new Response(JSON.stringify(body), { status: 200 });
  };
  const games = [
    { id: 'steam-1', platform: 'steam', title: 'Solo Game', online: false },
    { id: 'steam-2', platform: 'steam', title: 'Online Game', online: true },
  ];
  try {
    await enrichFromIgdb(games, { clientId: 'genres-test', clientSecret: 's' }, dir);
  } finally {
    globalThis.fetch = realFetch;
  }
  assert.deepEqual([games[0].genres, games[0].themes], [['Puzzle'], ['Horror']]);
  assert.deepEqual([games[1].genres, games[1].themes], [['Shooter'], []]);
  assert.equal(games[0].timeToBeat, 5);
  assert.equal(games[1].timeToBeat, undefined);
});

test('title by hand: wins on any platform, original kept, empty restores', async () => {
  const { withManual } = await import('../src/notes.js');
  const g = { id: 'psn-1', platform: 'playstation', title: 'STAR WARS™ Battlefront™ II Trophies' };
  const out = withManual(g, { 'psn-1': { title: 'Battlefront II' } });
  assert.equal(out.title, 'Battlefront II');
  assert.equal(out.originalTitle, g.title);
  assert.equal(g.title, 'STAR WARS™ Battlefront™ II Trophies');
  assert.equal(withManual(g, { 'psn-1': { title: null } }).title, g.title);
});

test('PlayStation generation: PS4, PS5 or both, bare label only as a last resort', async () => {
  const { psSystem } = await import('../src/connectors/playstation.js');
  assert.equal(psSystem('PS5', ''), 'PS5');
  assert.equal(psSystem('PS5,PS4', ''), 'PS4, PS5');
  assert.equal(psSystem('', 'ps5_native_game'), 'PS5');
  assert.equal(psSystem('', 'ps4_game'), 'PS4');
  assert.equal(psSystem('', ''), 'PlayStation');
});

test('ProtonDB: only known tiers are kept, answers are cached, a failure never throws', async () => {
  const { tierOf, protonRatings } = await import('../src/connectors/protondb.js');
  assert.equal(tierOf({ tier: 'gold' }), 'gold');
  assert.equal(tierOf({ tier: 'pending' }), null);
  assert.equal(tierOf(null), null);
  const real = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async (url) => { calls++; return url.includes('/10.json') ? new Response('{"tier":"platinum"}') : new Response('', { status: 404 }); };
  try {
    const first = await protonRatings([10, 20], 1000);
    assert.deepEqual([...first], [[10, 'platinum'], [20, null]]);
    const n = calls;
    await protonRatings([10, 20], 2000);
    assert.equal(calls, n, 'second sync uses the cache');
    globalThis.fetch = async () => { throw new Error('offline'); };
    assert.deepEqual([...(await protonRatings([30], 3000))], [[30, null]]);
  } finally { globalThis.fetch = real; }
});

test('subscription service: source names, list kept in step with the page', async () => {
  const { SERVICES, serviceOfSource } = await import('../src/services.js');
  assert.equal(serviceOfSource('Xbox Game Pass'), 'gamepass');
  assert.equal(serviceOfSource('PlayStation Plus'), 'psplus');
  assert.equal(serviceOfSource('Ubisoft+'), 'ubisoftplus');
  assert.equal(serviceOfSource('Steam'), null);
  assert.equal(serviceOfSource(''), null);
  const app = fs.readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  const m = app.match(/const SERVICES = (\{.*?\});/);
  assert.deepEqual(Object.fromEntries([...m[1].matchAll(/(\w+): '([^']+)'/g)].map((x) => [x[1], x[2]])), SERVICES);
});

test('ownership: dates filled on status change, fields kept when absent, bad values dropped', () => {
  const id = 'steam-own1';
  let n = notes.saveNote(id, { status: 'playing' });
  assert.match(n.startedOn, /^\d{4}-\d{2}-\d{2}$/);
  n = notes.saveNote(id, { status: 'done', startedOn: '2026-01-05', owned: 'sold', pricePaid: '59.99', priceSold: -3, boughtOn: '2026-02-30' });
  assert.equal(n.startedOn, '2026-01-05');
  assert.match(n.finishedOn, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(n.pricePaid, 59.99);
  assert.equal(n.priceSold, null);
  assert.equal(n.boughtOn, null);
  assert.equal(notes.saveNote(id, { status: 'done', currency: 'JPY' }).currency, 'JPY');
  assert.equal(notes.saveNote(id, { status: 'done', currency: 'XXX' }).currency, null);
  // Another screen saves the note without these fields: they stay
  n = notes.saveNote(id, { status: 'done', finishedOn: null, hidden: true });
  assert.equal(n.owned, 'sold');
  assert.equal(n.finishedOn, null);
  assert.equal(n.pricePaid, 59.99);
  notes.moveNote(id, 'steam-own2');
  assert.equal(notes.readNotes()['steam-own2'].owned, 'sold');
  assert.equal(notes.readNotes()[id], undefined);
});

test('games typed by hand on any platform', async () => {
  const m = await import('../src/connectors/nintendo.js');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'playroom-manual-'));
  const a = m.upsertNintendo(dir, { title: 'Bloodborne', platform: 'playstation', system: 'PS4' });
  const b = m.upsertNintendo(dir, { title: 'Bloodborne', system: 'Switch' });
  assert.notEqual(a, b);
  assert.equal(b, m.nintendoId('Bloodborne'));
  const games = m.syncNintendo(dir).games.filter((g) => g.title === 'Bloodborne');
  assert.deepEqual(games.map((g) => g.platform).sort(), ['nintendo', 'playstation']);
  assert.ok(games.every((g) => g.manual));
  assert.throws(() => m.upsertNintendo(dir, { title: 'X', platform: 'playstation', system: 'Switch' }));
  assert.throws(() => m.upsertNintendo(dir, { title: 'X', platform: '__proto__' }));
  m.removeNintendo(dir, a);
  assert.equal(m.syncNintendo(dir).games.filter((g) => g.title === 'Bloodborne').length, 1);
});
