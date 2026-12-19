import { METRICS, deviations, warningCard } from './lib/fingerprint.mjs';
import { recommend, fearlessPressure } from './lib/draft.mjs';
import { ROLES } from './lib/roles.mjs';
import { parseScrimCsv, mergeScrimIntoTeam } from './lib/csv.mjs';
import { advanceSeries, parseSeriesState, serializeSeriesState } from './lib/series.mjs';
import { validateAggregates, unknownChampions } from './lib/aggregates.mjs';

const SERIES_KEY = 'macroprint-series-v1';

const $ = (id) => document.getElementById(id);
let agg = null;
let scrimRows = [];

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pct = (v) => (v == null ? '—' : `${(v * 100).toFixed(1)}%`);
const list = (id) => $(id).value.split(',').map((s) => s.trim()).filter(Boolean);

function selectedTeam() {
  return agg.teams.find((t) => t.id === $('team-select').value) ?? agg.teams[0];
}
function selectedOpponent() {
  return agg.teams.find((t) => t.id === $('opp-select').value) ?? agg.teams[1] ?? agg.teams[0];
}

function renderCoverage() {
  const c = agg.coverage;
  $('coverage').textContent =
    `Aggregates from ${c.gamesAggregated.toLocaleString()} games / ${c.seriesProcessed.toLocaleString()} series ` +
    `(${c.dateRange.from?.slice(0, 10)} → ${c.dateRange.to?.slice(0, 10)}), ` +
    `${c.gamesFiltered.sessionInvalid} invalid-session games filtered. Generated ${agg.generatedAt.slice(0, 10)}.`;
}

function renderFingerprint() {
  const team = selectedTeam();
  const league = agg.league;
  const merged = scrimRows.length ? mergeScrimIntoTeam(team, scrimRows).merged : team;
  $('team-summary').innerHTML =
    `<strong>${esc(team.name)}</strong> — ${team.games} public games` +
    (scrimRows.length ? ` + ${scrimRows.length} private scrims (merged locally)` : '') +
    ` · win rate ${pct(merged.winRate)} · blue ${pct(team.blueWinRate)} (n=${team.blueGames})` +
    ` · red ${pct(team.redWinRate)} (n=${team.redGames})` +
    (team.firstObjectiveChoice
      ? ` · when taking the first objective: dragon ${pct(team.firstObjectiveChoice.dragon)} / void grubs ${pct(team.firstObjectiveChoice.voidGrubs)} (n=${team.firstObjectiveChoice.n})`
      : '');

  const devs = deviations(merged, league);
  $('fingerprint-bars').innerHTML = devs.map((d) => {
    const max = Math.max(d.teamValue, d.leagueValue) * 1.25 || 1;
    const tw = Math.min(100, (d.teamValue / max) * 100);
    const lw = Math.min(100, (d.leagueValue / max) * 100);
    return `<div class="bar-row"><span>${esc(d.label)}</span>` +
      `<span class="bar-track"><span class="bar-team" style="width:${tw}%"></span>` +
      `<span class="bar-league" style="left:${lw}%"></span></span>` +
      `<span class="bar-vals">${d.fmt(d.teamValue)} vs league ${d.fmt(d.leagueValue)}</span></div>`;
  }).join('') + '<p class="note">Blue bar = team · orange tick = league baseline.</p>';

  if (selectedOpponent().id === team.id) {
    $('team-summary').innerHTML += ' · <strong>same team selected as opponent</strong> — pick a different opponent for draft macro fit.';
  }
  const warnings = warningCard(merged, league);
  $('warning-card').innerHTML = warnings.length
    ? warnings.map((w) => `<li>${esc(w.text)}</li>`).join('')
    : '<li>No deviation beyond 1.5σ at this sample size — fingerprint is close to league baseline.</li>';
}

