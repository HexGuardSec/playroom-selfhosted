// Wishlist and collections, stored in data/wishlist.json and data/collections.json
// - Wishlist: games the owner does not have yet, entered from IGDB or by hand, with a release date.
// - Collections: ordered lists of games of the collection (a "retro Zelda marathon"), closed once finished.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { config } from './config.js';
import { validGameId, FORMATS } from './notes.js';

export const MAX_WISHES = 1000;
export const MAX_COLLECTIONS = 200;
export const MAX_COLLECTION_GAMES = 500;

const WISH_ID = /^wish-[a-f0-9]{12}$/;
const COLLECTION_ID = /^col-[a-f0-9]{12}$/;
export const validWishId = (id) => typeof id === 'string' && WISH_ID.test(id);
export const validCollectionId = (id) => typeof id === 'string' && COLLECTION_ID.test(id);
const newId = (prefix) => `${prefix}-${crypto.randomBytes(6).toString('hex')}`;

const file = (name) => path.join(config.dataDir, name);
function readList(name) {
  try {
    const data = JSON.parse(fs.readFileSync(file(name), 'utf8'));
    return Array.isArray(data) ? data.filter((x) => x && typeof x === 'object' && !Array.isArray(x)) : [];
  } catch {
    return [];
  }
}
function writeList(name, list) {
  const tmp = `${file(name)}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(list, null, 2));
  fs.renameSync(tmp, file(name));
}

class Invalid extends Error {}
export const isInvalid = (e) => e instanceof Invalid;
export const notFound = (e) => e instanceof Invalid && e.code === 'notFound';
const invalid = (msg, code = 'invalid') => Object.assign(new Invalid(msg), { code });

// ---------- Field checks ----------
const text = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max) : '');
const longText = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '').trim().slice(0, max) : '');
const httpsUrl = (v) => (typeof v === 'string' && /^https:\/\/[^\s"'<>]{4,500}$/.test(v) ? v : null);
/** YYYY-MM-DD that is a real calendar day, or null */
export function validDate(v) {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v ? v : null;
}

// ---------- Wishlist ----------
export const readWishlist = () => readList('wishlist.json').filter((w) => validWishId(w.id));

function cleanWish(input, prev = {}) {
  const title = text(input?.title ?? prev.title, 150);
  if (!title) throw invalid('Missing title');
  const pick = (k, fn) => (input && k in input ? fn(input[k]) : prev[k] ?? null);
  return {
    title,
    system: pick('system', (v) => text(v, 60) || null),
    cover: pick('cover', httpsUrl),
    igdbId: pick('igdbId', (v) => (Number.isInteger(v) && v > 0 ? v : null)),
    releaseDate: pick('releaseDate', validDate),
    format: pick('format', (v) => (FORMATS.includes(v) ? v : null)),
    price: pick('price', (v) => text(v, 40) || null),
    url: pick('url', httpsUrl),
    note: pick('note', (v) => longText(v, 500) || null),
  };
}

export function addWish(input) {
  const list = readWishlist();
  if (list.length >= MAX_WISHES) throw invalid('The wishlist is full');
  const wish = { id: newId('wish'), ...cleanWish(input), addedAt: new Date().toISOString() };
  list.push(wish);
  writeList('wishlist.json', list);
  return wish;
}

export function updateWish(id, input) {
  const list = readWishlist();
  const i = list.findIndex((w) => w.id === id);
  if (i < 0) throw invalid('Unknown wish', 'notFound');
  list[i] = { id, ...cleanWish(input, list[i]), addedAt: list[i].addedAt };
  writeList('wishlist.json', list);
  return list[i];
}

export function removeWish(id) {
  const list = readWishlist();
  const next = list.filter((w) => w.id !== id);
  if (next.length === list.length) throw invalid('Unknown wish', 'notFound');
  writeList('wishlist.json', next);
}

// ---------- Collections ----------
export const readCollections = () => readList('collections.json').filter((c) => validCollectionId(c.id));

function cleanGames(v) {
  if (!Array.isArray(v)) throw invalid('Invalid games');
  // Same game once, in the order given
  const ids = [...new Set(v.filter(validGameId))];
  if (ids.length !== v.length) throw invalid('Invalid games');
  if (ids.length > MAX_COLLECTION_GAMES) throw invalid('Too many games');
  return ids;
}

export function addCollection(input) {
  const list = readCollections();
  if (list.length >= MAX_COLLECTIONS) throw invalid('Too many collections');
  const name = text(input?.name, 80);
  if (!name) throw invalid('Missing name');
  const now = new Date().toISOString();
  const col = {
    id: newId('col'),
    name,
    description: longText(input?.description, 500),
    games: input?.games === undefined ? [] : cleanGames(input.games),
    createdAt: now,
    updatedAt: now,
    closedAt: null,
  };
  list.push(col);
  writeList('collections.json', list);
  return col;
}

/** Partial update: name, description, games (full ordered list) and closed (true / false) */
export function updateCollection(id, input) {
  const list = readCollections();
  const i = list.findIndex((c) => c.id === id);
  if (i < 0) throw invalid('Unknown collection', 'notFound');
  const col = { ...list[i] };
  if (input && 'name' in input) {
    col.name = text(input.name, 80);
    if (!col.name) throw invalid('Missing name');
  }
  if (input && 'description' in input) col.description = longText(input.description, 500);
  if (input && 'games' in input) col.games = cleanGames(input.games);
  if (input && 'closed' in input) {
    if (typeof input.closed !== 'boolean') throw invalid('Invalid state');
    col.closedAt = input.closed ? col.closedAt || new Date().toISOString() : null;
  }
  col.updatedAt = new Date().toISOString();
  list[i] = col;
  writeList('collections.json', list);
  return col;
}

export function removeCollection(id) {
  const list = readCollections();
  const next = list.filter((c) => c.id !== id);
  if (next.length === list.length) throw invalid('Unknown collection', 'notFound');
  writeList('collections.json', next);
}

/** Shape checks used when a backup is restored */
export const wishlistShapeOk = (v) => Array.isArray(v) && v.length <= MAX_WISHES && v.every((w) => w && validWishId(w.id) && typeof w.title === 'string');
export const collectionsShapeOk = (v) =>
  Array.isArray(v) && v.length <= MAX_COLLECTIONS &&
  v.every((c) => c && validCollectionId(c.id) && typeof c.name === 'string' && Array.isArray(c.games) && c.games.every(validGameId));
