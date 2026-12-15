// Genres and themes (names from IGDB, in English)
export const valuesOf = (games, field) => [...new Set(games.flatMap((g) => g[field] || []))].sort((a, b) => a.localeCompare(b));
export const byTag = (games, field, value) => (value ? games.filter((g) => g[field]?.includes(value)) : games);
