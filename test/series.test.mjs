import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceSeries, normalizeSeriesState, parseSeriesState, serializeSeriesState,
} from '../lib/series.mjs';

const state = {
  gameNumber: 2,
  locked: { us: ['Azir'], them: ['Corki'] },
  bans: ['Skarner'],
  picks: {
    us: { top: 'Jayce', jungle: 'Sejuani', mid: null, adc: 'Varus', support: 'Rell' },
    them: { top: 'Rumble', jungle: null, mid: 'Neeko', adc: 'Ashe', support: 'Braum' },
  },
};

test('advanceSeries locks both teams picks, clears bans/picks, advances game', () => {
  const next = advanceSeries(state);
  assert.equal(next.gameNumber, 3);
  assert.deepEqual(next.locked.us, ['Azir', 'Jayce', 'Sejuani', 'Varus', 'Rell']);
  assert.deepEqual(next.locked.them, ['Corki', 'Rumble', 'Neeko', 'Ashe', 'Braum']);
  assert.deepEqual(next.bans, []);
  assert.equal(next.picks.us.top, null);
  assert.equal(next.picks.them.support, null);
});

test('advanceSeries caps at game 5 and dedupes case-insensitively', () => {
  const next = advanceSeries({
    ...state, gameNumber: 5,
    locked: { us: ['azir'], them: [] },
    picks: { us: { mid: 'Azir' }, them: {} },
  });
  assert.equal(next.gameNumber, 5);
  assert.deepEqual(next.locked.us, ['azir']);
});

test('normalizeSeriesState clamps game number and cleans lists', () => {
  const s = normalizeSeriesState({ gameNumber: 99, locked: { us: [' Azir ', '', 'azir'] }, bans: null });
  assert.equal(s.gameNumber, 5);
  assert.deepEqual(s.locked.us, ['Azir']);
  assert.deepEqual(s.bans, []);
});

test('series state survives a serialize/parse round trip; garbage parses to null', () => {
  assert.deepEqual(parseSeriesState(serializeSeriesState(state)), normalizeSeriesState(state));
  assert.equal(parseSeriesState('not json'), null);
  assert.equal(parseSeriesState(''), null);
});
