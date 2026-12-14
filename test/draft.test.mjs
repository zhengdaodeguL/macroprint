import { test } from 'node:test';
import assert from 'node:assert/strict';
import { recommend, unavailableChampions, macroFit, shrunkWinRate, fearlessPressure } from '../lib/draft.mjs';
import { rolesFor, fitsRole } from '../lib/roles.mjs';

const champions = {
  Azir: { picks: 100, bans: 40, wins: 55, firstDrakeRate: 0.6, firstGrubRate: 0.4 },
  Ahri: { picks: 80, bans: 20, wins: 36, firstDrakeRate: 0.45, firstGrubRate: 0.55 },
  Corki: { picks: 90, bans: 60, wins: 50, firstDrakeRate: 0.5, firstGrubRate: 0.5 },
  Varus: { picks: 70, bans: 30, wins: 40, firstDrakeRate: 0.65, firstGrubRate: 0.35 },
  Ashe: { picks: 60, bans: 10, wins: 28, firstDrakeRate: 0.4, firstGrubRate: 0.6 },
  Rell: { picks: 50, bans: 25, wins: 30, firstDrakeRate: 0.55, firstGrubRate: 0.45 },
  TinySample: { picks: 2, bans: 0, wins: 2, firstDrakeRate: 1, firstGrubRate: 0 },
};
const ctx = { totalGames: 500, opponentFirstObjective: { dragon: 0.3, voidGrubs: 0.1 } };
const baseState = {
  gameNumber: 2,
  locked: { us: ['Azir'], them: ['Corki'] },
  bans: ['Rell'],
  picks: { us: { adc: 'Varus' }, them: {} },
};

test('Fearless lockout: locked, banned and picked champions are unavailable', () => {
  const u = unavailableChampions(baseState, 'us');
  assert.ok(u.all.has('Azir')); // locked for us
  assert.ok(u.all.has('Rell')); // banned
  assert.ok(u.all.has('Varus')); // already picked
  assert.ok(!u.all.has('Corki')); // locked only for them — we may still pick it
  const t = unavailableChampions(baseState, 'them');
  assert.ok(t.all.has('Corki'));
});

test('recommendations respect lockout, role pools and evidence floor', () => {
  const rec = recommend(baseState, champions, ctx);
  const midNames = rec.picksByRole.mid.map((r) => r.champion);
  assert.ok(!midNames.includes('Azir')); // Fearless-locked for us
  assert.ok(midNames.includes('Ahri'));
  assert.ok(!('adc' in rec.picksByRole)); // adc already filled
  const allRecs = Object.values(rec.picksByRole).flat().map((r) => r.champion);
  assert.ok(!allRecs.includes('TinySample')); // picks < 3 evidence floor
  assert.ok(!allRecs.includes('Rell')); // banned
  const banNames = rec.bans.map((r) => r.champion);
  assert.ok(!banNames.includes('Corki')); // already locked for opponent
  assert.ok(!banNames.includes('Rell')); // already banned
  assert.ok(banNames.length > 0);
  for (const r of rec.bans) assert.ok(r.parts.strength !== undefined && r.parts.presence !== undefined);
});

test('macro fit favours dragon-associated champions vs dragon-first opponent', () => {
  const dragonChamp = { firstDrakeRate: 0.7, firstGrubRate: 0.3 };
  const grubChamp = { firstDrakeRate: 0.3, firstGrubRate: 0.7 };
  const vsDragon = { dragon: 0.35, voidGrubs: 0.05 };
  assert.ok(macroFit(dragonChamp, vsDragon) > macroFit(grubChamp, vsDragon));
  const vsGrubs = { dragon: 0.05, voidGrubs: 0.35 };
  assert.ok(macroFit(grubChamp, vsGrubs) > macroFit(dragonChamp, vsGrubs));
});

test('shrunk win rate pulls small samples toward 0.5', () => {
  assert.ok(shrunkWinRate({ picks: 2, wins: 2 }) < 0.6);
  assert.ok(shrunkWinRate({ picks: 200, wins: 140 }) > 0.65);
});

test('role map handles GRID name spellings', () => {
  assert.deepEqual(rolesFor("Kai'Sa"), ['adc']);
  assert.deepEqual(rolesFor('Lee Sin'), ['jungle']);
  assert.deepEqual(rolesFor("K'Sante"), ['top']);
  assert.ok(fitsRole('UnknownChampion', 'mid')); // flex fallback
});

test('fearless pressure projects locked counts to game 5', () => {
  const p = fearlessPressure({ gameNumber: 2, locked: { us: Array(5), them: Array(5) } });
  assert.equal(p.projectedLockedByGame5.us, 20);
});
