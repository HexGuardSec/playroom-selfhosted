// Nillume polls against the real server and a fake nillume.com that can misbehave
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PORT = 21000 + Math.floor(Math.random() * 1000);
const BASE = `http://127.0.0.1:${PORT}`;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'playroom-polls-'));
const PASSWORD = 'correct-horse-battery';
const KEY = 'nlm_' + 'A'.repeat(43);
let proc;
let fake;
let logs = '';
let session = '';
let hits = []; // what the fake nillume.com received
let mode = 'ok';

const FAKE_IDEAS = [
  { id: 1, title: 'Import from GOG', body: 'Line one\nLine two', status: 'planned' },
  { id: 2, title: '<script>alert(1)</script> idea', body: '<img src=x onerror=alert(1)>', status: 'new' },
  { id: 3, title: 'Bidi \u202Etrick\u200B and \u0007bell', body: '', status: 'weird' },
  { id: 'x', title: 'bad id' },
  { id: -4, title: 'negative id' },
  { id: 5, title: 42 },
  { id: 6, title: '   ' },
  null,
  'text',
  { id: 7, title: 'a'.repeat(500), body: 'b'.repeat(5000), status: 'done' },
];

const req = (method, url, body, { auth = true, headers = {} } = {}) =>
  fetch(BASE + url, {
    method,
    headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(auth && session ? { Cookie: session } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });

before(async () => {
  fake = http.createServer((rq, rs) => {
    let raw = '';
    rq.on('data', (c) => (raw += c));
    rq.on('end', () => {
      hits.push({ method: rq.method, url: rq.url, headers: rq.headers, body: raw ? JSON.parse(raw) : null });
      const send = (status, obj, extra = {}) => {
        rs.writeHead(status, { 'Content-Type': 'application/json', ...extra });
        rs.end(typeof obj === 'string' ? obj : JSON.stringify(obj));
      };
      if (mode === 'down') return send(500, { ok: false });
      if (mode === 'redirect') return send(302, '', { Location: 'http://127.0.0.1:1/evil' });
      if (mode === 'huge') return send(200, JSON.stringify({ ok: true, ideas: [], pad: 'x'.repeat(400_000) }));
      if (mode === 'html') return send(200, '<html>not json</html>');
      if (mode === 'many') return send(200, { ok: true, ideas: Array.from({ length: 200 }, (_, i) => ({ id: i + 1, title: `Idea ${i + 1}` })) });
      if (rq.url.split('?')[0] === '/api/v1/polls') return send(200, { ok: true, ideas: FAKE_IDEAS });
      if (rq.url === '/api/v1/polls/vote') return send(200, { ok: true });
      if (rq.url === '/api/v1/ideas') return mode === 'badkey' ? send(401, { ok: false, error: 'key' }) : send(202, { ok: true, status: 'pending' });
      return send(404, { ok: false });
    });
  });
  await new Promise((r) => fake.listen(0, '127.0.0.1', r));
  const fakePort = fake.address().port;

  proc = spawn(process.execPath, ['server.js'], {
    cwd: path.resolve(import.meta.dirname, '..'),
    env: {
      ...process.env, PORT: String(PORT), HOST: '127.0.0.1', DATA_DIR: dir, PRESENCE_INTERVAL_SECONDS: '0', SYNC_INTERVAL_HOURS: '0', STEAM_API_KEY: '',
      NILLUME_URL: `http://127.0.0.1:${fakePort}`,
    },
  });
  proc.stdout.on('data', (d) => (logs += d));
  proc.stderr.on('data', (d) => (logs += d));
  for (let i = 0; i < 50 && !logs.includes('Listening on'); i++) await new Promise((r) => setTimeout(r, 100));
  const code = logs.match(/[A-Z2-9]{4}-[A-Z2-9]{4}/)?.[0];
  // The setup form sends pollsEnabled: "off" when the box is left unticked
  const res = await req('POST', '/api/setup', { code, username: 'owner', password: PASSWORD, settings: { visibility: 'public', pollsEnabled: 'off' } }, { auth: false });
  assert.equal(res.status, 200, await res.clone().text());
  session = res.headers.get('set-cookie').split(';')[0];
  for (let i = 0; i < 50 && (await req('GET', '/api/library')).status !== 200; i++) await new Promise((r) => setTimeout(r, 100));
});
after(() => {
  proc?.kill();
  fake?.close();
});

const enable = (on) => req('PUT', '/api/settings', { pollsEnabled: on ? 'on' : 'off' });

test('off by default: no request, nothing sent, tab shows an explanation', async () => {
  const settings = await (await req('GET', '/api/settings')).json();
  assert.equal(settings.pollsEnabled, 'off');
  const d = await (await req('GET', '/api/polls')).json();
  assert.deepEqual(d, { enabled: false });
  assert.equal((await req('POST', '/api/polls/vote', { idea: 1, vote: 'yes' })).status, 400);
  assert.equal((await req('POST', '/api/polls/propose', { title: 'Some idea here' })).status, 400);
  assert.equal(hits.length, 0, 'nothing reached nillume.com while polls are off');
  assert.equal(fs.existsSync(path.join(dir, 'polls.json')), false);
});

test('owner only, same origin, JSON only', async () => {
  for (const [m, u, b] of [['GET', '/api/polls'], ['POST', '/api/polls/vote', { idea: 1, vote: 'yes' }], ['POST', '/api/polls/propose', { title: 'Some idea here' }]]) {
    assert.equal((await req(m, u, b, { auth: false })).status, 401, `${m} ${u}`);
  }
  assert.equal((await req('POST', '/api/polls/vote', { idea: 1, vote: 'yes' }, { headers: { Origin: 'https://evil.example' } })).status, 403);
  assert.equal((await req('PUT', '/api/settings', { pollsEnabled: 'on' }, { auth: false })).status, 401);
  assert.equal((await req('PUT', '/api/settings', { pollsEnabled: 'maybe' })).status, 400, 'only on or off');
  assert.equal(hits.length, 0);
});

test('turned on: the list comes from nillume.com and is sanitised', async () => {
  assert.equal((await enable(true)).status, 200);
  const d = await (await req('GET', '/api/polls?refresh=1')).json();
  assert.equal(d.enabled, true);
  assert.equal(d.hasKey, false);
  assert.equal(d.error, null);
  assert.deepEqual(d.ideas.map((i) => i.id), [1, 2, 3, 7], 'bad ids, bad titles and non-objects are dropped');
  assert.equal(d.ideas[0].body, 'Line one\nLine two');
  assert.equal(d.ideas[1].title, '<script>alert(1)</script> idea', 'stored as text: the page escapes it');
  assert.doesNotMatch(d.ideas[2].title, /[\u202E\u200B\u0007]/, 'control and direction characters removed');
  assert.equal(d.ideas[2].status, 'new', 'unknown status becomes new');
  assert.equal(d.ideas[3].title.length, 100, 'title cut at 100');
  assert.equal(d.ideas[3].body.length, 1000, 'body cut at 1000');
  assert.ok(d.ideas.every((i) => i.answer === null));
  const get = hits.find((h) => h.url === '/api/v1/polls');
  assert.equal(get.method, 'GET');
  assert.equal(get.headers['user-agent'], 'Playroom', 'no version, no fingerprint');
  assert.equal(get.headers.cookie, undefined);
  assert.equal(get.headers.authorization, undefined, 'reading the list never sends the key');
});

test('answers: the random id, the idea and yes/no leave, nothing else; kept locally', async () => {
  hits = [];
  assert.equal((await req('POST', '/api/polls/vote', { idea: 1, vote: 'yes' })).status, 200);
  const sent = hits.find((h) => h.url === '/api/v1/polls/vote');
  assert.deepEqual(Object.keys(sent.body).sort(), ['idea', 'vote', 'voter']);
  assert.match(sent.body.voter, /^[a-f0-9]{32}$/);
  assert.equal(sent.body.idea, 1);
  assert.equal(sent.body.vote, 'yes');
  assert.equal(sent.headers.authorization, undefined, 'a vote never carries the link key');
  assert.equal(sent.headers.cookie, undefined);
  assert.equal(sent.headers['user-agent'], 'Playroom');

  // The random id is stable, never shown, and not linked to the account
  const settingsFile = JSON.parse(fs.readFileSync(path.join(dir, 'settings.json'), 'utf8'));
  assert.equal(settingsFile.pollsVoter, sent.body.voter);
  assert.doesNotMatch(JSON.stringify(await (await req('GET', '/api/settings')).json()), new RegExp(sent.body.voter), 'not returned by the settings API');
  assert.doesNotMatch(sent.body.voter, /owner/);
  await req('POST', '/api/polls/vote', { idea: 2, vote: 'no' });
  assert.equal(hits.filter((h) => h.url === '/api/v1/polls/vote').at(-1).body.voter, sent.body.voter);

  const d = await (await req('GET', '/api/polls')).json();
  assert.equal(d.ideas.find((i) => i.id === 1).answer, 'yes');
  assert.equal(d.ideas.find((i) => i.id === 2).answer, 'no');
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, 'polls.json'), 'utf8')).answers, { 1: 'yes', 2: 'no' });

  await req('POST', '/api/polls/vote', { idea: 1, vote: 'none' });
  assert.equal(hits.filter((h) => h.url === '/api/v1/polls/vote').at(-1).body.vote, 'none');
  assert.equal((await (await req('GET', '/api/polls')).json()).ideas.find((i) => i.id === 1).answer, null);
});

