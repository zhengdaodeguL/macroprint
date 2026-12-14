// Fingerprint comparison + macro warning card logic (shared by UI and tests).

export const METRICS = [
  { key: 'firstObjectiveDragon', label: 'Takes first objective = dragon', get: (t) => t.firstObjective?.dragon, fmt: pct },
  { key: 'firstObjectiveGrubs', label: 'Takes first objective = void grubs', get: (t) => t.firstObjective?.voidGrubs, fmt: pct },
  { key: 'firstDrakeRate', label: 'Secures first dragon', get: (t) => t.firstDrakeRate, fmt: pct },
  { key: 'firstGrubRate', label: 'Secures first void grubs', get: (t) => t.firstGrubRate, fmt: pct },
  { key: 'scuttlerTopRate', label: 'Takes top scuttler (≥1 by 14:00)', get: (t) => t.scuttlerTopRate, fmt: pct },
  { key: 'scuttlerBotRate', label: 'Takes bot scuttler (≥1 by 14:00)', get: (t) => t.scuttlerBotRate, fmt: pct },
  { key: 'platesTotal', label: 'Turret plates by 14:00', get: (t) => t.platesPerGame?.total, fmt: num },
  { key: 'plateTopShare', label: 'Plate share — top lane', get: (t) => t.plateLaneShare?.top, fmt: pct },
  { key: 'plateMidShare', label: 'Plate share — mid lane', get: (t) => t.plateLaneShare?.mid, fmt: pct },
  { key: 'plateBotShare', label: 'Plate share — bot lane', get: (t) => t.plateLaneShare?.bot, fmt: pct },
  { key: 'kills14', label: 'Kills by 14:00', get: (t) => t.kills14?.mean ?? t.kills14, fmt: num },
  { key: 'levelUps14', label: 'Level-ups by 14:00 (tempo)', get: (t) => t.levelUps14?.mean ?? t.levelUps14, fmt: num },
  { key: 'purchases14', label: 'Item purchases by 14:00 (tempo)', get: (t) => t.purchases14?.mean ?? t.purchases14, fmt: num },
  { key: 'vision14', label: 'Team vision score near 14:00', get: (t) => t.vision14?.mean ?? t.vision14, fmt: num },
];

function pct(v) { return v == null ? '—' : `${(v * 100).toFixed(1)}%`; }
function num(v) { return v == null ? '—' : Number(v).toFixed(2); }

/**
 * Deviation of a team metric from league baseline, in baseline standard
 * deviations where available, else relative difference for rates.
 * For rate metrics the sampling sd of a proportion at the team's sample
 * size is used, so small-sample teams don't produce spurious warnings.
 */
export function deviations(team, league) {
  const out = [];
  for (const m of METRICS) {
    const tv = m.get(team);
    const lv = m.get(league);
    if (tv == null || lv == null) continue;
    let z = null;
    const stat = league[m.key]?.sd != null ? league[m.key] : null;
    if (stat?.sd) z = (tv - lv) / stat.sd;
    else if (lv > 0 && lv < 1 && team.games) {
      const se = Math.sqrt((lv * (1 - lv)) / team.games);
      z = se ? (tv - lv) / se : null;
    }
    out.push({ key: m.key, label: m.label, teamValue: tv, leagueValue: lv, delta: tv - lv, z, fmt: m.fmt });
  }
  return out;
}

/** Top deviations as plain-English warning lines. */
export function warningCard(team, league, { top = 5, minAbsZ = 1.5 } = {}) {
  if (!team || !league) return [];
  return deviations(team, league)
    .filter((d) => d.z != null && Math.abs(d.z) >= minAbsZ)
    .sort((a, b) => Math.abs(b.z) - Math.abs(a.z))
    .slice(0, top)
    .map((d) => ({
      ...d,
      text: `${team.name}: ${d.label.toLowerCase()} ${d.fmt(d.teamValue)} vs league ${d.fmt(d.leagueValue)} ` +
        `(${d.delta >= 0 ? '+' : ''}${d.fmt(d.delta)}, ${Math.abs(d.z).toFixed(1)}σ, n=${team.games} games)`,
    }));
}
