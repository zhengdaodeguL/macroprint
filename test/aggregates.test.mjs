import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { validateAggregates, unknownChampions } from '../lib/aggregates.mjs';

const minimal = () => ({
  generatedAt: '2026-12-14T03:17:44.512Z',
  coverage: {
    gamesAggregated: 1697,
    seriesProcessed: 728,
    dateRange: { from: '2025-01-15', to: '2026-10-13' },
    gamesFiltered: { sessionInvalid: 44 },
  },
  league: { id: 'league', name: 'League baseline', games: 3394 },
  teams: [{ id: '53165', name: 'Karmine Corp', games: 160 }],
  champions: { Azir: { picks: 10, bans: 5 } },
});

test('validateAggregates accepts the committed aggregates file', () => {
  const data = JSON.parse(fs.readFileSync(new URL('../data/aggregates.json', import.meta.url), 'utf8'));
  assert.deepEqual(validateAggregates(data), { ok: true, errors: [] });
});

test('validateAggregates names each missing piece instead of failing blank', () => {
  assert.equal(validateAggregates(null).ok, false);
  assert.equal(validateAggregates([1, 2]).ok, false);
  const broken = minimal();
  delete broken.coverage;
  broken.teams = [];
  broken.champions = {};
  const { ok, errors } = validateAggregates(broken);
  assert.equal(ok, false);
  assert.ok(errors.some((e) => e.includes('coverage')));
  assert.ok(errors.some((e) => e.includes('teams')));
  assert.ok(errors.some((e) => e.includes('champions')));
  const badTeam = minimal();
  badTeam.teams = [{ id: '1', games: 3 }];
  assert.ok(validateAggregates(badTeam).errors.some((e) => e.includes('teams[0]')));
});

test('unknownChampions is case-insensitive and collapses duplicates', () => {
  const champions = { Azir: {}, "Kai'Sa": {} };
  assert.deepEqual(unknownChampions(['azir', "KAI'SA", 'NotAChamp', 'notachamp', ''], champions), ['NotAChamp']);
  assert.deepEqual(unknownChampions([], champions), []);
  assert.deepEqual(unknownChampions(null, null), []);
});