test('answers: invalid input is refused before anything is sent', async () => {
  hits = [];
  for (const body of [{ idea: '1', vote: 'yes' }, { idea: 1.5, vote: 'yes' }, { idea: 0, vote: 'yes' }, { idea: -1, vote: 'yes' }, { idea: 1, vote: 'maybe' }, { idea: 1, vote: '__proto__' }, { idea: 1 }, { vote: 'yes' }, { idea: 1e21, vote: 'yes' }]) {
    assert.equal((await req('POST', '/api/polls/vote', body)).status, 400, JSON.stringify(body));
  }
  assert.equal(hits.length, 0);
  const file = JSON.parse(fs.readFileSync(path.join(dir, 'polls.json'), 'utf8'));
  assert.equal(Object.getPrototypeOf(file.answers), Object.prototype);
});

test('nillume.com down or lying: clear error, nothing stored, no crash', async () => {
  const before = fs.readFileSync(path.join(dir, 'polls.json'), 'utf8');
  mode = 'down';
  let r = await req('POST', '/api/polls/vote', { idea: 3, vote: 'yes' });
  assert.equal(r.status, 502);
  assert.equal((await r.json()).error, 'polls.unreachable');
  assert.equal(fs.readFileSync(path.join(dir, 'polls.json'), 'utf8'), before, 'a failed vote is not saved');
  let d = await (await req('GET', '/api/polls?refresh=1')).json();
  assert.equal(d.error, 'unreachable');
  assert.ok(d.ideas.length >= 1, 'last good list kept');

  for (const m of ['redirect', 'huge', 'html']) {
    mode = m;
    d = await (await req('GET', '/api/polls?refresh=1')).json();
    assert.ok(['unreachable', 'badResponse'].includes(d.error), `${m}: ${d.error}`);
  }
  mode = 'many';
  d = await (await req('GET', '/api/polls?refresh=1')).json();
  assert.equal(d.ideas.length, 50, 'at most 50 ideas');
  mode = 'ok';
  assert.equal((await (await req('GET', '/api/polls?refresh=1')).json()).error, null);
});

