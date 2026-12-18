// Configuration: loads the optional .env file (no external dependency)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function loadDotEnv(file) {
  if (!fs.existsSync(file)) return;
  for (const raw of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = val;
  }
}

loadDotEnv(path.join(ROOT, '.env'));

const env = (k, d = '') => (process.env[k] ?? d).toString().trim();
const bool = (k, d = false) => {
  const v = env(k, d ? 'true' : 'false').toLowerCase();
  return ['1', 'true', 'yes', 'oui', 'on'].includes(v);
};

export const config = {
  port: Number(env('PORT', '8080')),
  host: env('HOST', '0.0.0.0'),
  dataDir: path.resolve(ROOT, env('DATA_DIR', 'data')),
  museumName: env('MUSEUM_NAME', 'Playroom'),
  syncIntervalHours: Number(env('SYNC_INTERVAL_HOURS', '6')),
  syncOnStart: bool('SYNC_ON_START', true),
  // "Now playing" check every X seconds (0 = disabled)
  presenceIntervalSec: Number(env('PRESENCE_INTERVAL_SECONDS', '120')),
  // Behind a reverse proxy (Nginx, Caddy, Traefik): trust X-Forwarded-For / X-Forwarded-Proto
  trustProxy: bool('TRUST_PROXY', false),
  // Collection visible without signing in (can be changed later in Settings)
  visibility: env('VISIBILITY', 'public') === 'private' ? 'private' : 'public',
  demo: bool('DEMO', false),
  // Once a day, ask GitHub whether a newer Playroom release exists (shown to the owner only)
  updateCheck: bool('UPDATE_CHECK', true),
  // Nillume polls: yes/no answers on feature ideas. Off until the owner turns it on; settings.json overrides this.
  // The address can only be an https site (http on this machine, for tests).
  polls: {
    enabled: false,
    key: '',
    url: /^https:\/\/[a-z0-9.-]+(:\d{1,5})?$|^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/i.test(env('NILLUME_URL', '')) ? env('NILLUME_URL') : 'https://nillume.com',
  },

  steam: {
    apiKey: env('STEAM_API_KEY'),
    steamId: env('STEAM_ID'),
    includeFreeGames: bool('STEAM_INCLUDE_FREE_GAMES', true),
    // ProtonDB rating on each game (unofficial source, so off by default)
    protondb: bool('STEAM_PROTONDB', false),
    hideNeverPlayed: bool('STEAM_HIDE_NEVER_PLAYED', false),
  },
  psn: {
    npsso: env('PSN_NPSSO'),
  },
  xbox: {
    openxblKey: env('OPENXBL_API_KEY'),
    // Xbox playtime costs one request per game: capped to respect the OpenXBL quota
    playtimeMaxTitles: Number(env('XBOX_PLAYTIME_MAX_TITLES', '40')),
  },
  igdb: {
    clientId: env('IGDB_CLIENT_ID'),
    clientSecret: env('IGDB_CLIENT_SECRET'),
  },
  // RomM (https://romm.app): self-hosted ROM manager, read with a Client API Token
  romm: {
    url: env('ROMM_URL'),
    token: env('ROMM_TOKEN'),
  },
  // Notifications after a sync: off, discord, ntfy, gotify or json (any webhook)
  webhook: {
    type: ['discord', 'ntfy', 'gotify', 'json'].includes(env('WEBHOOK_TYPE')) ? env('WEBHOOK_TYPE') : 'off',
    // The address holds a token (Discord, Gotify): treated as a secret
    url: env('WEBHOOK_URL'),
    events: env('WEBHOOK_EVENTS', 'achievements,platinum,completed,syncError'),
  },
};

// Values that must never appear in a log or a response (recomputed when keys change)
Object.defineProperty(config, 'secrets', {
  get: () => [config.steam.apiKey, config.psn.npsso, config.xbox.openxblKey, config.igdb.clientSecret, config.romm.token, config.webhook.url].filter((s) => s && s.length >= 8),
});