function renderBo5() {
  const team = selectedTeam();
  const opp = selectedOpponent();
  const firstSide = $('bo5-side').value;
  const other = firstSide === 'blue' ? 'red' : 'blue';
  const sideWin = (t, side) => (side === 'blue' ? t.blueWinRate : t.redWinRate);
  const rows = [];
  for (let game = 1; game <= 5; game++) {
    // Loser of previous game typically chooses side; plan assumes alternating
    // choice as a neutral default and says so.
    const side = game % 2 === 1 ? firstSide : other;
    const lockedBefore = (game - 1) * 5;
    const note = game === 1
      ? 'Spend bans on opponent comfort picks; your full pool is available.'
      : game <= 3
        ? 'Fearless pool starts to bind: protect one comfort pick per role for later games.'
        : 'Deep-pool game: 15–20 champions locked per team; draft for early-objective plan, not comfort.';
    rows.push(`<tr><td>Game ${game}</td><td>${side} (assumed)</td>` +
      `<td>${pct(sideWin(team, side))}</td><td>${lockedBefore} champions locked per team</td><td>${note}</td></tr>`);
  }
  $('bo5-plan').innerHTML =
    `<p class="note">${esc(team.name)} vs ${esc(opp.name)}. Side column assumes side choice alternates ` +
    `(in most formats the loser of the previous game chooses). Win-rate column is ${esc(team.name)}'s ` +
    `historical win rate on that side — context, not a prediction. Ban economy: 5 bans per team per game; ` +
    `under Fearless, a ban also denies a champion the opponent cannot replay later, so early bans on ` +
    `one-trick comfort picks compound across the series.</p>` +
    `<table><thead><tr><th>Game</th><th>Our side</th><th>Our side win rate</th><th>Fearless state</th><th>Resource note</th></tr></thead>` +
    `<tbody>${rows.join('')}</tbody></table>`;
}

function draftState() {
  const picks = { us: {}, them: {} };
  for (const role of ROLES) {
    picks.us[role] = $(`pick-us-${role}`).value.trim() || null;
    picks.them[role] = $(`pick-them-${role}`).value.trim() || null;
  }
  return {
    gameNumber: Number($('game-number').value) || 1,
    locked: { us: list('locked-us'), them: list('locked-them') },
    bans: list('bans'),
    picks,
  };
}

function applyDraftState(state) {
  $('game-number').value = state.gameNumber;
  $('locked-us').value = state.locked.us.join(', ');
  $('locked-them').value = state.locked.them.join(', ');
  $('bans').value = state.bans.join(', ');
  for (const side of ['us', 'them']) {
    for (const role of ROLES) $(`pick-${side}-${role}`).value = state.picks[side][role] ?? '';
  }
}

function saveDraftState() {
  try { localStorage.setItem(SERIES_KEY, serializeSeriesState(draftState())); } catch { /* storage unavailable */ }
}

function restoreDraftState() {
  try {
    const saved = parseSeriesState(localStorage.getItem(SERIES_KEY));
    if (saved) applyDraftState(saved);
  } catch { /* storage unavailable */ }
}

function partsText(parts) {
  return Object.entries(parts)
    .map(([k, v]) => `${k} ${v >= 0 ? '+' : ''}${v.toFixed(2)}`).join(' · ');
}

