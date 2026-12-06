# Roadmap

Status as of 6 December 2026. Existing features are deployed at [ladut.wheino.com](https://ladut.wheino.com/). Automated checks are distinguished from real-device delivery checks.

## Completed

- **Foundation:** React, strict TypeScript and Vite frontend; PHP backend on shared hosting; repeatable packaging and CI. No production Node server or VPS.
- **Trail management:** Helsinki/Vantaa/Espoo catalogue (219 trails, including 65 Espoo trails), name/area search, favourites, duplicate prevention, removal with undo, and a swipe-dismissable removal notice. A compact funnel supports city filtering and manual touch-drag, nearest, grooming and reported-condition ordering. Manual order follows the account; the selected view stays in the browser.
- **Live reports:** Validated city condition, maintenance and notice data; separate source timestamps; explicit old, missing and cached-data states. Shared cache with bounded source requests and outage handling.
- **Accounts:** Google sign-in and automatic account creation, shared account preferences, independent device sessions and push subscriptions, logout and account isolation. No email allowlist; only basic Google identity scopes are requested.
- **Interface:** Short signed-out welcome screen, ski background, compact styled trail cards, settings behind header/per-trail buttons, and a narrow desktop layout. iPhone top safe-area coverage has been confirmed; the empty-state bottom gap has a deployed fix awaiting installed iPhone verification.
- **Maps:** An in-app interactive map draws the exact linked LIPAS route when available, with an explicit location-only fallback and source attribution. Map code and tiles load on demand.
- **Morning summaries:** User-selected account-local delivery time (legacy default Helsinki), one scheduled summary per phone/calendar day, unchanged reports included, bounded push previews and durable delivery records. Actual iPhone receipt and repeat suppression have been verified.
- **Change alerts:** Independent grooming and condition switches, quiet baseline seeding, fresh-source detection, coalescing, user-configurable account-wide quiet hours in the saved account timezone, morning-summary duplicate suppression, retries and expiry. Migration 004 and the live cron worker are verified; the first naturally triggered change alert still needs an iPhone delivery check.
- **Hosting:** HTTPS deployment, private configuration/runtime storage outside the public web root, migrations 001–005, and a one-minute locked cron job. Build, frontend/PHP tests and isolated MySQL CI checks pass.

## Weather update (deployed 5 December 2026)

- **Expandable trail cards:** whole-card tapping with scroll/drag suppression; on-demand current/two-hour area weather from Open-Meteo; verified LIPAS skiing styles, lighting coverage and route length; unknown facts omitted; minimal attribution and source-time tooltips. PHP uses private, independently locked caches with bounded fallbacks and retries. Real source integration and browser interaction checks passed locally. Live source fetching and browser rendering are verified; real iPhone touch/scroll checks remain outstanding. See [architecture](architecture.md#expandable-trail-weather-and-facts).

## Next work

1. Verify the deployed Espoo coverage, iPhone empty-state background fix and user-configurable quiet hours on a real device. Track requirements and acceptance checks in the [issue log](issues.md).
2. Verify a naturally occurring city report change produces a notification on iPhone. Verify sign-in with another Google account and shared preferences across devices.
3. Complete public-service documentation: privacy information and an account-data deletion/contact process; review Google consent branding and publication configuration. Basic-identity sign-in currently qualifies for Google’s testing-mode exception; see [setup](notifications-setup.md).
4. Choose a code license before inviting reuse or contributions. The repository currently has no license grant.
5. Consider notification links that open the relevant trail or summary. Current notification clicks open the app.
6. Reassess shared-hosting throughput and map tile provision if usage grows. Large-scale capacity has not been measured.

See [deployment](deployment.md), [morning summaries](morning-notifications.md) and [change alerts](change-notifications.md) for operational setup and verification boundaries.

## Settings update (deployed 5 December 2026)

Shorter daily-message and quiet-hour help, plus account-local scheduling using the timezone of the device where a schedule is saved. Legacy schedules keep their timing until edited. Migration 005 preserves daily delivery history and supports timezone-aware uniqueness and retries. See [account timezone scheduling](morning-notifications.md#account-timezone-scheduling). This fix was reviewed separately from the trail-weather feature. Both are now deployed.

## Favourites update (deployed 6 December 2026)

PRs #3–#5 add a 15-minute frontend details cache with shared requests and background refresh, a chevron aligned with the report/missing-report row, and minimal favourites ordering/filtering controls with touch drag handles. City source points are bundled for nearest-first; personal location stays in page memory. Live release bytes and public reports/detail/account readiness endpoints are verified. The existing browser session restored two favourites and rendered the new controls and real weather. Real iPhone touch/location checks remain outstanding. Hosting cleanup is complete: two verified private rollback sets remain, obsolete copies were removed, and net reported usage fell by 32.18 MiB and 1,248 file entries. See issue 007 and the deployment guide.
