# AI workflow disclosure

This file is an honest record of how AI tools were used on Macroprint. It is kept
voluntarily for transparency.

## What happened on Day 1 (2026-12-14)

- The plan was for **Codex CLI** (model `gpt-6-astra`, highest reasoning effort, via a
  self-hosted gateway) to write the Day 1 code under human direction. Codex was attempted
  first, three times, including a trivial file-creation task. Its tool calls were
  malformed upstream — it emitted tool-call markup as text instead of executing tools —
  and it created zero files. Codex therefore did **not** write any of the Day 1 code.
- Day 1 code was written by **Muse** (Meta's personal AI agent) acting as the
  fallback builder, following a human-approved spec: concept, data red lines, claims ban
  and deliverables were set by the entrant; the agent implemented, ran the extractor on
  the real corpus, and ran the test suite.
- **JetBrains tooling:** Junie CLI 26.12.1 is installed on the build machine but is
  **not yet authenticated**, so no JetBrains tool (Junie, IntelliJ/WebStorm) has been used
  on this project yet. A Junie review pass is planned once authentication is completed,
  and this file will be updated with what it actually did. No JetBrains use is claimed
  for Day 1.

## 2026-12-16 (Draft UX)

- Codex CLI was retried first for the Draft UX item and failed the same way as
  Day 1: it emitted tool-call markup as text and changed zero files. The item
  (champion autocomplete, click-to-assign, series persistence with auto-lock)
  was implemented by Muse as fallback; test suite now 20/20.
- JetBrains tooling is still unauthenticated; still no JetBrains use claimed.

## 2026-12-16 (Polish: error states + mobile)

- Same fallback as above: implemented by Muse. Aggregates shape validation
  (`lib/aggregates.mjs`) so a wrong/truncated file shows a readable error
  instead of a blank page, unknown-champion and same-team warnings in the UI,
  and a mobile layout pass (stacked bars, scrollable tables). Test suite
  23/23. JetBrains tooling still unauthenticated; still no JetBrains use claimed.

## Human role

Concept selection and approval, rule/eligibility checking, data-license boundaries,
review of outputs and numbers, and final submission decisions are the entrant's.
All reported numbers come from running the extractor and tests in this repo; nothing
is presented as measured that was not measured.

## 2026-12-19 (JetBrains Junie review — authenticated)

- JetBrains account created and Junie CLI authenticated via JetBrains account
  login (Junie Lite free tier). Junie ran a real review pass on this repo and
  wrote `.junie/AGENTS.md` (project guidelines) and `docs/JUNIE_REVIEW.md`
  (three file-referenced findings). Finding 1 — scrim imports not updating the
  displayed fingerprint — was fixed the same day; 23/23 tests pass. This is
  the JetBrains tool use claimed for this submission.
