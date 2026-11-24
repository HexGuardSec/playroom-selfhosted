// Notifications by webhook after each sync: Discord, ntfy, Gotify or any JSON endpoint.
// Only changes are sent (new achievements, platinum, 100 %, sync failure), grouped in one message.
import { config } from './config.js';
import { log, scrub } from './util.js';

export const EVENTS = ['achievements', 'platinum', 'completed', 'syncError'];
const MAX_LINES = 12;
const PLATFORM_LABELS = { steam: 'Steam', playstation: 'PlayStation', xbox: 'Xbox', nintendo: 'Nintendo', romm: 'RomM', playnite: 'Playnite' };

/**
 * What changed between two libraries. Nothing is reported after the first sync
 * (every game would be "new") or for games that just appeared.
 */
export function diffLibraries(prev, next) {
  if (!prev?.games?.length || !next?.games) return [];
  const before = new Map(prev.games.map((g) => [g.id, g]));
  const events = [];
  for (const g of next.games) {
    const old = before.get(g.id);
    if (!old) continue;
    if (g.trophies?.hasPlatinum && !old.trophies?.hasPlatinum) events.push({ type: 'platinum', game: g.title, platform: g.platform });
    else if (g.completed && !old.completed) events.push({ type: 'completed', game: g.title, platform: g.platform });
    const gained = (g.achievements?.unlocked || 0) - (old.achievements?.unlocked || 0);
    if (gained > 0) events.push({ type: 'achievements', game: g.title, platform: g.platform, count: gained, unlocked: g.achievements.unlocked, total: g.achievements.total });
  }
  for (const [p, st] of Object.entries(next.platforms || {})) {
    const was = prev.platforms?.[p];
    if (st.enabled && st.ok === false && was?.ok !== false) events.push({ type: 'syncError', platform: p, error: st.error || '' });
  }
  return events;
}

/** One plain-text line per event. Game titles come from outside: they are only ever sent as text. */
function line(e) {
  const p = PLATFORM_LABELS[e.platform] || e.platform;
  if (e.type === 'platinum') return `Platinum trophy: ${e.game} (${p})`;
  if (e.type === 'completed') return `100 % completed: ${e.game} (${p})`;
  if (e.type === 'achievements') return `+${e.count} achievement${e.count > 1 ? 's' : ''}: ${e.game} (${e.unlocked}/${e.total}, ${p})`;
  return `${p} sync failed: ${e.error}`.slice(0, 300);
}

export function buildMessage(events, museumName = config.museumName) {
  const order = { platinum: 0, completed: 1, achievements: 2, syncError: 3 };
  const sorted = [...events].sort((a, b) => order[a.type] - order[b.type]);
  const lines = sorted.slice(0, MAX_LINES).map(line);
  if (sorted.length > MAX_LINES) lines.push(`…and ${sorted.length - MAX_LINES} more`);
  return { title: museumName || 'Playroom', text: lines.join('\n') };
}

/** Request for each service. Discord: mentions are switched off, so a game title cannot ping @everyone. */
export function buildRequest(type, url, msg, events = []) {
  const json = (body) => ({ url, init: { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } });
  if (type === 'discord') return json({ username: 'Playroom', content: `**${msg.title}**\n${msg.text}`.slice(0, 1990), allowed_mentions: { parse: [] } });
  if (type === 'gotify') return json({ title: msg.title, message: msg.text, priority: 5 });
  if (type === 'ntfy') {
    // HTTP headers carry ASCII only: the title is sent in RFC 2047 form
    const title = /^[\x20-\x7e]*$/.test(msg.title) ? msg.title : `=?UTF-8?B?${Buffer.from(msg.title).toString('base64')}?=`;
    return { url, init: { method: 'POST', headers: { Title: title, Tags: 'video_game', 'Content-Type': 'text/plain; charset=utf-8' }, body: msg.text } };
  }
  return json({ app: 'playroom', title: msg.title, text: msg.text, events });
}

/** Sends one message. Errors are returned (never thrown), without the address or its token. */
export async function send(msg, events = [], { type = config.webhook.type, url = config.webhook.url } = {}) {
  if (type === 'off' || !url) return { ok: false, error: 'not configured' };
  const { url: target, init } = buildRequest(type, url, msg, events);
  try {
    const res = await fetch(target, { ...init, redirect: 'error', signal: AbortSignal.timeout(10_000) });
    if (!res.ok) return { ok: false, status: res.status, error: `HTTP ${res.status}` };
    return { ok: true };
  } catch (e) {
    return { ok: false, error: scrub(e.cause?.code || e.name || 'request failed') };
  }
}

/** After a sync: sends what changed, filtered by the events the owner picked */
export async function notifyChanges(prev, next) {
  if (config.demo || config.webhook.type === 'off' || !config.webhook.url) return;
  const wanted = new Set(String(config.webhook.events || '').split(',').filter(Boolean));
  const events = diffLibraries(prev, next).filter((e) => wanted.has(e.type));
  if (!events.length) return;
  const res = await send(buildMessage(events, next.museumName), events);
  log('notify', res.ok ? `${events.length} change(s) sent` : `Webhook failed: ${res.error}`);
}
