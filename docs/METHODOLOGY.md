# Methodology

## Data processing

- **Source.** Official GRID starter data for Sky's The Limit 2026: `meta/games.csv`,
  `meta/rosters.csv`, and per-series event feeds `lol/events_{seriesId}_grid.jsonl.zst`
  (zstd-compressed JSON Lines; each line is an envelope with an `events[]` array).
  The extractor (`tools/extract.mjs`, zero-dependency Node ≥22) streams each feed line
  by line — a whole feed is never loaded into memory — and reads the data read-only via
  `STL_DATA_DIR`. Raw data and per-game extracts are never written to this repo; the
  only output is `data/aggregates.json` (team/league/champion aggregates + backtest
  summary).
- **Filtering.** LoL rows of `meta/games.csv` with `session_valid=false` (44 games) or
  `finished=false` are excluded before aggregation. Full-corpus run: 1,741 LoL games in
  meta → 1,697 aggregated across 728 series; 0 series lacked a feed and 0 feed games
  were incomplete. Coverage, patch counts and date range are recorded inside
  `aggregates.json` (note: meta contains at least one implausible future `started_at`,
  2026-10-13; it affects only the recorded date range, not features).
- **Event mapping** (verified against the feeds, not assumed):
  - dragon: `player-completed-slay*Drake`; void grubs: `player-completed-slayVoidGrub`;
    scuttlers: `player-completed-slayRiftScuttlerTop/Bot`;
    plates: `team-completed-destroyTurretPlate{Top,Mid,Bot}` (team variant only, to
    avoid double-counting the matching player events);
    kills: `player-killed-player`; tempo: `player-completed-increaseLevel`,
    `player-purchased-item`; draft: `team-picked-character` / `team-banned-character`.
  - A `!` in an action (e.g. `player-!purchased-item`) reverses an earlier event and is
    subtracted. Repeated draft actions for the same team+champion in one game are
    de-duplicated (16,974 pick and 16,959 ban actions counted over 1,697 games).
  - Game clock: `seriesState.games[].clock.currentSeconds`; game identity:
    `seriesState.games[].sequenceNumber` joined to meta `game_number`.
  - Vision: team `visionScore` from the latest `seriesState` snapshot with clock in
    [12:00, 14:00]. Available for 2,770 of 3,394 team-games (82%); missing snapshots are
    excluded from means, never zero-filled (except the backtest differential, where a
    missing value contributes 0 — see Limitations).

## Features (all ≤ 14:00 game clock)

Per team-game: first neutral objective (earliest of first dragon / first void grub,
who took it, when), first-dragon and first-grubs secured + timing, scuttler top/bot
taken, turret plates by lane, kills, level-ups, item purchases, vision score near
14:00. Aggregated per team and league-wide as rates/means with sample sizes and
standard deviations. Headline league numbers (full corpus): first objective is dragon
in 55.3% of games, void grubs in 44.7%; average first dragon at 7:57, first grubs at
8:00 (timings shift across patches — see below); 1.28 plates per team by 14:00
(top 38% / mid 23% / bot 39% of plates).

**Feature rationale.** The first-objective choice is the clearest observable commitment
of early macro intent (bot-side dragon play vs top-side grub play) and is directly
actionable in draft and side selection. Scuttler side and plate lane show where early
pressure converted. Kill/level/purchase tempo separates proactive from scaling teams.
Vision score near 14:00 proxies information control before the first major teamfight
window. Nothing here uses player positions.

**Claims ban.** No opening-path, invasion-route, lane-swap or ward-placement claim is
made anywhere in the UI or docs: positions exist only in sparse full-state snapshots
and the feed has no ward events, so such claims would be fabrication.

## Draft recommendation engine

Inputs and outputs are documented in the UI and `lib/draft.mjs`. Score =
0.45·strength + 0.25·presence + 0.20·macroFit + 0.10·roleFit for picks
(bans: 0.35/0.40/0.25 without role fit), where strength is win rate shrunk toward 0.5
with k=20 pseudo-games, presence is pick+ban rate, and macroFit compares the champion's
early-objective association (share of its picked games where its team secured first
dragon / first grubs) with the opponent's first-objective tendency. Fearless-locked,
banned and already-picked champions are excluded; champions with <3 picks are not
recommended (evidence floor).

## Validation

Walk-forward backtest: games sorted by `started_at`, first 70% train / last 30% test,
no shuffling. L2-regularized logistic regression on blue-minus-red differentials of
eight ≤14:00 features (first dragon, first grubs, plates, kills, level-ups, purchases,
vision, scuttlers). Test (n=510): accuracy 66.7%, log-loss 0.581, Brier 0.202, vs
always-blue-win-rate baseline 53.3% / 0.691 / 0.249. Standardized coefficients:
kills +0.64, level-ups +0.45, plates +0.31, first dragon +0.23, first grubs +0.17,
scuttlers +0.14, vision +0.12, purchases −0.21. This validates that the fingerprint
carries outcome signal; it is not a win-probability product and uses no post-14:00 or
final-state field (the only label is the meta winner).

## LoL-specific handling

- **Patch / meta drift.** The corpus spans patches 15.1–16.17 (counts in
  `aggregates.json`). Objective spawn timings and champion strength changed across that
  range, so pooled aggregates describe the average meta, not the current patch. The
  chronological backtest partially guards against this; patch-windowed aggregates are
  planned (see BUILD_PLAN) and the UI shows coverage so users can judge recency.
- **Champion pool.** 157 champions appear. Presence/win-rate aggregates pool all
  patches; shrinkage and the evidence floor keep small-sample champions from topping
  recommendations. Fearless lockout is modelled exactly (per-team used champions).
- **Role assignment.** The feed carries no role label, and `meta/rosters.csv` order is
  **not** a reliable role order (verified: e.g. Azir appears in every roster slot;
  roster-slot distribution is recorded in the aggregates as evidence only). Role pools
  therefore come from a curated champion→role map (`lib/roles.mjs`, standard pro-play
  roles, flex champions listed with a secondary role). All 157 champions in the corpus
  are mapped; unknown champions fall back to flex.
- **Synergy.** Pairwise synergy is **not** modelled on Day 1: with 157 champions,
  pair counts are too sparse to estimate honestly from 1,697 games. The engine scores
  champions independently given role, pool state and opponent tendency; synergy is
  listed as future work with a shrinkage design rather than faked.

## Limitations

- Association, not causation: champion early-objective rates reflect team style and
  draft context as much as the champion.
- Vision snapshots missing for ~18% of team-games; backtest treats missing vision
  differential as 0, which attenuates that coefficient.
- Team aggregates pool regions/leagues and patches; a team's fingerprint vs the global
  baseline mixes schedule strength with style. Minimum-sample guidance is shown in UI.
- Side win rates are historical context, not predictions; BO5 side column assumes
  alternating side choice (formats vary).
- Scrim import trusts user-entered rows; merged values are labelled with the
  public/private evidence split.
