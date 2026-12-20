// Nillume polls: yes/no answers on feature ideas, and idea suggestions.
// OFF by default. Nothing is requested and nothing is sent until the owner turns it on (setup or Settings).
// Only this server talks to nillume.com, never the browser. What leaves: a random id made here (not linked to
// the person, the games or the platform accounts), the idea id and yes/no. A suggestion also carries the link key.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { config } from './config.js';

export const MAX_TITLE = 100;
export const MAX_BODY = 1000;
const MAX_IDEAS = 50;
const MAX_RESPONSE = 256 * 1024;
const TIMEOUT_MS = 8000;
const CACHE_MS = 10 * 60 * 1000;

const answersFile = () => path.join(config.dataDir, 'polls.json');
const settingsFile = () => path.join(config.dataDir, 'settings.json');

/** Control and direction characters have no place in a poll text */
const clean = (s, max) =>
  String(s ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g, '')
    .trim()
    .slice(0, max);

/** Only an https address (or http on this machine, for tests) with no user, path, query or fragment */
export const validBaseUrl = (u) => typeof u === 'string' && (/^https:\/\/[a-z0-9.-]+(:\d{1,5})?$/i.test(u) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/i.test(u));

export class PollError extends Error {
  constructor(code, status = 502) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

// ---------------------------------------------------------------- Local data (this server only)
function readAnswers() {
  try {
    const d = JSON.parse(fs.readFileSync(answersFile(), 'utf8'));
    const out = Object.create(null);
    for (const [k, v] of Object.entries(d?.answers && typeof d.answers === 'object' ? d.answers : {})) {
      if (/^\d{1,9}$/.test(k) && (v === 'yes' || v === 'no')) out[k] = v;
    }
    return out;
  } catch {
    return Object.create(null);
  }
}

function writeAnswers(answers) {
  fs.mkdirSync(config.dataDir, { recursive: true });
  const tmp = `${answersFile()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify({ answers }, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, answersFile());
}

/** Random id of this installation: created on first use, stored in settings.json, never shown nor linked to anything */
export function voterId() {
  let data = {};
  try {
    data = JSON.parse(fs.readFileSync(settingsFile(), 'utf8')) || {};
  } catch {
    /* no file yet */
  }
  if (typeof data.pollsVoter === 'string' && /^[a-f0-9]{32}$/.test(data.pollsVoter)) return data.pollsVoter;
  data.pollsVoter = crypto.randomBytes(16).toString('hex');
  fs.mkdirSync(config.dataDir, { recursive: true });
  const tmp = `${settingsFile()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, settingsFile());
  return data.pollsVoter;
}

// ---------------------------------------------------------------- Network
async function call(pathname, { method = 'GET', body, key } = {}) {
  const headers = { Accept: 'application/json', 'User-Agent': 'Playroom' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (key) headers.Authorization = `Bearer ${key}`;
  let res;
  try {
    res = await fetch(config.polls.url + pathname, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      redirect: 'error',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new PollError('unreachable');
  }
  // Read at most MAX_RESPONSE bytes: a misbehaving server cannot fill the memory
  const reader = res.body?.getReader();
  const chunks = [];
  let size = 0;
  if (reader) {
    for (;;) {
      const { done, value } = await reader.read().catch(() => ({ done: true }));
      if (done) break;
      size += value.length;
      if (size > MAX_RESPONSE) {
        reader.cancel().catch(() => {});
        throw new PollError('badResponse');
      }
      chunks.push(value);
    }
  }
  let data = null;
  try {
    data = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    /* not JSON */
  }
  if (!res.ok) {
    const code = data && typeof data.error === 'string' ? data.error : '';
    // 400 on purpose: a 401 here would look like an expired Playroom sign-in
    if (res.status === 401) throw new PollError('key', 400);
    if (res.status === 403) throw new PollError(code === 'verify' ? 'verify' : 'refused', 400);
    if (res.status === 429) throw new PollError('rate', 429);
    throw new PollError('unreachable');
  }
  if (!data || typeof data !== 'object') throw new PollError('badResponse');
  return data;
}

/** The list comes from a server we do not control: every field is checked and re-cleaned */
function parseIdeas(data) {
  if (!Array.isArray(data?.ideas)) throw new PollError('badResponse');
  const out = [];
  for (const x of data.ideas.slice(0, MAX_IDEAS)) {
    if (!x || !Number.isSafeInteger(x.id) || x.id < 1 || typeof x.title !== 'string') continue;
    const title = clean(x.title, MAX_TITLE);
    if (!title) continue;
    out.push({
      id: x.id,
      title,
      body: typeof x.body === 'string' ? clean(x.body, MAX_BODY) : '',
      status: ['new', 'planned', 'progress', 'done', 'declined'].includes(x.status) ? x.status : 'new',
    });
  }
  return out;
}

let cache = { at: 0, ideas: null };
export const resetCache = () => (cache = { at: 0, ideas: null });

/** Ideas with the owner's own answers. Disabled = no request at all. */
export async function listPolls({ force = false, lang } = {}) {
  if (!config.polls.enabled) return { enabled: false };
  const hasKey = Boolean(config.polls.key);
  const answers = readAnswers();
  let error = null;
  // Only a language code is ever added to the address, nothing typed freely
  const code = typeof lang === 'string' && /^[a-z]{2}(-[A-Z]{2})?$/.test(lang) ? lang : '';
  if (force || !cache.ideas || cache.lang !== code || Date.now() - cache.at > CACHE_MS) {
    try {
      cache = { at: Date.now(), lang: code, ideas: parseIdeas(await call(`/api/v1/polls${code ? `?lang=${code}` : ''}`)) };
    } catch (e) {
      error = e instanceof PollError ? e.code : 'unreachable';
    }
  }
  const ideas = (cache.ideas || []).map((i) => ({ ...i, answer: answers[i.id] || null }));
  return { enabled: true, hasKey, ideas, error };
}

/** vote: 'yes' | 'no' | 'none' (take the answer back) */
export async function vote(ideaId, value) {
  if (!config.polls.enabled) throw new PollError('off', 400);
  if (!Number.isSafeInteger(ideaId) || ideaId < 1 || !['yes', 'no', 'none'].includes(value)) throw new PollError('invalid', 400);
  await call('/api/v1/polls/vote', { method: 'POST', body: { voter: voterId(), idea: ideaId, vote: value } });
  const answers = readAnswers();
  if (value === 'none') delete answers[ideaId];
  else answers[ideaId] = value;
  writeAnswers(answers);
  return { ok: true };
}

/** Sends an idea to the Nillume moderation queue. Needs the link key made on nillume.com. */
export async function propose(input) {
  if (!config.polls.enabled) throw new PollError('off', 400);
  if (!config.polls.key) throw new PollError('noKey', 400);
  if (typeof input?.title !== 'string') throw new PollError('invalid', 400);
  const title = clean(input.title.replace(/\s+/g, ' '), MAX_TITLE);
  const body = clean(input?.body, MAX_BODY);
  if (title.length < 5) throw new PollError('invalid', 400);
  await call('/api/v1/ideas', { method: 'POST', key: config.polls.key, body: { title, body } });
  return { ok: true };
}
