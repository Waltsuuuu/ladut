# Project working agreement

- Frontend: React and strict TypeScript with Vite. Backend: PHP on Hostinger shared hosting. No production Node server or VPS.
- Keep scope small and changes reviewable. Group frontend code by feature when features are implemented; avoid speculative abstraction.
- UI language is Finnish. Use readable type, accessible controls, and clear source timestamps. Distinguish source reports from inferred conditions; never present sample data as live.
- Use `Europe/Helsinki` for user schedules and handle daylight saving transitions. Jobs must be safe to repeat and must not overlap. Preserve daily summaries even when reports are unchanged.
- Store secrets, subscription endpoints, and runtime data outside Git and the public document root. No private information in `VITE_*` variables.
- Keep `output/` as ignored local visual exploration, separate from application source.
- Run `npm run build` and `npm run format:check` for relevant changes. Add meaningful tests for data mapping, scheduler decisions, retries and duplicate suppression when those are implemented. Avoid tests that only mirror static markup.
- Update docs when architecture, setup, or delivery behaviour changes. Do not claim live data or push works until verified.