test('suggesting an idea: needs the link key, strict validation, key never leaves except to propose', async () => {
  hits = [];
  assert.equal((await req('POST', '/api/polls/propose', { title: 'A decent idea' })).status, 400, 'no key yet');
  assert.equal(hits.length, 0);
  assert.equal((await req('PUT', '/api/settings', { pollsKey: 'not-a-key' })).status, 400);
  assert.equal((await req('PUT', '/api/settings', { pollsKey: 'nlm_' + 'A'.repeat(42) })).status, 400);
  assert.equal((await req('PUT', '/api/settings', { pollsKey: KEY })).status, 200);

  const settings = await (await req('GET', '/api/settings')).json();
  assert.deepEqual(settings.pollsKey, { set: true, hint: '…' + KEY.slice(-4) });
  assert.doesNotMatch(JSON.stringify(settings), new RegExp(KEY), 'the key is never returned');
  const d = await (await req('GET', '/api/polls')).json();
  assert.equal(d.hasKey, true);
  assert.doesNotMatch(JSON.stringify(d), new RegExp(KEY));
  assert.equal(fs.statSync(path.join(dir, 'settings.json')).mode & 0o077, process.platform === 'win32' ? fs.statSync(path.join(dir, 'settings.json')).mode & 0o077 : 0);

  assert.equal((await req('POST', '/api/polls/propose', { title: 'Hi' })).status, 400, 'too short');
  assert.equal((await req('POST', '/api/polls/propose', { title: { x: 1 } })).status, 400, 'not text');
  assert.equal((await req('POST', '/api/polls/propose', { body: 'only a body' })).status, 400);
  assert.equal(hits.length, 0, 'invalid ideas are not sent');

  const ok = await req('POST', '/api/polls/propose', { title: '  Mode   sombre  <b>x</b> ', body: 'Details \u202E here', extra: 'ignored' });
  assert.equal(ok.status, 200);
  const sent = hits.find((h) => h.url === '/api/v1/ideas');
  assert.equal(sent.headers.authorization, `Bearer ${KEY}`);
  assert.deepEqual(sent.body, { title: 'Mode sombre <b>x</b>', body: 'Details  here' }, 'cleaned, nothing else is sent');

  mode = 'badkey';
  const bad = await req('POST', '/api/polls/propose', { title: 'Another good idea' });
  assert.equal(bad.status, 400, 'never a 401: that would look like an expired Playroom sign-in');
  assert.equal((await bad.json()).error, 'polls.key');
  mode = 'ok';

  // Removing the key
  assert.equal((await req('PUT', '/api/settings', { pollsKey: '' })).status, 200);
  assert.equal((await req('POST', '/api/polls/propose', { title: 'Another good idea' })).status, 400);
});

