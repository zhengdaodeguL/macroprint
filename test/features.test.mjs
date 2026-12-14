import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GameFeatureAccumulator, classifyEvent, gameClockOf, CUTOFF_SECONDS } from '../lib/features.mjs';

const playerEvent = (type, teamId, side = 'blue') => ({
  type,
  actor: { type: 'player', id: 'p1', state: { teamId, side } },
});
const teamEvent = (type, teamId, side = 'blue', champion = null) => ({
  type,
  actor: { type: 'team', id: teamId, state: { side } },
  ...(champion ? { target: { type: 'character', state: { name: champion } } } : {}),
});

test('classifyEvent maps objective, tempo, draft and reversal types', () => {
  assert.deepEqual(classifyEvent('player-completed-slayChemtechDrake'), { kind: 'drake' });
  assert.deepEqual(classifyEvent('player-completed-slayVoidGrub'), { kind: 'voidGrub' });
  assert.deepEqual(classifyEvent('player-completed-slayRiftScuttlerTop'), { kind: 'scuttlerTop' });
  assert.deepEqual(classifyEvent('team-completed-destroyTurretPlateMid'), { kind: 'plate', lane: 'mid' });
  assert.deepEqual(classifyEvent('player-!purchased-item'), { kind: 'purchase', reversal: true });
  assert.equal(classifyEvent('player-used-ability'), null);
  // Player plate events are not double-counted with team plate events.
  assert.equal(classifyEvent('player-completed-destroyTurretPlateTop'), null);
});

test('accumulator extracts first objective, plates, tempo before 14:00 only', () => {
  const acc = new GameFeatureAccumulator();
  acc.addEvent(playerEvent('player-completed-slayVoidGrub', '1'), 375);
  acc.addEvent(playerEvent('player-completed-slayOceanDrake', '2', 'red'), 520);
  acc.addEvent(teamEvent('team-completed-destroyTurretPlateBot', '1'), 600);
  acc.addEvent(teamEvent('team-completed-destroyTurretPlateBot', '1'), 640);
  acc.addEvent(playerEvent('player-killed-player', '1'), 300);
  acc.addEvent(playerEvent('player-completed-increaseLevel', '1'), 200);
  acc.addEvent(playerEvent('player-purchased-item', '1'), 100);
  acc.addEvent(playerEvent('player-!purchased-item', '1'), 110);
  // After cutoff: must be ignored (no leakage).
  acc.addEvent(playerEvent('player-killed-player', '1'), CUTOFF_SECONDS + 1);
  acc.addEvent(playerEvent('player-completed-slayMountainDrake', '1'), 900);

  const r = acc.result();
  assert.deepEqual(r.firstObjective, { type: 'voidGrubs', teamId: '1', atSeconds: 375 });
  assert.equal(r.teams['1'].plates.bot, 2);
  assert.equal(r.teams['1'].kills, 1);
  assert.equal(r.teams['1'].levelUps, 1);
  assert.equal(r.teams['1'].purchases, 0);
  assert.equal(r.teams['1'].drakes, 0);
  assert.equal(r.teams['2'].firstDrakeAt, 520);
  assert.equal(r.sides['2'], 'red');
});

test('draft picks and bans are recorded with champion names', () => {
  const acc = new GameFeatureAccumulator();
  acc.addEvent(teamEvent('team-picked-character', '1', 'blue', 'Varus'), 0);
  acc.addEvent(teamEvent('team-banned-character', '2', 'red', 'Maokai'), 0);
  const r = acc.result();
  assert.deepEqual(r.picks, [{ teamId: '1', champion: 'Varus' }]);
  assert.deepEqual(r.bans, [{ teamId: '2', champion: 'Maokai' }]);
});

test('vision snapshot keeps the latest team visionScore inside the window', () => {
  const acc = new GameFeatureAccumulator();
  const snap = (clock, vision) => ({
    type: 'player-killed-player',
    actor: { type: 'player', id: 'p', state: { teamId: '1', side: 'blue' } },
    seriesState: { games: [{ sequenceNumber: 1, clock: { currentSeconds: clock }, teams: [{ id: '1', side: 'blue', visionScore: vision }] }] },
  });
  acc.addEvent(snap(700, 50), 700); // before window: ignored
  acc.addEvent(snap(780, 66), 780);
  acc.addEvent(snap(839, 71), 839);
  acc.addEvent(snap(900, 99), 900); // after cutoff: ignored
  assert.equal(acc.result().teams['1'].visionScore14, 71);
});

test('gameClockOf reads sequenceNumber and clock from seriesState', () => {
  const ev = { seriesState: { games: [{ sequenceNumber: 2, clock: { currentSeconds: 123 } }] } };
  assert.deepEqual(gameClockOf(ev), { sequenceNumber: 2, clockSeconds: 123 });
  assert.deepEqual(gameClockOf({}), { sequenceNumber: null, clockSeconds: null });
});
