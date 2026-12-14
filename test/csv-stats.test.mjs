import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseScrimCsv, mergeScrimIntoTeam } from '../lib/csv.mjs';
import { chronologicalSplit, trainLogistic, classificationMetrics } from '../lib/stats.mjs';
import { warningCard, deviations } from '../lib/fingerprint.mjs';

test('scrim CSV parses rows, blanks stay null, bad rows are reported', () => {
  const text = [
    'date,opponent,side,result,first_objective,first_drake,first_grubs,kills14,vision14',
    '2026-01-10,Team X,blue,win,us:dragon,1,0,5,74',
    '2026-01-11,Team Y,red,loss,them:voidGrubs,0,1,,',
    '2026-01-12,Team Z,green,win,us:dragon,1,0,3,60',
  ].join('\n');
  const { rows, errors } = parseScrimCsv(text);
  assert.equal(rows.length, 2);
  assert.equal(errors.length, 1);
  assert.deepEqual(rows[0].firstObjective, { who: 'us', type: 'dragon' });
  assert.equal(rows[1].kills14, null);
  assert.equal(rows[1].won, false);
});

test('scrim merge blends by games and tracks evidence split', () => {
  const team = { games: 10, winRate: 0.5, firstDrakeRate: 0.4, kills14: { mean: 4 } };
  const rows = [
    { won: true, firstDrake: 1, firstGrubs: 0, scuttlerTop: 1, scuttlerBot: 0, plates: { top: 1, mid: 0, bot: 2 }, kills14: 6, levelUps14: null, purchases14: null, vision14: 80 },
    { won: true, firstDrake: 1, firstGrubs: 0, scuttlerTop: 0, scuttlerBot: 1, plates: { top: 0, mid: 1, bot: 1 }, kills14: 8, levelUps14: null, purchases14: null, vision14: 90 },
  ];
  const { merged, scrimGames } = mergeScrimIntoTeam(team, rows);
  assert.equal(scrimGames, 2);
  assert.equal(merged.games, 12);
  assert.equal(merged.publicGames, 10);
  assert.ok(Math.abs(merged.winRate - (5 + 2) / 12) < 1e-9);
  assert.ok(Math.abs(merged.kills14 - (40 + 14) / 12) < 1e-9);
});

test('chronological split keeps test strictly after train (no leakage)', () => {
  const dates = ['2025-03-01', '2025-01-01', '2025-02-01', '2025-04-01', '2025-05-01',
    '2025-06-01', '2025-07-01', '2025-08-01', '2025-09-01', '2025-10-01'];
  const { trainIdx, testIdx, trainEndDate, testStartDate } = chronologicalSplit(dates, 0.7);
  assert.equal(trainIdx.length, 7);
  assert.equal(testIdx.length, 3);
  assert.ok(trainEndDate < testStartDate);
  for (const i of testIdx) assert.ok(dates[i] > trainEndDate);
});

test('logistic regression learns a separable signal and metrics are sane', () => {
  const X = []; const y = [];
  for (let i = 0; i < 200; i++) {
    const a = (i % 20) - 10;
    X.push([a, (i % 7) - 3]);
    y.push(a > 0 ? 1 : 0);
  }
  const model = trainLogistic(X, y);
  const m = classificationMetrics(X.map((r) => model.predict(r)), y);
  assert.ok(m.accuracy > 0.95);
  assert.ok(m.logLoss < 0.3);
  assert.ok(model.weights[0] > 0);
});

test('warning card surfaces large deviations, stays quiet near baseline', () => {
  const league = {
    name: 'League', games: 3000,
    firstObjective: { dragon: 0.25, voidGrubs: 0.25 },
    firstDrakeRate: 0.5, firstGrubRate: 0.5,
    scuttlerTopRate: 0.6, scuttlerBotRate: 0.6,
    platesPerGame: { top: 0.6, mid: 0.5, bot: 0.6, total: 1.7 },
    plateLaneShare: { top: 0.35, mid: 0.3, bot: 0.35 },
    kills14: { mean: 3.5, sd: 2.2 }, levelUps14: { mean: 38, sd: 3 },
    purchases14: { mean: 40, sd: 5 }, vision14: { mean: 70, sd: 8 },
  };
  const dragonTeam = {
    ...league, name: 'Dragon Team', games: 60,
    firstObjective: { dragon: 0.45, voidGrubs: 0.1 }, firstDrakeRate: 0.72,
  };
  const warnings = warningCard(dragonTeam, league);
  assert.ok(warnings.length >= 2);
  assert.match(warnings[0].text, /Dragon Team/);
  const quiet = warningCard({ ...league, name: 'Average', games: 60 }, league);
  assert.equal(quiet.length, 0);
  assert.ok(deviations(dragonTeam, league).every((d) => d.label && d.fmt));
});
