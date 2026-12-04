# AI agent instructions

These instructions are for coding agents working in this repository. User and developer documentation belongs in `README.md` and `docs/`.

- Frontend: React and strict TypeScript with Vite. Backend: PHP on Hostinger shared hosting. No production Node server or VPS.
- Keep scope small and changes reviewable. Group frontend code under `src/features/<feature>/`; avoid speculative abstraction. Extract shared components only after a second real use, and avoid empty framework layers or premature dependencies.
- UI language is Finnish. Use readable type, accessible controls, and clear source timestamps. Distinguish source reports from inferred conditions; never present sample data as live.
- Use the account’s saved IANA timezone for user schedules and handle daylight saving transitions. Keep `Europe/Helsinki` as the legacy schedule default and for Finnish trail-report timestamps. Jobs must be safe to repeat and must not overlap. Preserve daily summaries even when reports are unchanged.
- Store secrets, subscription endpoints, and runtime data outside Git and the public document root. No private information in `VITE_*` variables.
- Keep `output/` as ignored local visual exploration, separate from application source.
- Run `npm run build` and `npm run format:check` for relevant changes. Add meaningful tests for data mapping, scheduler decisions, retries and duplicate suppression when those are implemented. Avoid tests that only mirror static markup.
- Update docs when architecture, setup, or delivery behaviour changes. Do not claim live data or push works until verified.

- Keep `README.md` focused on using the app, local development and links to deeper documentation. Put agent working rules here, and keep deployment history and verification details in the relevant `docs/` guide.

- Always ask for and receive explicit user approval before opening a new pull request, including a draft PR. Complete the changes and relevant checks first, then present the proposed PR title, description and validation for approval. Approval for one PR does not authorize subsequent PRs.
