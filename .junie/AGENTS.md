# Project Guidelines

- **Stack:** Node.js 22+ ES modules; static browser UI with shared logic in `lib/*.mjs`. There are no npm dependencies or build step.
- **Tests:** Run `npm test` (`node --test test/*.test.mjs`). For a local UI, run `node tools/serve.mjs` and open `http://localhost:8080`.
- **GRID data license red line:** Never commit raw GRID data, per-game/per-event extracts, or other match-level records. Keep source data read-only and outside the repository via `STL_DATA_DIR`; commit aggregate outputs only (team, league, champion, or suitably aggregated summaries). Do not put match-level data in fixtures, logs, screenshots, or documentation.
- Keep product claims within the evidence: features stop at 14:00, champion/objective results are associations rather than causal claims, and the feed does not support claims about paths, lane swaps, or ward placement.