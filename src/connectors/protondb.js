// ProtonDB rating (how well a Windows game runs on Linux through Proton).
// ProtonDB has no official API: optional, off by default, cached, very few requests, fails quietly.
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config.js';
import { fetchJson, mapPool, log } from '../util.js';

export const TIERS = ['platinum', 'gold', 'silver', 'bronze', 'borked'];
const TTL_MS = 14 * 24 * 3600 * 1000;
const MAX_PER_SYNC = 150;
const file = () => path.join(config.dataDir, 'protondb.json');

export const tierOf = (data) => (TIERS.includes(data?.tier) ? data.tier : null);

function readCache() {
  try {
    const d = JSON.parse(fs.readFileSync(file(), 'utf8'));
    return d && typeof d === 'object' ? d : {};
  } catch {
    return {};
  }
}

/** Map appid -> tier ("platinum"… "borked") for the given Steam games. Never throws. */
export async function protonRatings(appids, now = Date.now()) {
  const cache = readCache();
  const todo = appids.filter((a) => !(cache[a] && now - cache[a].at < TTL_MS)).slice(0, MAX_PER_SYNC);
  let failed = 0;
  await mapPool(todo, 3, async (appid) => {
    if (failed >= 5) return;
    try {
      cache[appid] = { tier: tierOf(await fetchJson(`https://www.protondb.com/api/v1/reports/summaries/${appid}.json`, {}, { retries: 0 })), at: now };
    } catch (e) {
      if (e?.status === 404) cache[appid] = { tier: null, at: now };
      else failed++;
    }
  });
  if (failed) log('protondb', `${failed} requests failed, ratings kept as they were`);
  try {
    fs.mkdirSync(config.dataDir, { recursive: true });
    fs.writeFileSync(`${file()}.tmp`, JSON.stringify(cache));
    fs.renameSync(`${file()}.tmp`, file());
  } catch { /* the cache is a convenience */ }
  return new Map(appids.map((a) => [a, cache[a]?.tier ?? null]));
}
