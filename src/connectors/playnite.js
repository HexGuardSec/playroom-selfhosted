// Playnite (https://playnite.link): import of a library exported to CSV
// (Library Exporter Advanced extension) or JSON. Playroom stays independent from Playnite:
// the file is read once, its games are kept in data/playnite.json.
import fs from 'node:fs';
import { serviceOfSource } from '../services.js';
import path from 'node:path';
import crypto from 'node:crypto';
import { round1 } from '../util.js';

export const MAX_FILE = 20_000_000;
const MAX_GAMES = 20_000;

export const playniteFile = (dataDir) => path.join(dataDir, 'playnite.json');

/** Header name → field, compared without case, accents, spaces or punctuation */
const COLUMNS = {
  title: ['name', 'title', 'game', 'gamename', 'nom', 'titre'],
  id: ['id', 'gameid', 'playniteid'],
  platform: ['platform', 'platforms', 'plateforme', 'plateformes'],
  source: ['source', 'sources', 'library', 'librarysource', 'store'],
  playtime: ['playtime', 'timeplayed', 'playtimeseconds', 'tempsdejeu'],
  playtimeMinutes: ['playtimeminutes', 'minutesplayed', 'playtimemin'],
  playtimeHours: ['playtimehours', 'hoursplayed', 'hours', 'heures'],
  completion: ['completionstatus', 'completion', 'status', 'statut'],
  lastPlayed: ['lastactivity', 'lastplayed', 'lastplaytime', 'derniereactivite'],
  hidden: ['hidden', 'ishidden', 'masque'],
};
const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

/** RFC 4180 CSV: quoted fields, doubled quotes, line breaks inside quotes. The separator is detected. */
export function parseCsv(text) {
  text = text.replace(/^﻿/, '');
  const firstLine = text.slice(0, text.search(/\r?\n|$/));
  const sep = [',', ';', '\t'].map((c) => [c, firstLine.split(c).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && cell === '') quoted = true;
    else if (c === sep) {
      row.push(cell);
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  if (cell !== '' || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((v) => v.trim() !== ''));
}

/** Playnite stores playtime in seconds. Also understands "12:34:56", "12h 30m" and plain hours or minutes columns. */
export function parsePlaytime(value, unit = 'seconds') {
  const s = String(value ?? '').trim();
  if (!s) return 0;
  let m = s.match(/^(\d+):([0-5]?\d):([0-5]?\d)$/);
  if (m) return round1(Number(m[1]) + Number(m[2]) / 60 + Number(m[3]) / 3600);
  m = s.match(/^(?:(\d+(?:[.,]\d+)?)\s*h)?\s*(?:(\d+)\s*m(?:in)?)?$/i);
  if (m && (m[1] || m[2])) return round1(Number((m[1] || '0').replace(',', '.')) + Number(m[2] || 0) / 60);
  const n = Number(s.replace(',', '.'));
  if (!Number.isFinite(n) || n < 0) return 0;
  return round1(unit === 'hours' ? n : unit === 'minutes' ? n / 60 : n / 3600);
}

function parseDate(v) {
  const s = String(v ?? '').trim();
  if (!s) return null;
  // Day first (European format): 31/12/2025 or 31.12.2025
  const eu = s.match(/^(\d{1,2})[/.](\d{1,2})[/.](\d{4})(?:[ T](\d{1,2}):(\d{2}))?/);
  const t = eu ? Date.UTC(Number(eu[3]), Number(eu[2]) - 1, Number(eu[1]), Number(eu[4] || 0), Number(eu[5] || 0)) : Date.parse(s);
  if (!Number.isFinite(t) || t < Date.UTC(1990, 0, 1) || t > Date.now() + 86400_000) return null;
  return new Date(t).toISOString();
}

const truthy = (v) => /^(true|yes|1|oui|vrai)$/i.test(String(v ?? '').trim());
// Playnite writes several values in one cell: "PC (Windows), Nintendo Switch"
const first = (v) => String(v ?? '').split(/[;,|]/)[0].trim();

/** Turns the rows of a file (objects with any header names) into Playroom games */
export function mapRecords(records) {
  if (!records.length) return [];
  const headers = Object.keys(records[0]);
  const find = (field) => headers.find((h) => COLUMNS[field].includes(norm(h)));
  const col = Object.fromEntries(Object.keys(COLUMNS).map((f) => [f, find(f)]));
  if (!col.title) throw Object.assign(new Error('No column with the game names (Name)'), { code: 'columns' });

  const games = [];
  const seen = new Set();
  for (const r of records.slice(0, MAX_GAMES)) {
    const title = String(r[col.title] ?? '').trim().slice(0, 200);
    if (!title || (col.hidden && truthy(r[col.hidden]))) continue;
    const source = first(col.source && r[col.source]).slice(0, 60);
    const system = first(col.platform && r[col.platform]).slice(0, 80);
    const hours = col.playtime ? parsePlaytime(r[col.playtime]) : col.playtimeMinutes ? parsePlaytime(r[col.playtimeMinutes], 'minutes') : col.playtimeHours ? parsePlaytime(r[col.playtimeHours], 'hours') : 0;
    const status = norm(col.completion && r[col.completion]);
    // Playnite's own id when exported, otherwise a stable hash of the game
    const rawId = String((col.id && r[col.id]) || '').trim();
    const key = /^[\w-]{6,64}$/.test(rawId) ? rawId.toLowerCase() : crypto.createHash('sha256').update(`${title}|${source}|${system}`).digest('hex').slice(0, 16);
    const id = `playnite-${key}`;
    if (seen.has(id)) continue;
    seen.add(id);
    games.push({
      id,
      platform: 'pc',
      store: storeOf(source),
      system: system || source || 'PC',
      source,
      title,
      cover: null,
      coverFallback: null,
      hero: null,
      hours,
      lastPlayed: parseDate(col.lastPlayed && r[col.lastPlayed]),
      achievements: null,
      completed: status === 'completed' || status === '100',
      completedAt: null,
      url: null,
    });
  }
  return games;
}

/** Reads a CSV or JSON export. Throws an Error with a code ("format", "columns", "empty"). */
export function parsePlayniteFile(name, content) {
  if (typeof content !== 'string' || !content.trim()) throw Object.assign(new Error('Empty file'), { code: 'empty' });
  let records;
  const looksJson = /\.json$/i.test(name || '') || /^\s*[[{]/.test(content);
  if (looksJson) {
    let data;
    try {
      data = JSON.parse(content.replace(/^﻿/, ''));
    } catch {
      throw Object.assign(new Error('Invalid JSON'), { code: 'format' });
    }
    records = Array.isArray(data) ? data : Array.isArray(data?.games) ? data.games : Array.isArray(data?.Games) ? data.Games : null;
    if (!records) throw Object.assign(new Error('No list of games in this JSON file'), { code: 'format' });
    // Nested values (lists of platforms, objects with a Name) become plain text
    const flat = (v) => (Array.isArray(v) ? v.map(flat).join(', ') : v && typeof v === 'object' ? v.Name ?? v.name ?? '' : v);
    records = records.filter((r) => r && typeof r === 'object').map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, flat(v)])));
  } else {
    const rows = parseCsv(content);
    if (rows.length < 2) throw Object.assign(new Error('No game in this file'), { code: 'empty' });
    const [head, ...body] = rows;
    records = body.map((r) => Object.fromEntries(head.map((h, i) => [h.trim(), r[i] ?? ''])));
  }
  const games = mapRecords(records);
  if (!games.length) throw Object.assign(new Error('No game in this file'), { code: 'empty' });
  return games;
}

