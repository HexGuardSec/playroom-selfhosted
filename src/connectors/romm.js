// RomM (https://romm.app): self-hosted ROM manager.
// Read only, with a Client API Token (scopes roms.read and platforms.read).
// RomM tracks no playtime: its games show their platform, cover, last session and completion.
import { fetchJson, HttpError, log } from '../util.js';

const PAGE = 500;
const MAX_GAMES = 20_000;

/** Turns a RomM error into a message the owner can act on (never the server address or the token) */
function explain(e) {
  if (e instanceof HttpError) {
    if (e.status === 401) return new Error('RomM refused the token. Create a new Client API Token in RomM and paste it in Settings.');
    if (e.status === 403) return new Error('The RomM token is missing a permission: it needs roms.read and platforms.read.');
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
    // RomM tracks no playtime: null shows "no data" rather than "never launched"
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

export async function syncRomm({ url, token }) {
  const base = url.replace(/\/+$/, '');
  const headers = { Authorization: `Bearer ${token}`, Accept: 'application/json' };
  const get = (p) => fetchJson(`${base}/api/${p}`, { headers, redirect: 'error' }, { retries: 1 }).catch((e) => {
    throw explain(e);
  });

  const platformList = itemsOf(await get('platforms'));
  if (!platformList) throw explain(new SyntaxError('platforms'));
  const platforms = new Map(platformList.map((p) => [p.id, platformName(p)]));

  const games = [];
  // Regional variants and revisions of a game are grouped by RomM (group_by_meta_id)
  const query = 'group_by_meta_id=true&with_char_index=false&with_filter_values=false&with_rom_id_index=false&order_by=name&order_dir=asc';
  for (let offset = 0; offset < MAX_GAMES; offset += PAGE) {
    const data = await get(`roms?${query}&limit=${PAGE}&offset=${offset}`);
    const items = itemsOf(data);
    if (!items) throw explain(new SyntaxError('roms'));
    for (const r of items) {
      if (r?.rom_user?.hidden) continue;
      const g = mapRom(r, platforms);
      if (g) games.push(g);
    }
    // Older versions ignore limit and send everything at once
    if (items.length < PAGE || Array.isArray(data) || (Number.isInteger(data.total) && offset + PAGE >= data.total)) break;
  }
  if (games.length >= MAX_GAMES) log('romm', `Stopped at ${MAX_GAMES} games`);
  return { games, profile: { name: 'RomM', platforms: new Set(games.map((g) => g.system)).size } };
}
