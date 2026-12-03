# Roadmap

Status as of 3 December 2026. Existing features are deployed at [ladut.wheino.com](https://ladut.wheino.com/); local additions awaiting deployment are marked below. Automated checks are distinguished from real-device delivery checks.

## Completed

- **Foundation:** React, strict TypeScript and Vite frontend; PHP backend on shared hosting; repeatable packaging and CI. No production Node server or VPS.
- **Trail management:** Helsinki/Vantaa/Espoo catalogue (Espoo implemented locally; deployment pending), name/area search, favourites, duplicate prevention, removal with undo, and a swipe-dismissable removal notice.
- **Live reports:** Validated city condition, maintenance and notice data; separate source timestamps; explicit old, missing and cached-data states. Shared cache with bounded source requests and outage handling.
- **Accounts:** Google sign-in and automatic account creation, shared account preferences, independent device sessions and push subscriptions, logout and account isolation. No email allowlist; only basic Google identity scopes are requested.
- **Interface:** Short signed-out welcome screen, ski background, compact styled trail cards, settings behind header/per-trail buttons, and a narrow desktop layout. iPhone top safe-area coverage has been confirmed; the empty-state bottom gap has a local fix awaiting installed iPhone verification.
- **Maps:** An in-app interactive map draws the exact linked LIPAS route when available, with an explicit location-only fallback and source attribution. Map code and tiles load on demand.
- **Morning summaries:** User-selected Helsinki delivery time, one scheduled summary per phone/calendar day, unchanged reports included, bounded push previews and durable delivery records. Actual iPhone receipt and repeat suppression have been verified.
- **Change alerts:** Independent grooming and condition switches, quiet baseline seeding, fresh-source detection, coalescing, account-wide quiet hours in Helsinki time (custom hours implemented locally; deployment pending), morning-summary duplicate suppression, retries and expiry. Migration 004 and the live cron worker are verified; the first naturally triggered change alert still needs an iPhone delivery check.
- **Hosting:** HTTPS deployment, private configuration/runtime storage outside the public web root, migrations 001–004, and a one-minute locked cron job. Build, frontend/PHP tests and isolated MySQL CI checks pass.

## Next work

1. Deploy and verify Espoo coverage, the iPhone empty-state background fix and user-configurable quiet hours on a real device. Track requirements and acceptance checks in the [issue log](issues.md).
2. Verify a naturally occurring city report change produces a notification on iPhone. Verify sign-in with another Google account and shared preferences across devices.
3. Complete public-service documentation: privacy information and an account-data deletion/contact process; review Google consent branding and publication configuration. Basic-identity sign-in currently qualifies for Google’s testing-mode exception; see [setup](notifications-setup.md).
4. Choose a code license before inviting reuse or contributions. The repository currently has no license grant.
5. Consider notification links that open the relevant trail or summary. Current notification clicks open the app.
6. Reassess shared-hosting throughput and map tile provision if usage grows. Large-scale capacity has not been measured.

See [deployment](deployment.md), [morning summaries](morning-notifications.md) and [change alerts](change-notifications.md) for operational setup and verification boundaries.