test('turned off again: no more requests', async () => {
  assert.equal((await enable(false)).status, 200);
  hits = [];
  assert.deepEqual(await (await req('GET', '/api/polls?refresh=1')).json(), { enabled: false });
  assert.equal((await req('POST', '/api/polls/vote', { idea: 1, vote: 'yes' })).status, 400);
  assert.equal(hits.length, 0);
});

test('the page escapes everything it gets from nillume.com', () => {
  const src = fs.readFileSync(path.resolve(import.meta.dirname, '../public/app.js'), 'utf8');
  const section = src.slice(src.indexOf('async function renderPolls()'), src.indexOf('async function renderSettings()'));
  assert.ok(section.length > 500);
  for (const field of ['title', 'body']) {
    for (const m of section.matchAll(new RegExp(`\\$\\{([^}]*\\bi\\.${field}\\b[^}]*)\\}`, 'g'))) {
      assert.match(m[1], /esc\(/, `i.${field} must go through esc(): ${m[0]}`);
    }
  }
  assert.doesNotMatch(section, /\.outerHTML|document\.write|insertAdjacentHTML|eval\(/);
  assert.doesNotMatch(section, /\$\{d\.(?!ideas|hasKey|error)/, 'only known fields of the response are used');
});

test('config: the polls address can only be https (or local http)', async () => {
  const { validBaseUrl } = await import('../src/polls.js');
  for (const u of ['https://nillume.com', 'https://staging.nillume.com:8443', 'http://127.0.0.1:3000', 'http://localhost:3000']) assert.equal(validBaseUrl(u), true, u);
  for (const u of ['http://nillume.com', 'ftp://nillume.com', 'https://user:pw@nillume.com', 'https://nillume.com/path', 'https://nillume.com?x=1', 'javascript:alert(1)', '', null, 'https://evil.com#@nillume.com']) assert.equal(validBaseUrl(u), false, String(u));
});

test('the list is asked in the interface language, and only a language code gets through', async () => {
  const src = fs.readFileSync(new URL('../src/polls.js', import.meta.url), 'utf8');
  assert.ok(src.includes('/^[a-z]{2}(-[A-Z]{2})?$/'));
  const rule = /^[a-z]{2}(-[A-Z]{2})?$/;
  for (const ok of ['fr', 'ja', 'pt-BR', 'zh-CN']) assert.ok(rule.test(ok), ok);
  for (const bad of ['', 'fr&x=1', '../', 'FR', 'pt-br ']) assert.ok(!rule.test(bad), bad);
});
