# Implementation roadmap

Keep each milestone small enough to review, verify, and commit separately.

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

## 3. Verify data and hosting

- Choose Dad's first 3–5 trails and confirm their stable source IDs.
- Inspect the live condition endpoint, terms, timestamps, maintenance fields, and failure behaviour.
- Save sanitized representative fixtures for adapter tests.
- Check Hostinger's PHP version/extensions, database access, outbound HTTPS and cron interval/timezone.
- Confirm Dad's iOS version and test a push on his home-screen installation.

## 4. Read-only trail app

- Implement PHP source adapter, cache, database migrations, and trail API.
- Add runtime response validation at external boundaries.
- Connect the existing favourite IDs to live reports and add trail details with clear timestamps and unknown/stale/error states.
- Verify against source data for the selected trails.

## 5. Private device setup and push

- Add private pairing/access control and subscription storage before exposure.
- Synchronize local favourite and notification settings to the paired device's backend record.
- Add install manifest, app icons, push service worker and permission flow.
- Provide a test notification and handle denied permission and expired subscriptions.
- Opening a notification displays the relevant trail or summary.

## 6. Daily summary and change alerts

- Use backend notification preferences and local delivery time for unattended delivery.
- Implement the CLI scheduler, locking, outbox, duplicate suppression, retries and quiet hours.
- Test unchanged morning summaries, new maintenance with unchanged condition, stale source data, repeated cron runs, retries, and Helsinki daylight saving transitions.
- Verify an actual morning summary on Dad's phone.

## 7. Hostinger release

- Build frontend and package backend dependencies outside the document root.
- Back up the existing website before any production changes.
- Configure HTTPS, private server configuration, database and cron.
- Smoke-check installed iPhone app, live trails, and notification handling.
- Document rollback and how to inspect failed jobs without exposing subscriptions or secrets.
