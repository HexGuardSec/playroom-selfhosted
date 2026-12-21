// Subscription services shown on the poster. Names are brands: they are not translated.
// Keep in step with SERVICES in public/app.js (a test compares them).
export const SERVICES = {
  gamepass: 'Game Pass',
  psplus: 'PS Plus',
  psplus_essential: 'PS Plus Essential',
  psplus_extra: 'PS Plus Extra',
  psplus_premium: 'PS Plus Premium',
  ubisoftplus: 'Ubisoft+',
  eaplay: 'EA Play',
  switchonline: 'Nintendo Switch Online',
  applearcade: 'Apple Arcade',
};
export const SERVICE_KEYS = Object.keys(SERVICES);

const flat = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9+]/g, '');
// Source names an import can carry (Playnite library or source), compared once flattened
const SOURCE_HINTS = [
  [/gamepass/, 'gamepass'],
  [/psplus|playstationplus/, 'psplus'],
  [/ubisoft(\+|plus)|uplay\+/, 'ubisoftplus'],
  [/eaplay/, 'eaplay'],
  [/switchonline/, 'switchonline'],
  [/applearcade/, 'applearcade'],
];
/** The subscription behind an imported game's source, or null (a normal store gives null) */
export function serviceOfSource(source) {
  const s = flat(source);
  const hit = SOURCE_HINTS.find(([re]) => re.test(s));
  return hit ? hit[1] : null;
}
