# Macroprint Code Review

Reviewed `README.md`, `docs/METHODOLOGY.md` (the methodology file linked by the README; no root `METHODOLOGY.md` exists), `app.js`, `lib/*.mjs`, and the relevant `test/*.test.mjs` suites.

## Strengths

- Clear data-handling boundary: GRID source data is read-only, private scrims stay in-browser, and the repository is intended to contain aggregates rather than match-level extracts (`README.md`; `docs/METHODOLOGY.md`).
- The feature and draft logic is separated into small, mostly pure ES modules, with useful unit coverage for cutoff handling, Fearless availability, CSV parsing, and series-state transitions (`lib/*.mjs`; `test/*.test.mjs`).
- Claims and limitations are unusually explicit, including the 14-minute cutoff, missing vision snapshots, patch drift, and the distinction between association and causation (`docs/METHODOLOGY.md`).

## Findings and suggested improvements

1. **Scrim imports do not actually update the displayed fingerprint (moderate).** `app.js:37-63` computes `merged`, but only uses its win rate in the summary; `deviations(team, league)` and `warningCard(team, league)` still receive the public-only team. The import message at `app.js:287-290` says the fingerprint blends public and private evidence, so users can reasonably expect the bars and warnings to change when they do not. Build a merged fingerprint object for those views, and label its public/private sample sizes.

2. **Missing metric values are over-weighted during scrim blending (moderate).** `lib/csv.mjs:98-120` excludes nulls when calculating each scrim mean, but then weights that mean by `rows.length`; it also uses `pub.games` for every public metric. Since blank numeric cells are explicitly permitted (`lib/csv.mjs:10-11`) and vision coverage is incomplete (`docs/METHODOLOGY.md:31-34, 106-107`), a metric present in only a subset of games is treated as if it were observed in every game. Carry a valid sample count per metric on both sides and use those counts for the weighted mean; add tests with partially blank metrics.

3. **Objective reversals can leave stale “first” fields (conditional risk).** In `lib/features.mjs:116-126`, a reversed dragon/grub decrements the objective count, but `firstDrakeAt`/`firstVoidGrubAt` are only set for forward events. `#noteObjective` ignores reversals without removing or recomputing `firstObjective` (`lib/features.mjs:132-136`). If the feed reverses an objective event, the counts can disagree with the reported first objective and timing. Track active objective events and recompute first-objective/timing fields after a reversal; add a reversal case to `test/features.test.mjs`.

## Validation note

This was a read-only code review; tests were not run because no application code was changed.
## Follow-up

Finding 1 was fixed after this review: `renderFingerprint` now passes the merged public+scrim fingerprint to `deviations()` and `warningCard()` (23/23 tests pass).
