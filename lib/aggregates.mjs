// Shape validation for data/aggregates.json, so a wrong or truncated file
// produces a readable error instead of a blank page. Pure and testable:
// the browser entry point (app.js) and the test suite share this check.

export function validateAggregates(data) {
  const errors = [];
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { ok: false, errors: ['file does not contain a JSON object'] };
  }
  if (typeof data.generatedAt !== 'string' || !data.generatedAt) {
    errors.push('missing generatedAt timestamp');
  }
  const c = data.coverage;
  if (!c || typeof c !== 'object') {
    errors.push('missing coverage object');
  } else {
    if (!Number.isFinite(c.gamesAggregated)) errors.push('coverage.gamesAggregated is not a number');
    if (!Number.isFinite(c.seriesProcessed)) errors.push('coverage.seriesProcessed is not a number');
    if (!c.dateRange || typeof c.dateRange !== 'object') errors.push('missing coverage.dateRange');
    if (!c.gamesFiltered || !Number.isFinite(c.gamesFiltered.sessionInvalid)) {
      errors.push('missing coverage.gamesFiltered.sessionInvalid');
    }
  }
  if (!data.league || typeof data.league !== 'object') {
    errors.push('missing league baseline');
  }
  if (!Array.isArray(data.teams) || data.teams.length === 0) {
    errors.push('teams is empty or not a list');
  } else {
    const bad = data.teams.findIndex(
      (t) => !t || t.id == null || typeof t.name !== 'string' || !Number.isFinite(t.games),
    );
    if (bad >= 0) errors.push(`teams[${bad}] is missing id, name or games`);
  }
  if (!data.champions || typeof data.champions !== 'object' || Array.isArray(data.champions)
      || Object.keys(data.champions).length === 0) {
    errors.push('champions is empty or not an object');
  }
  return { ok: errors.length === 0, errors };
}

// Champion names the user typed that the aggregates do not know. The draft
// engine can only score known champions, so unknown names must be surfaced
// rather than silently ignored. Case-insensitive, duplicates collapsed.
export function unknownChampions(names, champions) {
  const known = new Set(Object.keys(champions ?? {}).map((n) => n.toLowerCase()));
  const seen = new Set();
  const unknown = [];
  for (const raw of names ?? []) {
    const name = String(raw ?? '').trim();
    if (!name) continue;
    const key = name.toLowerCase();
    if (known.has(key) || seen.has(key)) continue;
    seen.add(key);
    unknown.push(name);
  }
  return unknown;
}
