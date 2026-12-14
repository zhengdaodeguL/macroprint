// Private scrim CSV import. Parsed locally in the browser; never uploaded.
//
// Expected header (one row per scrim game, from the importing team's view):
//   date,opponent,side,result,first_objective,first_drake,first_grubs,
//   scuttler_top,scuttler_bot,plates_top,plates_mid,plates_bot,
//   kills14,level_ups14,purchases14,vision14
// side: blue|red; result: win|loss; first_objective: dragon|voidGrubs|none
// (the first neutral objective of the game, whoever took it — prefix with
// "us:"/"them:" e.g. "us:dragon" to say who took it; bare value means us).
// first_drake/first_grubs/scuttler_*: 1 if our team secured it first, else 0.
// Numeric columns may be left blank; blanks are skipped, not zero-filled.

export const SCRIM_COLUMNS = [
  'date', 'opponent', 'side', 'result', 'first_objective', 'first_drake',
  'first_grubs', 'scuttler_top', 'scuttler_bot', 'plates_top', 'plates_mid',
  'plates_bot', 'kills14', 'level_ups14', 'purchases14', 'vision14',
];

function splitLine(line) {
  const cells = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') quoted = false;
      else cur += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { cells.push(cur); cur = ''; }
    else cur += c;
  }
  cells.push(cur);
  return cells.map((s) => s.trim());
}

const num = (v) => {
  if (v === '' || v == null) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

export function parseScrimCsv(text) {
  const lines = String(text).split(/\r?\n/).filter((l) => l.trim().length);
  if (!lines.length) return { rows: [], errors: ['empty file'] };
  const header = splitLine(lines[0]).map((h) => h.toLowerCase());
  const errors = [];
  for (const col of ['side', 'result']) {
    if (!header.includes(col)) errors.push(`missing required column: ${col}`);
  }
  if (errors.length) return { rows: [], errors };

  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    const cells = splitLine(lines[i]);
    const raw = {};
    header.forEach((h, j) => { raw[h] = cells[j] ?? ''; });
    const side = raw.side?.toLowerCase();
    const result = raw.result?.toLowerCase();
    if (side !== 'blue' && side !== 'red') { errors.push(`line ${i + 1}: side must be blue|red`); continue; }
    if (result !== 'win' && result !== 'loss') { errors.push(`line ${i + 1}: result must be win|loss`); continue; }
    let firstObjective = null;
    const fo = (raw.first_objective ?? '').trim();
    if (fo && fo.toLowerCase() !== 'none') {
      const [who, what] = fo.includes(':') ? fo.split(':') : ['us', fo];
      const type = what.trim() === 'dragon' ? 'dragon' : what.trim() === 'voidGrubs' ? 'voidGrubs' : null;
      if (type) firstObjective = { who: who.trim() === 'them' ? 'them' : 'us', type };
      else errors.push(`line ${i + 1}: first_objective must be dragon|voidGrubs|none`);
    }
    rows.push({
      date: raw.date || null,
      opponent: raw.opponent || null,
      side,
      won: result === 'win',
      firstObjective,
      firstDrake: num(raw.first_drake),
      firstGrubs: num(raw.first_grubs),
      scuttlerTop: num(raw.scuttler_top),
      scuttlerBot: num(raw.scuttler_bot),
      plates: { top: num(raw.plates_top), mid: num(raw.plates_mid), bot: num(raw.plates_bot) },
      kills14: num(raw.kills14),
      levelUps14: num(raw.level_ups14),
      purchases14: num(raw.purchases14),
      vision14: num(raw.vision14),
    });
  }
  return { rows, errors };
}

/**
 * Merge scrim rows into a copy of a public team aggregate (weighted by games).
 * Only rate/mean fields present in both are blended; sample sizes are tracked
 * separately so the UI can label public vs private evidence.
 */
export function mergeScrimIntoTeam(teamAgg, rows) {
  const n = rows.length;
  if (!n) return { merged: teamAgg, scrimGames: 0 };
  const meanOf = (vals) => {
    const v = vals.filter((x) => x != null);
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
  };
  const scrim = {
    winRate: meanOf(rows.map((r) => (r.won ? 1 : 0))),
    firstDrakeRate: meanOf(rows.map((r) => r.firstDrake)),
    firstGrubRate: meanOf(rows.map((r) => r.firstGrubs)),
    scuttlerTopRate: meanOf(rows.map((r) => r.scuttlerTop)),
    scuttlerBotRate: meanOf(rows.map((r) => r.scuttlerBot)),
    kills14: meanOf(rows.map((r) => r.kills14)),
    levelUps14: meanOf(rows.map((r) => r.levelUps14)),
    purchases14: meanOf(rows.map((r) => r.purchases14)),
    vision14: meanOf(rows.map((r) => r.vision14)),
    platesTop: meanOf(rows.map((r) => r.plates.top)),
    platesMid: meanOf(rows.map((r) => r.plates.mid)),
    platesBot: meanOf(rows.map((r) => r.plates.bot)),
  };
  const pub = teamAgg ?? { games: 0 };
  const blend = (pubVal, scrimVal) => {
    if (scrimVal == null) return pubVal ?? null;
    if (pubVal == null || !pub.games) return scrimVal;
    return (pubVal * pub.games + scrimVal * n) / (pub.games + n);
  };
  const merged = {
    ...pub,
    games: (pub.games ?? 0) + n,
    publicGames: pub.games ?? 0,
    scrimGames: n,
    winRate: blend(pub.winRate, scrim.winRate),
    firstDrakeRate: blend(pub.firstDrakeRate, scrim.firstDrakeRate),
    firstGrubRate: blend(pub.firstGrubRate, scrim.firstGrubRate),
    scuttlerTopRate: blend(pub.scuttlerTopRate, scrim.scuttlerTopRate),
    scuttlerBotRate: blend(pub.scuttlerBotRate, scrim.scuttlerBotRate),
    kills14: blend(pub.kills14?.mean ?? pub.kills14, scrim.kills14),
    levelUps14: blend(pub.levelUps14?.mean ?? pub.levelUps14, scrim.levelUps14),
    purchases14: blend(pub.purchases14?.mean ?? pub.purchases14, scrim.purchases14),
    vision14: blend(pub.vision14?.mean ?? pub.vision14, scrim.vision14),
  };
  return { merged, scrimGames: n, scrim };
}
