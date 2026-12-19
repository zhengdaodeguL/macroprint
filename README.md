# Macroprint


**Live demo:** https://zhengdaodegul.github.io/macroprint/

**Event-based early-macro fingerprint, Fearless-aware.** Macroprint turns GRID League of
Legends event feeds into a pre-series scouting tool: each team's first-14-minutes event
fingerprint (first neutral objective choice/timing, scuttler side, turret-plate lane
distribution, kill/level/item tempo, vision score near 14:00) versus the league baseline,
plus a Fearless draft recommendation engine that scores next picks and bans from champion
aggregates and the opponent's macro tendency.

Built for Cloud9 x JetBrains "Sky's The Limit 2026", Category 2 (League of Legends macro
scouting & draft management).

## What it does

1. **Team fingerprint vs league baseline** — 14 early-macro metrics with sample sizes,
   and a macro warning card listing the team's largest deviations in plain English
   (deviations in standard deviations; small samples are penalised, not amplified).
2. **BO5 resource-allocation planner** — side allocation, Fearless pool depletion and
   ban-economy notes across a five-game series.
3. **Fearless draft recommendation engine** — inputs: game number, champions each team
   already used earlier in the series (Fearless-locked), current bans, current picks by
   role, champion aggregates (picks/bans/win rate/early-objective association), opponent
   first-objective tendency. Outputs: ranked next-pick candidates per open role and ranked
   ban candidates, each with a transparent score breakdown
   (strength / presence / macro fit / role fit). See `lib/draft.mjs`. Champion
   fields autocomplete; recommendations assign with one click; series state
   auto-saves in the browser and Finish-game auto-locks both teams' picks
   (`lib/series.mjs`).
4. **Private scrim import** — CSV parsed locally in the browser and merged with public
   aggregates, weighted by games. Nothing is uploaded.
5. **Walk-forward backtest** — chronological 70/30 split; logistic regression on
   blue-minus-red differentials of ≤14:00 features only. On the full starter corpus
   (1,697 games): test accuracy **66.7%** vs 53.3% for an always-blue-win-rate baseline
   (log-loss 0.581 vs 0.691, n=510 test games).

## Run it

Requirements: Node ≥ 22 (uses built-in zstd decompression; zero npm dependencies).

```bash
# 1. Extract aggregates from the GRID starter data (read-only; never copied)
STL_DATA_DIR=/path/to/stl-hackathon-2026-grid-starter node tools/extract.mjs
#    quick check: node tools/extract.mjs --limit 40

# 2. Serve the static app
node tools/serve.mjs          # http://localhost:8080

# 3. Tests
npm test
```

The committed `data/aggregates.json` was produced by the full-corpus run above
(728 series, 1,697 games aggregated, 44 invalid-session games filtered), so the app
works out of the box; re-running the extractor regenerates it.

## Data & license

- Input: official GRID starter data for this hackathon, read via `STL_DATA_DIR`.
  Raw data and per-game/per-event extracts are **never** committed to this repo
  (see `.gitignore`); only team/league/champion **aggregates** are.
- Code license: MIT (see `LICENSE`).
- Method, validation, limitations, patch/pool/role/synergy handling:
  [`docs/METHODOLOGY.md`](docs/METHODOLOGY.md).
- AI workflow disclosure: [`AI_SHOWCASE.md`](AI_SHOWCASE.md).

## Claims discipline

Macroprint reads objective, kill, tempo and vision-score events only. It makes **no**
claim about opening paths, invasion routes, lane swaps or ward placement: position data
exists only in sparse full-state snapshots and the feed contains no ward events.
Early-objective champion association is reported as association, not causation.

## Layout

```
index.html  app.js  styles.css     static web app (no build step)
lib/                               shared logic (browser + Node): features, stats,
                                   fingerprint, draft engine, roles, scrim CSV
tools/extract.mjs                  streaming extractor -> data/aggregates.json
tools/serve.mjs                    zero-dependency static server
test/                              node:test suites
docs/                              methodology + build plan
```
