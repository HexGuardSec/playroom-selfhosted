// RomM (https://romm.app): self-hosted ROM manager.
// Read only, with a Client API Token (scopes roms.read and platforms.read).
// Playtime is optional: it comes from RomM's play sessions (RomM 4.9+, scope roms.user.read,
// plus devices.read since RomM 5.4). Without it, games show no playtime.
import { fetchJson, HttpError, log, round1 } from '../util.js';

const PAGE = 500;
const MAX_GAMES = 20_000;
// Largest page RomM accepts for play sessions
const SESSION_PAGE = 1000;
const MAX_SESSIONS = 200_000;

/** Turns a RomM error into a message the owner can act on (never the server address or the token) */
function explain(e) {
  if (e instanceof HttpError) {
    if (e.status === 401) return new Error('RomM refused the token. Create a new Client API Token in RomM and paste it in Settings.');
    if (e.status === 403) return new Error('The RomM token is missing a permission: it needs roms.read and platforms.read (and, for playtime, roms.user.read and devices.read).');
    if (e.status === 404) return new Error('No RomM API at this address. Check the RomM address in Settings (for example http://192.168.1.20:8080).');
    return new Error(`RomM answered with an error (HTTP ${e.status}).`);
  }
  if (e instanceof SyntaxError) return new Error('This address does not look like a RomM server: the answer is not RomM data.');
  return new Error('Cannot reach the RomM server. Check its address in Settings and that Playroom can reach it on the network.');
}

/** RomM answers a page ({ items, total }) on recent versions, a plain list on older ones */
const itemsOf = (data) => (Array.isArray(data) ? data : Array.isArray(data?.items) ? data.items : null);

export function platformName(p) {
  return String(p?.custom_name || p?.display_name || p?.name || p?.slug || '').trim();
}

/** RomM's own judgement first (status), then the completion slider */
export function isCompleted(user = {}) {
  if (user.status === 'completed_100') return true;
  return Number(user.completion) >= 100;
}

