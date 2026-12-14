#!/usr/bin/env node
// Macroprint extractor: GRID starter event feeds -> aggregates only.
//
// Reads the official starter data from STL_DATA_DIR (default:
// ../stl-hackathon-2026-grid-starter relative to this project) and writes
// data/aggregates.json containing ONLY team/league/champion aggregates and a
// walk-forward backtest summary. Per-game features exist in memory during the
// run and are never written to disk. Raw starter data is never copied.
//
// Usage: node tools/extract.mjs [--limit N] [--out path]
// Env:   STL_DATA_DIR=/path/to/stl-hackathon-2026-grid-starter

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import { GameFeatureAccumulator, gameClockOf } from '../lib/features.mjs';
import { RunningStat, round, trainLogistic, classificationMetrics, chronologicalSplit } from '../lib/stats.mjs';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = process.env.STL_DATA_DIR
  ? path.resolve(process.env.STL_DATA_DIR)
  : path.resolve(projectRoot, '..', 'stl-hackathon-2026-grid-starter');

const args = process.argv.slice(2);
const limitIdx = args.indexOf('--limit');
const limit = limitIdx >= 0 ? Number(args[limitIdx + 1]) : Infinity;
const outIdx = args.indexOf('--out');
const outPath = outIdx >= 0 ? path.resolve(args[outIdx + 1]) : path.join(projectRoot, 'data', 'aggregates.json');

// Lines without any of these substrings cannot affect features; skipping the
// JSON.parse keeps full-corpus runs fast. Vision snapshots ride along on
// seriesState, hence 'visionScore'.
const LINE_KEYWORDS = ['slay', 'Plate', 'killed-player', 'increaseLevel',
  'purchased-item', 'picked-character', 'banned-character', 'visionScore'];

function parseCsv(text) {
  const lines = text.split(/\r?\n/).filter((l) => l.length);
  const split = (line) => {
    const cells = []; let cur = ''; let q = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (q) {
        if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; }
        else if (c === '"') q = false;
        else cur += c;
      } else if (c === '"') q = true;
      else if (c === ',') { cells.push(cur); cur = ''; }
      else cur += c;
    }
    cells.push(cur);
    return cells;
  };
  const header = split(lines[0]);
  return lines.slice(1).map((line) => {
    const cells = split(line);
    return Object.fromEntries(header.map((h, i) => [h, cells[i] ?? '']));
  });
}

function loadMeta() {
  const games = parseCsv(fs.readFileSync(path.join(dataDir, 'meta', 'games.csv'), 'utf8'))
    .filter((r) => r.title === 'lol');
  const bySeries = new Map();
  const filtered = { sessionInvalid: 0, unfinished: 0 };
  for (const g of games) {
    if (g.session_valid !== 'True') { filtered.sessionInvalid += 1; continue; }
    if (g.finished !== 'True') { filtered.unfinished += 1; continue; }
    if (!bySeries.has(g.series_id)) bySeries.set(g.series_id, []);
    bySeries.get(g.series_id).push(g);
  }
  for (const list of bySeries.values()) list.sort((a, b) => Number(a.game_number) - Number(b.game_number));
  return { games, bySeries, filtered };
}

function loadRosterSlots(validGameKeys) {
  // character_name -> [slot0..slot4] counts. Roster order is NOT a reliable
  // role order (see docs/METHODOLOGY.md); this is recorded as evidence only.
  const slots = new Map();
  const file = path.join(dataDir, 'meta', 'rosters.csv');
  if (!fs.existsSync(file)) return slots;
  const rows = parseCsv(fs.readFileSync(file, 'utf8')).filter((r) => r.title === 'lol');
  const groups = new Map();
  for (const r of rows) {
    const key = `${r.series_id}:${r.game_number}:${r.team_id}`;
    if (!validGameKeys.has(`${r.series_id}:${r.game_number}`)) continue;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(r);
  }
  for (const list of groups.values()) {
    const active = list.filter((r) => r.participation_status === 'active');
    active.forEach((r, i) => {
      if (i > 4) return;
      if (!slots.has(r.character_name)) slots.set(r.character_name, [0, 0, 0, 0, 0]);
      slots.get(r.character_name)[i] += 1;
    });
  }
  return slots;
}

async function extractSeries(file) {
  const perGame = new Map(); // sequenceNumber -> accumulator
  const rl = readline.createInterface({
    input: fs.createReadStream(file).pipe(zlib.createZstdDecompress()),
    crlfDelay: Infinity,
  });
  for await (const line of rl) {
    if (!LINE_KEYWORDS.some((k) => line.includes(k))) continue;
    let envelope;
    try { envelope = JSON.parse(line); } catch { continue; }
    for (const event of envelope.events ?? []) {
      const { sequenceNumber, clockSeconds } = gameClockOf(event);
      if (sequenceNumber == null) continue;
      if (!perGame.has(sequenceNumber)) perGame.set(sequenceNumber, new GameFeatureAccumulator());
      perGame.get(sequenceNumber).addEvent(event, clockSeconds);
    }
  }
  return perGame;
}