function renderDraft() {
  saveDraftState();
  const opp = selectedOpponent();
  const state = draftState();
  const ctx = {
    totalGames: agg.coverage.gamesAggregated,
    opponentFirstObjective: opp.firstObjective,
  };
  const entered = [
    ...state.locked.us, ...state.locked.them, ...state.bans,
    ...Object.values(state.picks.us), ...Object.values(state.picks.them),
  ];
  const unknown = unknownChampions(entered, agg.champions);
  $('unknown-champions').textContent = unknown.length
    ? `Not in the aggregates, so not scored or locked: ${unknown.join(', ')}. Check spelling (autocomplete lists every known champion).`
    : '';
  const rec = recommend(state, agg.champions, ctx);
  const pressure = fearlessPressure(state);
  $('fearless-pressure').textContent =
    `Fearless pressure: game ${pressure.gameNumber}, we have ${pressure.usLocked} champions locked, ` +
    `opponent ${pressure.themLocked}; by a game 5 that becomes ~${pressure.projectedLockedByGame5.us} each. ` +
    `Opponent first-objective tendency used for macro fit: dragon ${pct(opp.firstObjective.dragon)}, ` +
    `void grubs ${pct(opp.firstObjective.voidGrubs)} (share of their games).`;

  let html = '<h3>Recommended next picks (per open role)</h3>';
  const openRoles = Object.keys(rec.picksByRole);
  if (!openRoles.length) html += '<p class="note">All our roles are filled.</p>';
  for (const role of openRoles) {
    html += `<h4>${esc(role)}</h4><table><thead><tr><th>Champion</th><th>Score</th><th>Breakdown</th><th>Evidence</th></tr></thead><tbody>`;
    for (const r of rec.picksByRole[role]) {
      const c = agg.champions[r.champion];
      html += `<tr><td>${esc(r.champion)} <button type="button" class="assign" data-assign-role="${esc(role)}" ` +
        `data-assign-champion="${esc(r.champion)}">pick</button></td><td>${r.total.toFixed(3)}</td>` +
        `<td class="score-parts">${partsText(r.parts)}</td>` +
        `<td class="score-parts">${c.picks} picks · ${pct(c.winRate)} WR · presence ${pct(c.presenceRate)}</td></tr>`;
    }
    html += '</tbody></table>';
  }
  html += '<h3>Recommended bans (deny opponent plan)</h3>' +
    '<table><thead><tr><th>Champion</th><th>Score</th><th>Breakdown</th><th>Evidence</th></tr></thead><tbody>';
  for (const r of rec.bans) {
    const c = agg.champions[r.champion];
    html += `<tr><td>${esc(r.champion)} <button type="button" class="assign" ` +
      `data-ban-champion="${esc(r.champion)}">ban</button></td><td>${r.total.toFixed(3)}</td>` +
      `<td class="score-parts">${partsText(r.parts)}</td>` +
      `<td class="score-parts">${c.picks} picks · ${c.bans} bans · ${pct(c.winRate)} WR</td></tr>`;
  }
  html += '</tbody></table>';
  $('recommendations').innerHTML = html;
}

function renderBacktest() {
  const b = agg.backtest;
  if (!b) { $('backtest').innerHTML = '<p class="note">Not enough games for a backtest in this aggregates file.</p>'; return; }
  $('backtest').innerHTML =
    `<p>${esc(b.method)}. Features: ${b.features.map(esc).join(', ')}.</p>` +
    `<table><thead><tr><th></th><th>Games</th><th>Accuracy</th><th>Log-loss</th><th>Brier</th></tr></thead><tbody>` +
    `<tr><td>Train (→ ${esc(b.trainEndDate?.slice(0, 10))})</td><td>${b.trainGames}</td><td colspan="3">fit only</td></tr>` +
    `<tr><td>Test (${esc(b.testStartDate?.slice(0, 10))} →)</td><td>${b.test.n}</td><td>${pct(b.test.accuracy)}</td><td>${b.test.logLoss}</td><td>${b.test.brier}</td></tr>` +
    `<tr><td>Baseline: always blue win rate (${pct(b.baselineBlueWinRate.trainBlueWinRate)})</td><td>${b.baselineBlueWinRate.test.n}</td>` +
    `<td>${pct(b.baselineBlueWinRate.test.accuracy)}</td><td>${b.baselineBlueWinRate.test.logLoss}</td><td>${b.baselineBlueWinRate.test.brier}</td></tr>` +
    `</tbody></table>` +
    `<p class="note">Coefficients (standardized): ${Object.entries(b.coefficients).map(([k, v]) => `${esc(k)} ${v}`).join(' · ')}. ` +
    `This validates that ≤14:00 event differentials carry outcome signal; it is not a betting model and ` +
    `says nothing about post-14:00 play.</p>`;
}