export function mapRom(r, platforms) {
  const user = r.rom_user || {};
  const title = String(r.name || r.fs_name_no_ext || r.fs_name || '').trim();
  if (!title || !Number.isInteger(r.id)) return null;
  const system = platforms.get(r.platform_id) || platformName({ display_name: r.platform_display_name, name: r.platform_name, slug: r.platform_slug }) || 'RomM';
  const cover = typeof r.url_cover === 'string' && /^https:\/\/[^\s"'<>]{4,500}$/.test(r.url_cover) ? r.url_cover : null;
  const completed = isCompleted(user);
  const lastPlayed = typeof user.last_played === 'string' && !Number.isNaN(Date.parse(user.last_played)) ? new Date(user.last_played).toISOString() : null;
  return {
    id: `romm-${r.id}`,
    platform: 'romm',
    system: system.slice(0, 80),
    title: title.slice(0, 200),
    cover,
    coverFallback: null,
    hero: null,
    // Filled from play sessions; null shows "no data" rather than "never launched"
    hours: null,
    lastPlayed,
    achievements: null,
    completed,
    completedAt: null,
    // No link back to RomM: its address is usually private and the collection may be public
    url: null,
    // IGDB game RomM already matched: better covers and time to beat
    igdbId: Number.isInteger(r.igdb_id) && r.igdb_id > 0 ? r.igdb_id : null,
  };
}

/** RomM may send a date without a time zone: it is UTC */
function parseDate(v) {
  if (typeof v !== 'string') return NaN;
  return Date.parse(/(Z|[+-]\d\d:?\d\d)$/i.test(v) ? v : `${v}Z`);
}

/** Every play session of the token's owner, grouped by ROM: Map(romId → [{ start, end, ms }]) */
async function readSessions(request) {
  const byRom = new Map();
  const ids = new Set(); // a session recorded between two pages shifts the next one
  for (let offset = 0; offset < MAX_SESSIONS; offset += SESSION_PAGE) {
    const items = itemsOf(await request(`play-sessions?limit=${SESSION_PAGE}&offset=${offset}`));
    if (!items) throw new SyntaxError('play-sessions');
    for (const s of items) {
      const start = parseDate(s?.start_time);
      const ms = s?.duration_ms;
      if (!Number.isInteger(s?.rom_id) || Number.isNaN(start) || !Number.isFinite(ms) || ms <= 0 || ids.has(s.id)) continue;
      ids.add(s.id);
      const end = parseDate(s.end_time);
      if (!byRom.has(s.rom_id)) byRom.set(s.rom_id, []);
      byRom.get(s.rom_id).push({ start, end: Number.isNaN(end) ? start + ms : end, ms });
    }
    if (items.length < SESSION_PAGE) return byRom;
  }
  log('romm', `Stopped at ${MAX_SESSIONS} play sessions`);
  return byRom;
}

/** Playtime, last session and dated sessions of one game, from the sessions of its ROM and versions */
function addPlaytime(game, romIds, sessions) {
  const list = romIds.flatMap((id) => sessions.get(id) ?? []);
  // Read by the activity history, removed before the library is saved. Empty: nothing played.
  game._sessions = list.map((s) => [new Date(s.start).toISOString(), s.ms / 3_600_000]);
  if (!list.length) return;
  const hours = list.reduce((sum, s) => sum + s.ms, 0) / 3_600_000;
  // A few minutes must not read as "never launched"
  game.hours = Math.max(0.1, round1(hours));
  const last = list.reduce((max, s) => Math.max(max, s.end), game.lastPlayed ? Date.parse(game.lastPlayed) : 0);
  game.lastPlayed = new Date(last).toISOString();
}

export async function syncRomm({ url, token }, previous = []) {
  const base = url.replace(/\/+$/, '');
  const headers = { Authorization: `Bearer ${token}`, Accept: 'application/json' };
  const request = (p) => fetchJson(`${base}/api/${p}`, { headers, redirect: 'error' }, { retries: 1 });
  const get = (p) => request(p).catch((e) => {
    throw explain(e);
  });

  const platformList = itemsOf(await get('platforms'));
  if (!platformList) throw explain(new SyntaxError('platforms'));
  const platforms = new Map(platformList.map((p) => [p.id, platformName(p)]));

  const games = [];
  const roms = []; // [game, ROM] pairs, to attach the play sessions
  // Regional variants and revisions of a game are grouped by RomM (group_by_meta_id)
  const query = 'group_by_meta_id=true&with_char_index=false&with_filter_values=false&with_rom_id_index=false&order_by=name&order_dir=asc';
  for (let offset = 0; offset < MAX_GAMES; offset += PAGE) {
    const data = await get(`roms?${query}&limit=${PAGE}&offset=${offset}`);
    const items = itemsOf(data);
    if (!items) throw explain(new SyntaxError('roms'));
    for (const r of items) {
      if (r?.rom_user?.hidden) continue;
      const g = mapRom(r, platforms);
      if (!g) continue;
      games.push(g);
      roms.push([g, r]);
    }
    // Older versions ignore limit and send everything at once
    if (items.length < PAGE || Array.isArray(data) || (Number.isInteger(data.total) && offset + PAGE >= data.total)) break;
  }
  if (games.length >= MAX_GAMES) log('romm', `Stopped at ${MAX_GAMES} games`);
  // Optional: whatever happens here, the games stay synced
  let notice = null;
  try {
    const sessions = await readSessions(request);
    // A grouped game also counts the time of its other versions, unless they are listed on their own
    const claimed = new Set(roms.map(([, r]) => r.id));
    for (const [g, r] of roms) {
      const others = (Array.isArray(r.sibling_roms) ? r.sibling_roms : []).map((s) => s?.id).filter((id) => Number.isInteger(id) && !claimed.has(id));
      for (const id of others) claimed.add(id);
      addPlaytime(g, [r.id, ...others], sessions);
    }
  } catch (e) {
    if (e instanceof HttpError && e.status === 403) notice = 'playtime-denied';
    else if (!(e instanceof HttpError && e.status === 404)) {
      // 404: RomM older than 4.9. Anything else is passing: keep the playtime of the previous sync
      log('romm', `Playtime not read: ${explain(e).message}`);
      const before = new Map(previous.map((g) => [g.id, g]));
      for (const g of games) {
        const old = before.get(g.id);
        if (typeof old?.hours === 'number') {
          g.hours = old.hours;
          g.lastPlayed = old.lastPlayed;
        }
      }
    }
  }
  return { games, notice, profile: { name: 'RomM', platforms: new Set(games.map((g) => g.system)).size } };
}
