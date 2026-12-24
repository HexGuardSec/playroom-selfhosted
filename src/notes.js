// Personal notes: tier (S to D), rating out of 10, status and review, stored in data/notes.json
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';
import { SERVICE_KEYS } from './services.js';

// Reserved JavaScript names are rejected as ids (prototype pollution protection)
const RESERVED = new Set(['__proto__', 'constructor', 'prototype']);
export const validGameId = (id) => typeof id === 'string' && /^[a-z]+-[\w.:-]{1,150}$/i.test(id) && !RESERVED.has(id);

export const TIERS = ['S', 'A', 'B', 'C', 'D'];
// ignored = taken out of the pile of shame
// How the owner has the game: box, digital, or free with a subscription (PS Plus Essential, Game Pass...)
export const FORMATS = ['physical', 'digital', 'subscription'];
export const CURRENCIES = ['EUR', 'USD', 'GBP', 'CHF', 'CAD', 'AUD', 'JPY', 'CNY', 'KRW', 'BRL', 'PLN', 'TRY'];
export const STATUSES = ['todo', 'playing', 'done', 'dropped', 'ignored'];

const file = () => path.join(config.dataDir, 'notes.json');

export function readNotes() {
  try {
    const data = JSON.parse(fs.readFileSync(file(), 'utf8'));
    // Prototype-less object: a crafted key in the file cannot change anything
    return Object.assign(Object.create(null), data && typeof data === 'object' ? data : {});
  } catch {
    return Object.create(null);
  }
}

/** A real calendar day (YYYY-MM-DD), or null */
const isoDay = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v ? v : null);

/** Validates and saves a game's note. An empty note deletes the entry. */
export function saveNote(gameId, input) {
  if (!validGameId(gameId)) throw new Error('Invalid game id');
  const tier = TIERS.includes(input?.tier) ? input.tier : null;
  const rating =
    input?.rating === null || input?.rating === undefined || input?.rating === ''
      ? null
      : Math.max(0, Math.min(10, Math.round(Number(input.rating) * 2) / 2));
  if (rating !== null && Number.isNaN(rating)) throw new Error('Invalid rating');
  const status = STATUSES.includes(input?.status) ? input.status : null;
  const review = typeof input?.review === 'string' ? input.review.trim().slice(0, 2000) : '';
  // Game type set by hand (otherwise detected automatically)
  const format = FORMATS.includes(input?.format) ? input.format : null;
  // Which subscription, only for a game marked as coming from one
  const service = format === 'subscription' && SERVICE_KEYS.includes(input?.service) ? input.service : null;
  // Corrections by hand for games whose source does not know (RomM): hours, last session, finished
  // Ownership: a field missing from the request keeps its value (other screens save the note without it)
  const prev = readNotes()[gameId] || {};
  const has = (k) => input !== null && typeof input === 'object' && k in input;
  const field = (k, parse) => (has(k) ? parse(input[k]) : prev[k] ?? null);
  const price = (v) => (v === '' || v === null || v === undefined || !Number.isFinite(Number(v)) || Number(v) < 0 || Number(v) > 100000 ? null : Math.round(Number(v) * 100) / 100);
  const owned = field('owned', (v) => (v === 'sold' ? 'sold' : null));
  const boughtOn = field('boughtOn', isoDay);
  let startedOn = field('startedOn', isoDay);
  let finishedOn = field('finishedOn', isoDay);
  const pricePaid = field('pricePaid', price);
  const priceSold = field('priceSold', price);
  // Kept only next to a price
  const currency = pricePaid === null && priceSold === null ? null : field('currency', (v) => (CURRENCIES.includes(v) ? v : null));
  // Dates filled in when the status changes, never for a status already there
  const today = new Date().toLocaleDateString('sv-SE');
  if (status === 'playing' && prev.status !== 'playing' && !startedOn) startedOn = today;
  if (status === 'done' && prev.status !== 'done' && !finishedOn) finishedOn = today;
  const manualHours = input?.manualHours === null || input?.manualHours === undefined || input?.manualHours === ''
    ? null
    : Math.max(0, Math.min(100000, Math.round(Number(input.manualHours) * 10) / 10));
  if (manualHours !== null && Number.isNaN(manualHours)) throw new Error('Invalid hours');
  const day = isoDay(input?.manualLastPlayed);
  const manualCompleted = typeof input?.manualCompleted === 'boolean' ? input.manualCompleted : null;
  const mode = ['solo', 'online', 'both', 'coop'].includes(input?.mode) ? input.mode : null;
  // Cover and background picked by hand
  const url = (v) => (typeof v === 'string' && /^https:\/\/[^\s"'<>]{4,500}$/.test(v) ? v : null);
  const cover = url(input?.cover);
  const hero = url(input?.hero);
  // Title typed by hand (store names can be ugly); the original title stays stored in the library
  const title = typeof input?.title === 'string' ? input.title.replace(/\s+/g, ' ').trim().slice(0, 150) : '';
  const hidden = input?.hidden === true;
  // IGDB game picked with the cover: also used for the time to beat
  const igdbId = Number.isInteger(input?.igdbId) && input.igdbId > 0 ? input.igdbId : null;

  const notes = readNotes();
  if (!tier && rating === null && !status && !review && !mode && !format && manualHours === null && !day && manualCompleted === null && !cover && !hidden && !title && !owned && !boughtOn && !startedOn && !finishedOn && pricePaid === null && priceSold === null) delete notes[gameId];
  else notes[gameId] = { tier, rating, status, review, mode, format, service, owned, boughtOn, startedOn, finishedOn, pricePaid, priceSold, currency, manualHours, manualLastPlayed: day, manualCompleted, title: title || null, cover, hero, igdbId: cover ? igdbId : null, hidden, updatedAt: new Date().toISOString() };

  const tmp = `${file()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(notes, null, 2));
  fs.renameSync(tmp, file());
  return notes[gameId] ?? null;
}

/** A renamed hand-typed game gets a new id: its note (dates, prices, rating...) follows it */
export function moveNote(oldId, newId) {
  if (oldId === newId || !validGameId(oldId) || !validGameId(newId)) return;
  const notes = readNotes();
  if (!notes[oldId]) return;
  notes[newId] = notes[oldId];
  delete notes[oldId];
  const tmp = `${file()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(notes, null, 2));
  fs.renameSync(tmp, file());
}

/** Splits visible games from games hidden by hand */
export function splitHidden(games, notes = readNotes()) {
  const isHidden = (g) => [g.id, ...(g.altIds || [])].some((id) => notes[id]?.hidden);
  return { visible: games.filter((g) => !isHidden(g)), hidden: games.filter(isHidden) };
}

/**
 * RomM games: hours, last session and "finished" typed by hand win over what RomM reports.
 * Returns a copy; the stored library is never changed.
 */
export function withManual(g, notes = readNotes()) {
  const n = [g.id, ...(g.altIds || [])].map((id) => notes[id]).find(Boolean);
  if (!n) return g;
  const out = { ...g };
  if (n.title) { out.originalTitle = g.title; out.title = n.title; }
  if (g.platform !== 'romm') return n.title ? out : g;
  if (typeof n.manualHours === 'number') out.hours = n.manualHours;
  if (n.manualLastPlayed) out.lastPlayed = new Date(`${n.manualLastPlayed}T12:00:00Z`).toISOString();
  if (typeof n.manualCompleted === 'boolean') out.completed = n.manualCompleted;
  return out;
}