function renderAll() {
  renderCoverage();
  renderFingerprint();
  renderBo5();
  renderDraft();
  renderBacktest();
}

function initPickInputs() {
  $('pick-inputs').innerHTML = ['us', 'them'].map((side) =>
    ROLES.map((role) =>
      `<label>${side === 'us' ? 'Our' : 'Opponent'} ${role} pick` +
      `<input type="text" id="pick-${side}-${role}" list="champion-names" placeholder="champion name"></label>`).join(''),
  ).join('');
}

function showLoadError(message) {
  $('coverage').textContent = '';
  $('app').hidden = true;
  $('load-error').hidden = false;
  $('load-error-message').textContent = message;
}

function start(data) {
  const { ok, errors } = validateAggregates(data);
  if (!ok) {
    showLoadError(`That aggregates file cannot be used: ${errors.join('; ')}. ` +
      'Re-run the extractor or pick a valid aggregates.json:');
    return;
  }
  agg = data;
  $('load-error').hidden = true;
  $('app').hidden = false;
  const options = agg.teams
    .map((t) => `<option value="${esc(t.id)}">${esc(t.name)} (${t.games} games)</option>`).join('');
  $('team-select').innerHTML = options;
  $('opp-select').innerHTML = options;
  if (agg.teams.length > 1) $('opp-select').selectedIndex = 1;
  $('champion-names').innerHTML = Object.keys(agg.champions).sort()
    .map((name) => `<option value="${esc(name)}">`).join('');
  initPickInputs();
  restoreDraftState();
  renderAll();
  $('recommendations').addEventListener('click', (e) => {
    const btn = e.target.closest('button.assign');
    if (!btn) return;
    if (btn.dataset.assignChampion) {
      $(`pick-us-${btn.dataset.assignRole}`).value = btn.dataset.assignChampion;
    } else if (btn.dataset.banChampion) {
      const bans = list('bans');
      if (!bans.some((b) => b.toLowerCase() === btn.dataset.banChampion.toLowerCase())) {
        bans.push(btn.dataset.banChampion);
        $('bans').value = bans.join(', ');
      }
    }
    renderDraft();
  });
  $('finish-game').addEventListener('click', () => {
    applyDraftState(advanceSeries(draftState()));
    renderDraft();
  });
  $('reset-series').addEventListener('click', () => {
    applyDraftState({
      gameNumber: 1, locked: { us: [], them: [] }, bans: [],
      picks: { us: {}, them: {} },
    });
    renderDraft();
  });
  for (const id of ['team-select', 'opp-select']) {
    $(id).addEventListener('change', () => { renderFingerprint(); renderBo5(); renderDraft(); });
  }
  $('bo5-side').addEventListener('change', renderBo5);
  for (const id of ['game-number', 'locked-us', 'locked-them', 'bans']) {
    $(id).addEventListener('input', renderDraft);
  }
  document.querySelectorAll('#pick-inputs input')
    .forEach((el) => el.addEventListener('input', renderDraft));
  $('scrim-file').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const { rows, errors } = parseScrimCsv(await file.text());
    scrimRows = rows;
    $('scrim-result').innerHTML =
      `<p>Imported ${rows.length} scrim games locally` +
      (errors.length ? `; ${errors.length} row errors: ${errors.map(esc).join('; ')}` : '') +
      `. Fingerprint above now blends public + private evidence, weighted by games.</p>`;
    renderFingerprint();
  });
}

$('agg-file').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    start(JSON.parse(await file.text()));
  } catch {
    showLoadError('That file is not valid JSON. Pick an aggregates.json produced by the extractor:');
  }
});

fetch('data/aggregates.json')
  .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
  .then(start)
  .catch(() => showLoadError(
    'No aggregates loaded. Run the extractor first (node tools/extract.mjs with STL_DATA_DIR ' +
    'pointing at the GRID starter data), serve this folder (node tools/serve.mjs), or pick an aggregates file:'));
