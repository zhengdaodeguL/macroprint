# Build plan — Cloud9 x JetBrains (Category 2)

Internal target: submit 2026-12-21. Official deadline 2027-01-13 03:00 CST.

## Day 1 (2026-12-14) — done

- Streaming extractor over the full starter corpus (728 series / 1,697 games,
  44 invalid-session games filtered); aggregates only, data red lines enforced.
- Static app: fingerprint vs baseline, macro warning card, BO5 planner, Fearless
  draft recommendation engine, local scrim CSV import, backtest panel.
- 16 node:test tests passing; README, MIT license, methodology, AI disclosure.
- Honest tooling state: Codex attempted and failed at tool execution; Day 1 written
  by Muse under human direction; Junie CLI installed, authentication pending
  (see AI_SHOWCASE.md). No JetBrains use claimed yet.

## Remaining week

1. **JetBrains evidence (blocking for submission):** authenticate Junie CLI, run a
   real Junie review/refactor pass over the codebase, keep `.junie/` evidence in repo
   and capture IDE/Junie usage for the video. Update AI_SHOWCASE.md with what Junie
   actually did.
2. **Patch-windowed aggregates:** extractor option to aggregate only recent patches
   (e.g. last 3) and UI toggle pooled vs recent, to address meta drift.
3. ~~**Draft UX**~~ — done 2026-12-16: champion autocomplete (datalist from
   aggregates), click-to-assign pick/ban from recommendations, series-state
   persistence in localStorage with Finish-game auto-lock (`lib/series.mjs`,
   20/20 tests). Codex retried first and failed the same way as Day 1
   (tool-call markup as text, zero files); Muse implemented as fallback.
4. **Polish:** empty/loading/error states and mobile layout done 2026-12-16
   (aggregates shape validation with readable errors in `lib/aggregates.mjs`,
   unknown-champion and same-team-as-opponent warnings, stacked fingerprint
   bars and scrollable tables under 720px, visible focus outlines; 23/23
   tests, static serve verified). Screenshots for Devpost still pending —
   take them from the deployed demo so they match what judges open.
5. **Public repo + demo link:** create public GitHub repo (license visible), deploy
   static app (GitHub Pages or equivalent), verify logged-out access.
6. **Video (<3 min, public):** script drafted 2026-12-16 in `docs/SUBMISSION_DRAFT.md` → record showing fingerprint, warning card,
   draft recommendations and JetBrains tool use → upload → verify public playback
   logged-out before submitting.
7. **Submission checklist:** Devpost draft + checklist prepared 2026-12-16 in `docs/SUBMISSION_DRAFT.md` (numbers re-verified against aggregates.json; also corrected AI_SHOWCASE.md, which wrongly called Muse an Anthropic agent). Category 2 requirements (interactive draft tool with
   explained inputs/outputs ✓, GRID dataset analysed ✓, methodology ✓, public repo +
   license, demo link, video, JetBrains evidence), draft shown to entrant for
   confirmation before final submit.

## Risks

- Junie authentication may need entrant interaction (JetBrains account / license code).
- Demo hosting choice needs entrant confirmation if it involves a new account.
- Video must show JetBrains tool use — schedule after Junie auth, not before.
