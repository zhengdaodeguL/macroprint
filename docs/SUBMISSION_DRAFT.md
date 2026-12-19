# Devpost submission draft — Macroprint (Category 2)

Internal draft, prepared 2026-12-16. Every number below was re-checked against
`data/aggregates.json` on that date; test suite 23/23 passing. Placeholders in
[BRACKETS] must be filled with verified, logged-out-checked links before submit.
Entrant confirms this draft before final submission.

## Project name

Macroprint — event-based early-macro fingerprint, Fearless-aware

## Tagline

Scout a League of Legends opponent's first 14 minutes from GRID event data, then
draft against it under Fearless rules.

## Inspiration / problem

Fearless-draft tools answer "what is left in the pool?" Macroprint answers the
earlier question: "what does this team actually do in the first 14 minutes, and
how should our draft bend around it?" Opening-path and ward claims cannot be
supported by this feed (positions exist only in sparse snapshots; there are no
ward events), so Macroprint deliberately builds only on events that are really
there: first neutral objective choice and timing, scuttler side, turret-plate
lane, kill/level/item tempo, and vision score near 14:00.

## What it does

- **Team fingerprint vs league baseline** — 14 early-macro metrics with sample
  sizes, plus a macro warning card naming the team's largest deviations in plain
  English. Small samples are penalised, not amplified.
- **BO5 resource-allocation planner** — side allocation, Fearless pool depletion
  and ban-economy notes across a five-game series.
- **Fearless draft recommendation engine** — ranked next-pick candidates per open
  role and ranked ban candidates, each with a transparent score breakdown
  (strength / presence / macro fit / role fit). Champion autocomplete,
  click-to-assign from recommendations, series state auto-saved in the browser,
  Finish-game auto-locks both teams' picks.
- **Private scrim import** — CSV parsed locally in the browser and merged with
  public aggregates, weighted by games. Nothing is uploaded.
- **Walk-forward backtest panel** — chronological 70/30 split, logistic regression
  on blue-minus-red differentials of ≤14:00 features only.

## Data and measured results (full starter corpus)

- 728 series / 1,697 games aggregated from 1,741 LoL games in meta; 44
  `session_valid=false` games filtered before aggregation; 44 teams, 157
  champions; patches 15.1–16.17 pooled (meta drift disclosed in methodology).
- League baseline: first neutral objective is dragon in 55.3% of games, void
  grubs in 44.7%; average first dragon 7:57, first grubs 8:00; 1.28 plates per
  team by 14:00 (top 38% / mid 23% / bot 39% of plates).
- Backtest (test n=510): accuracy 66.7% vs 53.3% always-blue baseline; log-loss
  0.581 vs 0.691; Brier 0.202 vs 0.249. This validates that the fingerprint
  carries outcome signal; it is not sold as a win-probability product.
- Raw GRID data and per-game extracts are never committed; only aggregates ship.
  Full method, limitations and claims discipline: `docs/METHODOLOGY.md`.

## How we built it / AI disclosure

Concept, data red lines and claims ban were set by the entrant. Codex CLI
(gpt-6-astra, highest reasoning effort) was attempted first for each build item
and failed at tool execution (tool-call markup emitted as text, zero files
changed); implementation was done by Muse (Meta's personal AI agent) as the
fallback builder under human direction. JetBrains Junie CLI (Junie Lite free
tier, JetBrains account login) ran a real review pass on 2026-12-19: it wrote
`.junie/AGENTS.md` project guidelines and `docs/JUNIE_REVIEW.md` with three
file-referenced findings; finding 1 (scrim-merged fingerprint not used by the
deviation/warning views) was fixed the same day, 23/23 tests passing.
Full record: `AI_SHOWCASE.md`.

## Links (fill only after logged-out verification)

- Public repo (MIT license visible): https://github.com/zhengdaodeguL/macroprint (public, verified 2026-12-19)
- Live demo: https://zhengdaodegul.github.io/macroprint/ (public, verified 2026-12-19)
- Video (<3 min, public): https://www.youtube.com/watch?v=dto8yW2i3BQ (2:39, public, oEmbed-verified 2026-12-19)
- Screenshots: take from the deployed demo, not localhost.

## Video script (<3:00, record after Junie evidence exists)

- 0:00–0:20 — Problem: Fearless tools track the pool; nobody shows what the
  opponent does in the first 14 minutes. Macroprint does, from events only —
  no invented opening paths or ward claims.
- 0:20–1:00 — Fingerprint: pick a team, show fingerprint vs baseline and the
  warning card; read one real deviation with its sample size off the live demo.
- 1:00–1:45 — Draft: enter a Fearless series state, show ranked pick/ban
  recommendations with score breakdown, click-to-assign, Finish-game auto-lock.
- 1:45–2:15 — Evidence: backtest panel (66.7% vs 53.3%, n=510), coverage numbers,
  aggregates-only data handling, private scrim CSV staying in the browser.
- 2:15–2:45 — JetBrains: show the real Junie session / `.junie/` evidence and
  what it changed. [Only record this segment once it is true.]
- 2:45–3:00 — Close: repo + demo links on screen.

Narration uses only numbers visible on the deployed demo at recording time.

## Submission checklist

- [x] Interactive draft tool with explained inputs/outputs
- [x] GRID dataset analysed (aggregates only, red lines enforced)
- [x] Methodology document
- [x] JetBrains evidence (`.junie/AGENTS.md` + `docs/JUNIE_REVIEW.md`, Junie Lite account-login pass 2026-12-19, pushed e0470de)
- [x] Public repo + visible MIT license, logged-out verified (2026-12-19)
- [x] Demo link, logged-out verified (2026-12-19)
- [x] Public video <3 min (2:39), public verified via oEmbed + Studio (2026-12-19)
- [x] Screenshots taken (video/shots/, same build as deployed demo)
- [ ] Entrant confirms final draft before submit
