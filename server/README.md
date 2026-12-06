# PHP backend

PHP API and scheduled Web Push for Ladut: public city reports, Google sign-in, account preferences, device subscriptions, morning summaries and change alerts. Requires PHP 8.2+, curl, mbstring, OpenSSL, PDO, Composer dependencies, MySQL/MariaDB and a writable private `storage/` directory. The public report and trail-detail endpoints can run without account configuration or a database.

```sh
npm run dev:api
npm run check:php
npm run test:php
```

The development server listens on `127.0.0.1:8080`. Vite proxies `/api` there. Only `server/public/` is a document root. PHP source, tests and cache files must stay outside the production web root.

## Files

- `public/api/trails.php`: same-origin GET endpoint with generic JSON failures and a 405 for other methods.
- `src/SourceClient.php`: fixed HTTPS source URL, verified TLS, bounded connect/request timeouts and a 2 MB response limit. Requests cannot supply upstream URLs.
- `src/ReportMapper.php`: runtime validation and normalization of the condition, maintenance and notice properties. Preserves their independent source timestamps and microsecond ordering. Unknown quality stays neutral; empty observations stay null.
- `src/ReportCache.php`: shared five-minute cache with an exclusive non-blocking refresh lock, atomic snapshot writes, one-minute failure backoff and up to 24 hours of labelled fallback data.
- `storage/`: ignored runtime cache, lock and retry files. Also holds private VAPID material, credentials when configured, short-lived OAuth state and scheduler health. Never publish its contents.
- `tests/`: offline mapper/cache tests plus selected public observations retrieved on 2026-12-03 Helsinki time. Fixtures are source data, not current app reports.

## Endpoint contract

`GET /api/trails.php` returns:

```json
{
  "fetchedAt": "2026-12-03T06:00:00+00:00",
  "servedAt": "2026-12-03T06:03:00+00:00",
  "isFallback": false,
  "reports": [
    {
      "id": "54009",
      "condition": null,
      "maintenance": null,
      "notice": null
    }
  ]
}
```

This is an illustrative schema, not a live response. Condition/maintenance reports contain `label`, `value`, `quality`, `reportedAt`, and nullable `expiresAt`; notices contain `text`, `reportedAt`, and nullable `expiresAt`. Source timestamps are UTC ISO strings with microseconds. The frontend validates the response. A missing report never means good condition.

`isFallback` means the request could not obtain a refreshed snapshot, including an overlapping refresh. `fetchedAt` is the last successful source fetch, not the age of individual condition reports. When no snapshot less than 24 hours old is available, the endpoint responds with 503 and `Retry-After: 60`.

The source adapter rejects incomplete pagination rather than silently dropping trails. If the source grows beyond the requested page size, add bounded pagination before increasing the scope. Refresh failures never overwrite a previously valid snapshot.

## Data attribution

Source: [City of Helsinki Service Map](https://servicemap.hel.fi), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The API URL is defined in `SourceClient::URL`. The city application uses these same Service Map observation properties. This app selects fields and normalizes timestamps; its 48-hour old-report warning is its own presentation rule.

See [architecture](../docs/architecture.md) and [Hostinger deployment](../docs/deployment.md) for private backend paths and production setup. Accounts, Web Push and both scheduled delivery workers are deployed.

## Accounts and device push

Google account APIs and MySQL persistence are deployed, with dependencies locked for Hostinger PHP 8.3. See [Google and notification setup](../docs/notifications-setup.md) for migration 002, Google OAuth configuration and deployment. `/api/auth.php` starts/completes Google authorization-code login. `/api/device.php` handles signed-in status, shared account preferences and logout; `/api/push.php` manages only the current phone's subscription; `/api/push-test.php` sends a fixed, rate-limited test. API status uses `ready` and `signedIn`. All API writes require exact Origin plus JSON. Google callbacks use browser-bound single-use state, nonce and PKCE. The historical pairing endpoint and CLI commands are removed.

## Setup and scheduled delivery

Copy `config.example.php` to ignored `config.local.php` outside the public web root. Apply migrations 001–005 in order to the app database, then configure the Google OAuth client and origin. Install dependencies with Composer. Run `php server/bin/setup.php` for the supported private setup commands; see its usage before generating keys. Never replace existing VAPID keys during an update.

Hostinger cron invokes private `bin/schedule.php` every minute. The shared lock and work budget cover both morning and change workers. Enable the corresponding private flags only after migrations and cron are installed. Runtime health is written to private `storage/scheduler-status.json`. See [morning summaries](../docs/morning-notifications.md) and [change alerts](../docs/change-notifications.md) for retries, quiet hours, deduplication and verification.

The Espoo/quiet-hours interface update requires no additional migration. Preserve the existing database, private config, `storage/` and VAPID keys. Quiet-hour start/end are optional fields in the existing account preference JSON and default to 22:00–07:00 for older records. See the [deployment guide](../docs/deployment.md#espoo-and-interface-update-deployed-4-december-2026) for the verified upgrade and compatibility requirements.

Run `npm run check:php`, `npm run test:php`, `npm run test:auth`, `npm run test:devices`, `npm run test:morning` and `npm run test:changes`. Scheduler/device suites use SQLite locally and isolated MySQL in CI. The test scripts reject databases outside their explicit test configuration. Never run them against production.

## Account timezone update

The repository includes `005_schedule_timezones.sql`, which adds a timezone to daily-delivery uniqueness while preserving delivery history and pending state. Apply it once with scheduled work paused and a private backup before using the matching scheduler code. Account preference JSON stores `timeZone`; old records default to Helsinki. Both daily summaries and quiet hours follow that zone. See [the scheduling guide](../docs/morning-notifications.md#account-timezone-scheduling). Deployed on 5 December 2026; see the [release verification](../docs/deployment.md#weather-and-local-time-settings-deployed-5-december-2026).

## Frontend-only updates

The weather-details cache, report-row chevron and favourites ordering/filtering are deployed frontend features. They require no PHP update or database migration. Manual ordering uses the existing account preference array; browser view options and geolocation remain frontend concerns. Preserve the active backend, private configuration, vendor dependencies, storage and scheduled workers during these updates. See [current deployment and retention](../docs/deployment.md).
