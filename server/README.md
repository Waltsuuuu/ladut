# PHP backend

Read-only live trail reports for the React app. Requires PHP 8.2+, curl, mbstring and a writable private `storage/` directory. No Composer packages or database are needed for this milestone.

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
- `storage/`: ignored runtime cache, lock and retry files. No personal data is stored here.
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

See [architecture](../docs/architecture.md) and [Hostinger deployment](../docs/deployment.md) for private backend paths and production setup. Pairing, personal persistence, Web Push and scheduled delivery are still future milestones.

## Device and test-push milestone

Google account APIs and MySQL persistence are implemented locally, with dependencies locked for Hostinger PHP 8.3. See [Google and notification setup](../docs/notifications-setup.md) for migration 002, Google OAuth configuration and deployment. `/api/auth.php` starts/completes Google authorization-code login. `/api/device.php` handles signed-in status, shared account preferences and logout; `/api/push.php` manages only the current phone's subscription; `/api/push-test.php` sends a fixed, rate-limited test. API status uses `ready` and `signedIn`. All API writes require exact Origin plus JSON. Google callbacks use browser-bound single-use state, nonce and PKCE. The historical pairing endpoint and CLI commands are removed.
