// "Statuses" view: the games the owner marked by hand, separate from the 100 % achievements count
export const VIEW_STATUSES = ['playing', 'done', 'todo', 'dropped'];

/** { status: games }, latest note change first. noteOf resolves a game's note (alternative ids included). */
export function groupByStatus(games, noteOf) {
  const changed = (g) => noteOf(g)?.updatedAt || '';
  return Object.fromEntries(
    VIEW_STATUSES.map((s) => [s, games.filter((g) => noteOf(g)?.status === s).sort((a, b) => changed(b).localeCompare(changed(a)))])
  );
}
