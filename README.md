# Ladut

An app for anyone who wants easy updates on ski trails in Helsinki and Vantaa. Save your favourite trails, check their latest condition and grooming reports at a glance, and get one morning notification with the day’s trail situation.

## Status

The redesigned UI, trail management and live conditions are deployed. Google sign-in with account-saved preferences and separate phone subscriptions is deployed and configured. The Google OAuth project remains External / Testing, and the owner’s account has been tested. The app requests only `openid email`; Google’s basic-identity exception allows users outside the test list. The owner has confirmed iPhone login and a received test notification. Morning delivery is active through Hostinger cron, and the owner has confirmed receipt of an actual scheduled summary. Condition-change delivery remains a later milestone.

## Stack

- React + TypeScript + Vite for the frontend.
- PHP 8.2+ for the API, source fetching, and Web Push delivery.
- A private file cache for public condition reports; MySQL/MariaDB for Google accounts, preferences and device subscriptions. Durable delivery state is stored in MySQL/MariaDB.
- Hostinger cron for source refreshes, morning summaries, and change alerts.
- Production frontend is static: no Node server or VPS required.

## Development

Use Node 24 LTS (`nvm use` if available), npm, and PHP 8.2+ with curl, mbstring, OpenSSL and PDO. On macOS, PHP can be installed with `brew install php@8.4`. Composer installs the locked Google authentication, RSA and Web Push libraries; Hostinger PHP 8.3 is the dependency target.

```sh
npm ci
composer install --working-dir=server --no-dev --no-interaction --prefer-dist
npm run dev
```

In a second terminal, start the PHP API:

```sh
npm run dev:api
```

Open the frontend at Vite's printed URL. Vite proxies `/api` to PHP at `127.0.0.1:8080`. Open `http://127.0.0.1:8080/api/trails.php` directly to inspect JSON. The UI requires the device API to check the Google session before showing saved trails.

```sh
npm run typecheck
npm test
npm run check:php
npm run test:php
npm run test:devices
npm run test:auth
npm run test:morning
npm run build
npm run format:check
```

`npm run preview` serves the production frontend locally and also proxies `/api` to the same PHP development server. Never use PHP's development server in production; Hostinger runs the PHP files using its managed web server.

## Structure

```text
src/app/          Application entry, composition, and global styles
src/features/trails/ Catalogue, preference model, storage hook, picker, and trail cards
scripts/          Catalogue refresh and PHP syntax/requirements checks
server/           PHP APIs, private device storage, source adapter, cache and tests
src/features/device/ Google sign-in, account preference sync, and test push controls
public/           PWA manifest, app icons, push-only service worker
docs/             Architecture, deployment notes, and implementation roadmap
.github/          CI and pull request template
```

As features land, keep their components, data mapping, and types together under `src/features/<feature>/`. Extract shared components only after there is a real second use. Avoid empty framework layers and premature dependencies.

## Trail management

- Search by trail/area name with accent-insensitive matching and filter by city.
- Add each trail once; remove it and undo the last removal with its settings intact.
- Use each trail’s gear to pause notifications, choose morning-summary inclusion, or remove the trail. Maintenance and condition-change delivery remain planned.
- Pause all notifications for a trail without losing its individual choices.
- Set a shared morning-summary time (07:00 by default, Helsinki time).
- Persist choices in this browser, with a visible warning if storage is unavailable or invalid. Clearing browser data clears these preferences; other browsers and devices do not share them.

The picker uses a compact snapshot of 154 source entries retrieved on 2026-12-02 from the city's [Service Map API](https://api.hel.fi/servicemap/v2/unit/?service=191&municipality=helsinki,vantaa&page_size=1000). It includes source IDs, Finnish names, and municipality only. Municipal service ownership can include trails outside city boundaries. `npm run catalogue:update` refreshes the picker snapshot explicitly; review changes before committing. The separate condition endpoint fetches current reports at runtime.

Signed-out users see a short introduction and Google sign-in; signed-in users see trail cards, with account and notification controls in dialogs. Existing local choices stay intact. Google sign-in automatically creates a new account from current choices or restores an existing account's saved choices. Preferences belong to accounts; notification subscriptions belong to each signed-in device. Saves retain a local pending-draft fallback. The account panel can request notification permission, send a rate-limited test and log out. Daily morning delivery runs from Hostinger cron; changing the time does not send a second daily summary after today’s has already been accepted. See [Google and notification setup](docs/notifications-setup.md).

## Planned behaviour

- Finnish interface with favourite trails and source update timestamps.
- Morning summary, initially 07:00 in `Europe/Helsinki`, including unchanged conditions.
- Optional alerts for new maintenance reports, condition changes, and closures.
- Quiet hours, duplicate suppression, and clear stale/unavailable states.
- iPhone home-screen installation and explicit notification permission.

The Google account app is live at [ladut.wheino.com](https://ladut.wheino.com/). A Google account is required; the app has no invitation or email allowlist. Google’s [basic-identity sign-in exception](https://support.google.com/cloud/answer/15549945?hl=en) applies to the current `openid email` scopes even while the project remains External / Testing. Sign-in with another account has not yet been verified end to end. iPhone notifications require home-screen installation and notification permission; morning delivery works, while condition-change alerts are still planned. `npm run package:hostinger` creates the reviewed upload ZIP, including vendor dependencies but excluding all credentials, VAPID keys and runtime data. See the deployment guide for its private/public layout.

## Live reports

`GET /api/trails.php` returns normalized public reports. The backend fetches at most once per five minutes across requests and uses a refresh lock. During an upstream outage, it can serve the last successful snapshot for up to 24 hours, clearly marked as fallback, with a 60-second retry backoff. It returns 503 when no recent cached snapshot is available. The read-only endpoint accepts GET only and stores no user preferences.

Cards display condition and maintenance timestamps separately in Helsinki time. Reports older than 48 hours or past their expiration are marked old, and future-dated reports are flagged. The 48-hour threshold is an app freshness warning, not a city classification or a prediction of trail conditions. A new fetch never changes a source report's timestamp. The frontend refreshes every five minutes while mounted and also offers manual refresh.

Source data and sanitized public test fixtures are derived from the [City of Helsinki Service Map](https://servicemap.hel.fi) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Timestamps are normalized to UTC and fields are selected for this app. See [the city's terms](https://www.hel.fi/palvelukarttaws/restpages/index_en.html).

See [architecture](docs/architecture.md), [roadmap](docs/roadmap.md), and [Hostinger deployment](docs/deployment.md).
