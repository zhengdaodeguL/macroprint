// Pure series-state transitions for the Fearless draft planner.
// State shape mirrors app.js draftState():
// { gameNumber, locked: { us: [], them: [] }, bans: [], picks: { us: {role: name|null}, them: {...} } }

const clean = (names) => {
  const seen = new Set();
  const out = [];
  for (const raw of names ?? []) {
    const name = String(raw ?? '').trim();
    if (!name) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(name);
  }
  return out;
};

export function normalizeSeriesState(state) {
  const picks = { us: {}, them: {} };
  for (const side of ['us', 'them']) {
    for (const [role, name] of Object.entries(state?.picks?.[side] ?? {})) {
      picks[side][role] = String(name ?? '').trim() || null;
    }
  }
  const game = Number(state?.gameNumber);
  return {
    gameNumber: Number.isFinite(game) ? Math.min(5, Math.max(1, Math.trunc(game))) : 1,
    locked: {
      us: clean(state?.locked?.us),
      them: clean(state?.locked?.them),
    },
    bans: clean(state?.bans),
    picks,
  };
}

// Finish the current game: both teams' picks become Fearless-locked for the
// rest of the series, bans and picks clear, and the game number advances
// (capped at 5, so finishing game 5 just locks its picks).
export function advanceSeries(state) {
  const s = normalizeSeriesState(state);
  const lockedUs = clean([...s.locked.us, ...Object.values(s.picks.us)]);
  const lockedThem = clean([...s.locked.them, ...Object.values(s.picks.them)]);
  const picks = { us: {}, them: {} };
  for (const side of ['us', 'them']) {
    for (const role of Object.keys(s.picks[side])) picks[side][role] = null;
  }
  return {
    gameNumber: Math.min(5, s.gameNumber + 1),
    locked: { us: lockedUs, them: lockedThem },
    bans: [],
    picks,
  };
}

export function serializeSeriesState(state) {
  return JSON.stringify(normalizeSeriesState(state));
}

export function parseSeriesState(text) {
  if (!text) return null;
  try {
    return normalizeSeriesState(JSON.parse(text));
  } catch {
    return null;
  }
}
