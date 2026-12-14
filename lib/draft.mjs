// Fearless draft recommendation engine (Category 2 core).
//
// Inputs (all explicit, shown in the UI):
//   - series state: game number, champions each team already used in earlier
//     games of the series (Fearless-locked for that team), current-game bans,
//     current-game picks by role for both teams;
//   - champion aggregates from the extractor (picks, bans, wins when picked,
//     early-objective association) — aggregates only, no per-game data;
//   - opponent macro fingerprint (first-objective tendency) from aggregates.
//
// Outputs: ranked next-pick candidates per open role and ranked ban
// candidates, each with a score breakdown so a coach can see *why*.
//
// Scoring (transparent, additive, each component roughly in [-1, 1]):
//   strength   shrunk win rate when picked: (wins + k*0.5) / (picks + k)
//   presence   pick+ban rate across the corpus (meta priority)
//   macroFit   champion early-objective association vs opponent tendency:
//              vs a dragon-first opponent, favour champions whose teams
//              secured first dragon often; vs a grubs-first opponent, favour
//              first-grubs association. This is an association in aggregate
//              data, not a causal claim about the champion.
//   roleFit    primary role 1, secondary 0.6, flex/unknown 0.3
// Ban score additionally weights opponent presence and macro fit, because a
// ban's value is denying the opponent their plan.

import { ROLES, rolesFor, fitsRole } from './roles.mjs';

export const SCORE_WEIGHTS = {
  pick: { strength: 0.45, presence: 0.25, macroFit: 0.2, roleFit: 0.1 },
  ban: { strength: 0.35, presence: 0.4, macroFit: 0.25 },
};

const SHRINK_K = 20;

export function shrunkWinRate(champ) {
  const picks = champ?.picks ?? 0;
  const wins = champ?.wins ?? 0;
  return (wins + SHRINK_K * 0.5) / (picks + SHRINK_K);
}

export function presenceRate(champ, totalGames) {
  if (!totalGames) return 0;
  return Math.min(1, ((champ?.picks ?? 0) + (champ?.bans ?? 0)) / totalGames);
}

/**
 * Macro fit in [-1, 1]. opponentFirstObjective: {dragon: rate, voidGrubs: rate}
 * = share of opponent games where they took that objective first.
 * champ.firstDrakeRate / firstGrubRate: share of the champion's picked games
 * where their team secured first dragon / first void grubs.
 */
export function macroFit(champ, opponentFirstObjective) {
  if (!champ || !opponentFirstObjective) return 0;
  const d = (champ.firstDrakeRate ?? 0.5) - 0.5;
  const g = (champ.firstGrubRate ?? 0.5) - 0.5;
  const oppD = opponentFirstObjective.dragon ?? 0;
  const oppG = opponentFirstObjective.voidGrubs ?? 0;
  const denom = oppD + oppG;
  if (!denom) return 0;
  return Math.max(-1, Math.min(1, (2 * (d * oppD + g * oppG)) / denom));
}

export function roleFit(championName, role) {
  const roles = rolesFor(championName);
  if (roles[0] === role) return 1;
  if (roles.includes(role)) return 0.6;
  if (roles.includes('flex')) return 0.3;
  return 0;
}

/**
 * Champions unavailable to `side` in the current game: Fearless-locked
 * (used by that team earlier in the series), banned this game, or already
 * picked this game by either team.
 */
export function unavailableChampions(state, side) {
  const locked = new Set(state.locked?.[side] ?? []);
  const banned = new Set(state.bans ?? []);
  const picked = new Set();
  for (const s of ['us', 'them']) {
    for (const champ of Object.values(state.picks?.[s] ?? {})) {
      if (champ) picked.add(champ);
    }
  }
  return { locked, banned, picked, all: new Set([...locked, ...banned, ...picked]) };
}

export function openRoles(state, side) {
  return ROLES.filter((role) => !state.picks?.[side]?.[role]);
}

function scorePick(name, champ, role, ctx) {
  const strength = (shrunkWinRate(champ) - 0.5) * 2;
  const presence = presenceRate(champ, ctx.totalGames);
  const fit = macroFit(champ, ctx.opponentFirstObjective);
  const rf = roleFit(name, role);
  const w = SCORE_WEIGHTS.pick;
  const total = w.strength * strength + w.presence * presence + w.macroFit * fit + w.roleFit * rf;
  return { champion: name, role, total, parts: { strength, presence, macroFit: fit, roleFit: rf } };
}

function scoreBan(name, champ, ctx) {
  const strength = (shrunkWinRate(champ) - 0.5) * 2;
  const presence = presenceRate(champ, ctx.totalGames);
  const fit = macroFit(champ, ctx.opponentFirstObjective);
  const w = SCORE_WEIGHTS.ban;
  const total = w.strength * strength + w.presence * presence + w.macroFit * fit;
  return { champion: name, total, parts: { strength, presence, macroFit: fit } };
}

/**
 * Recommend next picks per open role for `side`, and ban candidates against
 * the opponent. `champions` is the aggregates map name -> stats.
 * ctx: { totalGames, opponentFirstObjective }
 */
export function recommend(state, champions, ctx, { side = 'us', perRole = 5, banCount = 8 } = {}) {
  const oppSide = side === 'us' ? 'them' : 'us';
  const unavailUs = unavailableChampions(state, side).all;
  const unavailOpp = unavailableChampions(state, oppSide).all;

  const picksByRole = {};
  for (const role of openRoles(state, side)) {
    const scored = [];
    for (const [name, champ] of Object.entries(champions)) {
      if (unavailUs.has(name)) continue;
      if (!fitsRole(name, role)) continue;
      if ((champ.picks ?? 0) < 3) continue; // too little evidence to recommend
      scored.push(scorePick(name, champ, role, ctx));
    }
    scored.sort((a, b) => b.total - a.total);
    picksByRole[role] = scored.slice(0, perRole);
  }

  const banScored = [];
  for (const [name, champ] of Object.entries(champions)) {
    if (unavailOpp.has(name)) continue; // already locked/banned/picked for them
    if ((champ.picks ?? 0) + (champ.bans ?? 0) < 5) continue;
    banScored.push(scoreBan(name, champ, ctx));
  }
  banScored.sort((a, b) => b.total - a.total);

  return { picksByRole, bans: banScored.slice(0, banCount) };
}

/** Fearless pool pressure: how many distinct champions each team has burned. */
export function fearlessPressure(state) {
  return {
    gameNumber: state.gameNumber ?? 1,
    usLocked: (state.locked?.us ?? []).length,
    themLocked: (state.locked?.them ?? []).length,
    // In a BO5 game 5, each team has 20 champions locked before draft starts.
    projectedLockedByGame5: {
      us: (state.locked?.us ?? []).length + 5 * Math.max(0, 5 - (state.gameNumber ?? 1)),
      them: (state.locked?.them ?? []).length + 5 * Math.max(0, 5 - (state.gameNumber ?? 1)),
    },
  };
}