class TeamAgg {
  constructor(id, name) {
    this.id = id; this.name = name;
    this.games = 0; this.wins = 0;
    this.blueGames = 0; this.blueWins = 0; this.redGames = 0; this.redWins = 0;
    this.firstObjDragon = 0; this.firstObjGrubs = 0; this.firstObjNone = 0;
    this.firstDrake = 0; this.firstGrub = 0;
    this.firstDrakeAt = new RunningStat(); this.firstGrubAt = new RunningStat();
    this.scuttlerTop = 0; this.scuttlerBot = 0;
    this.plates = { top: 0, mid: 0, bot: 0 };
    this.kills14 = new RunningStat(); this.levelUps14 = new RunningStat();
    this.purchases14 = new RunningStat(); this.vision14 = new RunningStat();
  }
  add({ won, side, f, firstObjective, teamId }) {
    this.games += 1;
    if (won) this.wins += 1;
    if (side === 'blue') { this.blueGames += 1; if (won) this.blueWins += 1; }
    if (side === 'red') { this.redGames += 1; if (won) this.redWins += 1; }
    if (firstObjective?.teamId === teamId) {
      if (firstObjective.type === 'dragon') this.firstObjDragon += 1;
      else this.firstObjGrubs += 1;
    } else if (!firstObjective) this.firstObjNone += 1;
    // firstDrake/firstGrub rates are resolved by caller (needs both teams).
    this.scuttlerTop += f.scuttlerTop > 0 ? 1 : 0;
    this.scuttlerBot += f.scuttlerBot > 0 ? 1 : 0;
    for (const lane of ['top', 'mid', 'bot']) this.plates[lane] += f.plates[lane];
    this.kills14.add(f.kills);
    this.levelUps14.add(f.levelUps);
    this.purchases14.add(f.purchases);
    if (f.visionScore14 != null) this.vision14.add(f.visionScore14);
  }
  summary() {
    const g = this.games || 1;
    const platesTotal = this.plates.top + this.plates.mid + this.plates.bot;
    const firstObjTaken = this.firstObjDragon + this.firstObjGrubs;
    return {
      id: this.id, name: this.name, games: this.games,
      winRate: round(this.wins / g),
      blueGames: this.blueGames, blueWinRate: this.blueGames ? round(this.blueWins / this.blueGames) : null,
      redGames: this.redGames, redWinRate: this.redGames ? round(this.redWins / this.redGames) : null,
      firstObjective: {
        dragon: round(this.firstObjDragon / g),
        voidGrubs: round(this.firstObjGrubs / g),
        none: round(this.firstObjNone / g),
      },
      firstObjectiveChoice: firstObjTaken ? {
        dragon: round(this.firstObjDragon / firstObjTaken),
        voidGrubs: round(this.firstObjGrubs / firstObjTaken),
        n: firstObjTaken,
      } : null,
      firstDrakeRate: round(this.firstDrake / g),
      firstGrubRate: round(this.firstGrub / g),
      avgFirstDrakeAt: this.firstDrakeAt.n ? round(this.firstDrakeAt.mean, 1) : null,
      avgFirstGrubAt: this.firstGrubAt.n ? round(this.firstGrubAt.mean, 1) : null,
      scuttlerTopRate: round(this.scuttlerTop / g),
      scuttlerBotRate: round(this.scuttlerBot / g),
      platesPerGame: {
        top: round(this.plates.top / g), mid: round(this.plates.mid / g),
        bot: round(this.plates.bot / g), total: round(platesTotal / g),
      },
      plateLaneShare: platesTotal ? {
        top: round(this.plates.top / platesTotal),
        mid: round(this.plates.mid / platesTotal),
        bot: round(this.plates.bot / platesTotal),
      } : null,
      kills14: this.kills14.summary(),
      levelUps14: this.levelUps14.summary(),
      purchases14: this.purchases14.summary(),
      vision14: this.vision14.summary(),
    };
  }
}

const BACKTEST_FEATURES = [
  'firstDrakeDiff', 'firstGrubDiff', 'platesDiff', 'killsDiff',
  'levelUpsDiff', 'purchasesDiff', 'visionDiff', 'scuttlerDiff',
];