// PC games share one platform ("pc"); the store is kept to filter inside that tab.
// Other sources (emulators, rarer stores) are filed under "other".
const STORE_PLATFORM = {
  steam: 'steam',
  gog: 'gog', goggalaxy: 'gog',
  epic: 'epic', epicgames: 'epic', epicgamesstore: 'epic',
  ea: 'ea', eaapp: 'ea', origin: 'ea',
  ubisoft: 'ubisoft', ubisoftconnect: 'ubisoft', uplay: 'ubisoft',
  itch: 'itch', itchio: 'itch',
};
export const STORES = [...new Set(Object.values(STORE_PLATFORM)), 'other'];
export const storeOf = (source) => STORE_PLATFORM[norm(source)] || 'other';

// Sources already synced by Playroom: their games would appear twice
const SOURCE_PLATFORM = { steam: 'steam', playstation: 'playstation', psn: 'playstation', xbox: 'xbox', microsoftstore: 'xbox', xboxgamepass: 'xbox' };
export const duplicateOf = (g) => SOURCE_PLATFORM[norm(g.source)] || null;

/** Subscription behind a game, from where Playnite got it (Game Pass, PS Plus...) */
export const serviceOf = (g) => serviceOfSource(g.source) || serviceOfSource(g.system);

/** Saves an import. skipPlatforms: platforms already synced (their games are left out). */
export function saveImport(dataDir, fileName, games, skipPlatforms = []) {
  const kept = games.filter((g) => !skipPlatforms.includes(duplicateOf(g)));
  // Games left out because their platform is synced anyway: their subscription is kept to tag the synced copy
  const subscriptions = games
    .filter((g) => skipPlatforms.includes(duplicateOf(g)) && serviceOf(g))
    .map((g) => ({ platform: duplicateOf(g), title: String(g.title || '').slice(0, 150), service: serviceOf(g) }));
  const data = { importedAt: new Date().toISOString(), fileName: String(fileName || '').slice(0, 120), games: kept, subscriptions };
  const file = playniteFile(dataDir);
  fs.writeFileSync(`${file}.tmp`, JSON.stringify(data));
  fs.renameSync(`${file}.tmp`, file);
  return { imported: kept.length, skipped: games.length - kept.length, importedAt: data.importedAt };
}

export function readImport(dataDir) {
  try {
    const data = JSON.parse(fs.readFileSync(playniteFile(dataDir), 'utf8'));
    return Array.isArray(data?.games) ? data : null;
  } catch {
    return null;
  }
}

export function removeImport(dataDir) {
  fs.rmSync(playniteFile(dataDir), { force: true });
}

/** Sync step: the imported games, as they were saved */
export function syncPlaynite(dataDir) {
  const data = readImport(dataDir);
  // Imports made before stores had their own tab are sorted again here
  return { games: (data?.games ?? []).map((g) => ({ ...g, platform: 'pc', store: storeOf(g.source), ...(serviceOf(g) ? { service: serviceOf(g) } : {}) })), profile: { name: 'Playnite', importedAt: data?.importedAt ?? null } };
}
