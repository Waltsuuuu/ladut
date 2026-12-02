# Architecture

## Decisions

Use one repository, a React/TypeScript frontend, and a small PHP backend on the existing Hostinger hosting. Deploy under one HTTPS origin. Vite compiles the frontend to static files; Node is a development/build dependency only. Do not introduce Next.js, a persistent Node process, Docker, or a VPS.

The intended production layout is:

```text
Hostinger account (outside public_html)
  antin-ladut/server/       PHP source, config, dependencies, CLI jobs
  antin-ladut/storage/      Private operational files if needed
  public_html/
    index.html             Built React frontend
    assets/                Built JS/CSS
    api/                   Minimal public PHP entry points
    sw.js                  Future push service worker
    manifest.webmanifest   Future install manifest
```

Only public entry points and frontend assets belong in the document root. Keep database passwords, push private keys, subscriptions, and logs outside it. A private GitHub repository does not make the deployed app private; a pairing/access mechanism must be implemented before storing personal subscriptions on a reachable deployment.

## Boundaries

Current local milestone: `src/features/trails/` owns a checked-in source catalogue and a versioned preference model. `usePreferences` persists that model in browser storage, validating it on load and reporting failures without writing on initial mount. Unknown catalogue IDs and duplicate favourites are dropped on load. The app does not fetch reports or send notifications yet. Settings are device/browser-local until private pairing and the PHP persistence API are implemented. The per-trail pause flag gates every notification kind while retaining individual choices; morning inclusion is independent from event alerts. Morning delivery uses a shared configurable local time.

- **Frontend:** renders reports, favourites, notification preferences, source timestamps, and stale/error states. It never needs a source API secret, database password, or push private key.
- **Source adapter:** fetches the actual Ulkoliikunta.fi data source, validates its response, and maps it to a stable internal trail model. Confirm the live endpoint, reuse terms, IDs, field meanings, and update semantics before designing the final API contract.
- **Storage:** database-backed preferences, subscriptions, reports and a durable notification outbox. Separate source timestamps, maintenance timestamps and fetch times. Never turn unknown status into “good”.
- **Notifications:** Web Push from PHP using a maintained library, after checking Hostinger's PHP version/extensions. Store device subscriptions server-side; remove expired subscriptions based on push-service responses.
- **Scheduler:** PHP CLI invoked by Hostinger cron. The scheduler fetches data while the app is closed; do not rely on an iPhone background timer.

## Morning summaries and change alerts

Poll at a modest interval, initially every 15 minutes if supported. Evaluate the morning schedule in `Europe/Helsinki` so daylight saving time is handled correctly. Send the first eligible summary at or after the configured local time.

Use a unique delivery key based on subscription, local calendar date, and message kind for morning summaries. Use source event identity or meaningful report changes for change alerts. Fetch timestamps alone must not trigger alerts. A new maintenance timestamp can be meaningful even if the condition label is unchanged.

Use a non-overlapping job lock, a durable outbox, bounded retries and retry backoff. Preserve pending deliveries after transient errors. Push delivery is best effort; exact display time and exactly-once display cannot be guaranteed. Define how quiet hours defer or consolidate change alerts, and avoid sending the same event both in the morning summary and a separate alert.

Summaries should still be generated if conditions are unchanged. If fetching fails, explicitly label cached source information as stale/unavailable instead of reporting it as fresh. Keep full summaries available inside the app; notification payloads should be concise.

## iPhone requirements

iOS 16.4+ supports Web Push for home-screen web apps. Installation, HTTPS, a service worker, and permission requested from a user action are required. The app does not need to be open to receive a push. Test on a real iPhone; Focus modes, permissions, and connectivity affect delivery.

- [Apple/WebKit: iOS Web Push](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)
- [PHP Web Push library](https://github.com/web-push-libs/web-push-php)
- [City source application](https://github.com/City-of-Helsinki/outdoors-sports-map)