async function main() {
  if (!fs.existsSync(path.join(dataDir, 'meta', 'games.csv'))) {
    console.error(`Starter data not found at ${dataDir}. Set STL_DATA_DIR.`);
    process.exit(1);
  }
  const { games, bySeries, filtered } = loadMeta();
  const lolDir = path.join(dataDir, 'lol');
  const feedFiles = new Map();
  for (const name of fs.readdirSync(lolDir)) {
    const m = /^events_(\d+)_grid\.jsonl\.zst$/.exec(name);
    if (m) feedFiles.set(m[1], path.join(lolDir, name));
  }

  const validGameKeys = new Set();
  for (const [seriesId, list] of bySeries) {
    for (const g of list) validGameKeys.add(`${seriesId}:${g.game_number}`);
  }
  const rosterSlots = loadRosterSlots(validGameKeys);

  const seriesIds = [...bySeries.keys()].filter((id) => feedFiles.has(id)).sort();
  const toProcess = seriesIds.slice(0, limit);
  const coverage = {
    seriesInMeta: bySeries.size,
    seriesWithFeed: seriesIds.length,
    seriesProcessed: 0,
    gamesInMeta: games.length,
    gamesFiltered: { ...filtered, seriesWithoutFeed: 0, feedGameMissing: 0, incompleteFeedGame: 0 },
    gamesAggregated: 0,
    draftPickEvents: 0,
    draftBanEvents: 0,
    limitApplied: Number.isFinite(limit) ? limit : null,
  };
  for (const id of bySeries.keys()) {
    if (!feedFiles.has(id)) coverage.gamesFiltered.seriesWithoutFeed += bySeries.get(id).length;
  }

  const league = new TeamAgg('league', 'League baseline');
  const teams = new Map();
  const champions = new Map();
  const champ = (name) => {
    if (!champions.has(name)) {
      champions.set(name, { picks: 0, bans: 0, wins: 0, firstDrakeGames: 0, firstGrubGames: 0 });
    }
    return champions.get(name);
  };
  const backtestRows = []; // in-memory only: {date, y, x[]}
  const patches = new Map();
  let dateMin = null; let dateMax = null;

  const teamAgg = (id, name) => {
    if (!teams.has(id)) teams.set(id, new TeamAgg(id, name));
    const t = teams.get(id);
    if (name && t.name !== name) t.name = name;
    return t;
  };

  let done = 0;
  for (const seriesId of toProcess) {
    const perGame = await extractSeries(feedFiles.get(seriesId));
    coverage.seriesProcessed += 1;
    for (const meta of bySeries.get(seriesId)) {
      const acc = perGame.get(Number(meta.game_number));
      if (!acc) { coverage.gamesFiltered.feedGameMissing += 1; continue; }
      const res = acc.result();
      const sides = [
        { id: String(meta.team1_id), name: meta.team1_name, side: meta.team1_side },
        { id: String(meta.team2_id), name: meta.team2_name, side: meta.team2_side },
      ];
      if (!sides.every((s) => res.teams[s.id])) {
        coverage.gamesFiltered.incompleteFeedGame += 1;
        continue;
      }
      coverage.gamesAggregated += 1;
      if (meta.patch) patches.set(meta.patch, (patches.get(meta.patch) ?? 0) + 1);
      if (meta.started_at) {
        if (!dateMin || meta.started_at < dateMin) dateMin = meta.started_at;
        if (!dateMax || meta.started_at > dateMax) dateMax = meta.started_at;
      }

      // Who secured first dragon / first void grubs (earliest event wins).
      const firstOf = (key) => {
        let best = null;
        for (const s of sides) {
          const at = res.teams[s.id][key];
          if (at != null && (!best || at < best.at)) best = { teamId: s.id, at };
        }
        return best;
      };
      const firstDrake = firstOf('firstDrakeAt');
      const firstGrub = firstOf('firstVoidGrubAt');

      for (const s of sides) {
        const f = res.teams[s.id];
        const won = String(meta.winner_team_id) === s.id;
        for (const agg of [teamAgg(s.id, s.name), league]) {
          agg.add({ won, side: s.side, f, firstObjective: res.firstObjective, teamId: s.id });
          if (firstDrake?.teamId === s.id) { agg.firstDrake += 1; agg.firstDrakeAt.add(firstDrake.at); }
          if (firstGrub?.teamId === s.id) { agg.firstGrub += 1; agg.firstGrubAt.add(firstGrub.at); }
        }
      }

      // Some feeds repeat a draft action (restarted draft); count each
      // team+champion once per game.
      const picks = [...new Map(res.picks.map((p) => [`${p.teamId}:${p.champion}`, p])).values()];
      const bans = [...new Map(res.bans.map((b) => [`${b.teamId}:${b.champion}`, b])).values()];
      coverage.draftPickEvents += picks.length;
      coverage.draftBanEvents += bans.length;
      for (const p of picks) {
        const c = champ(p.champion);
        c.picks += 1;
        if (String(meta.winner_team_id) === p.teamId) c.wins += 1;
        if (firstDrake?.teamId === p.teamId) c.firstDrakeGames += 1;
        if (firstGrub?.teamId === p.teamId) c.firstGrubGames += 1;
      }
      for (const b of bans) champ(b.champion).bans += 1;

      const blue = sides.find((s) => s.side === 'blue');
      const red = sides.find((s) => s.side === 'red');
      if (blue && red && meta.started_at) {
        const bf = res.teams[blue.id]; const rf = res.teams[red.id];
        const plates = (f) => f.plates.top + f.plates.mid + f.plates.bot;
        backtestRows.push({
          date: meta.started_at,
          y: String(meta.winner_team_id) === blue.id ? 1 : 0,
          x: [
            (firstDrake?.teamId === blue.id ? 1 : 0) - (firstDrake?.teamId === red.id ? 1 : 0),
            (firstGrub?.teamId === blue.id ? 1 : 0) - (firstGrub?.teamId === red.id ? 1 : 0),
            plates(bf) - plates(rf),
            bf.kills - rf.kills,
            bf.levelUps - rf.levelUps,
            bf.purchases - rf.purchases,
            (bf.visionScore14 ?? 0) - (rf.visionScore14 ?? 0),
            (bf.scuttlerTop + bf.scuttlerBot) - (rf.scuttlerTop + rf.scuttlerBot),
          ],
        });
      }
    }
    done += 1;
    if (done % 50 === 0 || done === toProcess.length) {
      console.log(`series ${done}/${toProcess.length} gamesAggregated=${coverage.gamesAggregated}`);
    }
  }

  // Walk-forward backtest: chronological 70/30 split, <=14:00 features only.
  let backtest = null;
  if (backtestRows.length >= 50) {
    const split = chronologicalSplit(backtestRows.map((r) => r.date), 0.7);
    const train = split.trainIdx.map((i) => backtestRows[i]);
    const test = split.testIdx.map((i) => backtestRows[i]);
    const model = trainLogistic(train.map((r) => r.x), train.map((r) => r.y));
    const blueWinRateTrain = train.reduce((a, r) => a + r.y, 0) / train.length;
    backtest = {
      method: 'L2 logistic regression on blue-minus-red differentials of <=14:00 features; chronological 70/30 split, no shuffling, no post-14:00 or final-state fields',
      features: BACKTEST_FEATURES,
      trainGames: train.length,
      testGames: test.length,
      trainEndDate: split.trainEndDate,
      testStartDate: split.testStartDate,
      test: classificationMetrics(test.map((r) => model.predict(r.x)), test.map((r) => r.y)),
      baselineBlueWinRate: {
        trainBlueWinRate: round(blueWinRateTrain),
        test: classificationMetrics(test.map(() => blueWinRateTrain), test.map((r) => r.y)),
      },
      coefficients: Object.fromEntries(BACKTEST_FEATURES.map((f, i) => [f, round(model.weights[i])])),
    };
  }

  const totalGames = coverage.gamesAggregated;
  const championSummary = {};
  for (const [name, c] of [...champions.entries()].sort((a, b) => b[1].picks - a[1].picks)) {
    championSummary[name] = {
      picks: c.picks,
      bans: c.bans,
      wins: c.wins,
      winRate: c.picks ? round(c.wins / c.picks) : null,
      pickRate: totalGames ? round(c.picks / totalGames) : null,
      banRate: totalGames ? round(c.bans / totalGames) : null,
      presenceRate: totalGames ? round((c.picks + c.bans) / totalGames) : null,
      firstDrakeRate: c.picks ? round(c.firstDrakeGames / c.picks) : null,
      firstGrubRate: c.picks ? round(c.firstGrubGames / c.picks) : null,
      rosterSlotDistribution: rosterSlots.get(name) ?? null,
    };
  }

  const aggregates = {
    generatedAt: new Date().toISOString(),
    source: 'GRID starter data (Sky\'s The Limit 2026) via tools/extract.mjs; aggregates only, no per-game records',
    cutoffSeconds: 840,
    coverage: { ...coverage, dateRange: { from: dateMin, to: dateMax }, patches: Object.fromEntries([...patches.entries()].sort()) },
    league: league.summary(),
    teams: [...teams.values()].map((t) => t.summary()).sort((a, b) => b.games - a.games),
    champions: championSummary,
    backtest,
  };

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(aggregates, null, 1));
  console.log(`\nWrote ${outPath}`);
  console.log(`series processed ${coverage.seriesProcessed}, games aggregated ${totalGames}, filtered ${JSON.stringify(coverage.gamesFiltered)}`);
  console.log(`league firstObjective ${JSON.stringify(aggregates.league.firstObjective)} firstDrakeRate=${aggregates.league.firstDrakeRate} firstGrubRate=${aggregates.league.firstGrubRate}`);
  if (backtest) console.log(`backtest test ${JSON.stringify(backtest.test)} baseline ${JSON.stringify(backtest.baselineBlueWinRate.test)}`);
}

main().catch((err) => { console.error(err); process.exit(1); });
