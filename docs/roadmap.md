# Implementation roadmap

Keep each milestone small enough to review, verify, and commit separately.

See the [issue log](issues.md) for reported problems and follow-up requests.

## 1. Foundation — complete

- Private repository, React/TypeScript/Vite scaffold, strict compiler settings.
- Formatting, frontend CI, architecture and deployment boundaries.
- Honest empty state; no fictional trail conditions in the application.

## 2. Local trail management — complete

- Searchable city catalogue with source IDs and city filters.
- Add/remove favourites with undo and duplicate prevention.
- Per-trail morning-summary, maintenance, and condition preferences plus pause/resume.
- Shared morning-summary time and validated local persistence with storage warnings.
- Model tests and browser checks for persistence, independent choices, removal/undo, and narrow layouts.

## 3. Verify data and hosting — data verified, hosting pending

- Choose Dad's first 3–5 trails and confirm their stable source IDs.
- Verified the city observation endpoint, reuse terms, source IDs, separate timestamps and failure behaviour.
- Saved sanitized public fixtures and tested timestamp normalization, missing/unknown data, response validation and outage/cache behaviour.
- Check Hostinger's PHP version/extensions, database access, outbound HTTPS and cron interval/timezone.
- Confirm Dad's iOS version and test a push on his home-screen installation.

## 4. Read-only trail app — complete locally

- PHP source adapter, shared file cache, read-only API and runtime validation at both external boundaries.
- Connected favourite IDs to live condition/maintenance reports and source notices, with report dates and old/unavailable states.
- Verified the live API and UI against Paloheinä, Hakunila and Petikko source reports, including current and last-season reports.
- Database migrations remain part of the upcoming personal persistence/push milestone; public read-only reports do not need a database.

## 5. Google accounts and device push — deployed for owner testing

- Replaced one-use pairing with Google authorization-code login, automatic account creation, shared account preferences, independent phone subscriptions and hashed-token cookies.
- Added migration 002 and real-verifier RSA tests for invalid signatures, audience, nonce and expiration.
- Implemented initial local-choice migration, debounced/serialized preference saves and pending draft recovery.
- Implemented install manifest, code-drawn app icons, push service worker and user-tap permission flow.
- Implemented rate-limited test sending, denied-permission guidance and expired-subscription cleanup.
- Notification clicks open the app on its own origin; automatic trail/summary deep links remain future work.
- Google OAuth client/consent setup, migration 002 and deployment are complete. The live login reaches Google's account chooser. Google remains External / Testing with the owner's account registered.
- Owner confirmed iPhone Google sign-in and receipt of a test push. Branding/privacy/publication remain before opening sign-in to everyone. See [setup](notifications-setup.md).

## 6. Daily summary — deployed and delivery verified

- Private CLI scheduler, exclusive lock, durable outbox, one delivery per phone/Helsinki date, bounded retries and expired endpoint cleanup.
- Honest stale/fallback/unavailable content; full private summary in the app, bounded push body.
- Tests cover unchanged next-day summaries, repeat runs/time changes, multiple phones, pause/opt-out, retries/leases and Helsinki midnight/DST.
- Migration 003 is installed; Hostinger runs the CLI every minute. The first summary was accepted at 02:54:02 Helsinki time on 2026-12-03, and the owner confirmed iPhone display. A subsequent run sent no duplicate. See [morning setup](morning-notifications.md).
- Condition/maintenance change alerts and quiet-hour handling remain later work.

## 7. Hostinger release

- Initial read-only release deployed and verified at `https://ladut.wheino.com/` on 2026-12-03. A reusable ZIP packager preserves the public/private file split. React rendering, the live API, private-path isolation and rejected write methods were checked on the actual host.
- The remaining items below apply to the upcoming private notification release.
- Build frontend and package backend dependencies outside the document root.
- Back up the existing website before any production changes.
- Configure HTTPS, private server configuration, database and cron.
- Smoke-check installed iPhone app, live trails, and notification handling.
- Document rollback and how to inspect failed jobs without exposing subscriptions or secrets.
