# Roadmap

Feature status and remaining product checks. Automated checks are distinguished from real-device delivery checks; installation-specific evidence is kept in the private operational record.

## Completed

- **Foundation:** React, strict TypeScript and Vite frontend; PHP backend on shared hosting; repeatable packaging and CI. No production Node server or VPS.
- **Trail management:** Helsinki/Vantaa/Espoo catalogue (219 trails, including 65 Espoo trails), name/area search, favourites, duplicate prevention, removal with undo, and a swipe-dismissable removal notice.
- **Live reports:** Validated city condition, maintenance and notice data; separate source timestamps; explicit old, missing and cached-data states. Shared cache with bounded source requests and outage handling.
- **Accounts:** Google sign-in and automatic account creation, shared account preferences, independent device sessions and push subscriptions, logout and account isolation. No email allowlist; only basic Google identity scopes are requested.
- **Interface:** Short signed-out welcome screen, ski background, compact styled trail cards, settings behind header/per-trail buttons, and a narrow desktop layout. iPhone top safe-area coverage has been confirmed; the empty-state bottom gap has a deployed fix awaiting installed iPhone verification.
- **Maps:** An in-app interactive map draws the exact linked LIPAS route when available, with an explicit location-only fallback and source attribution. Map code and tiles load on demand.
- **Morning summaries:** User-selected account-local delivery time, one scheduled summary per phone/calendar day, unchanged reports included, bounded push previews and durable delivery records. Provider acceptance and actual phone display are separate verification steps.
- **Change alerts:** Independent grooming and condition switches, quiet baseline seeding, fresh-source detection, coalescing, user-configurable account-wide quiet hours in the saved account timezone, morning-summary duplicate suppression, retries and expiry. The first naturally triggered change alert still needs an iPhone delivery check.
- **Hosting:** HTTPS deployment, private configuration/runtime storage outside the public web root, migrations 001–005, and a one-minute locked cron job. Build, frontend/PHP tests and isolated MySQL CI checks pass.

## Weather and trail details

- **Expandable trail cards:** whole-card tapping with scroll/drag suppression; on-demand current/two-hour area weather from Open-Meteo; verified LIPAS skiing styles, lighting coverage and route length; unknown facts omitted; minimal attribution and source-time tooltips. PHP uses private, independently locked caches with bounded fallbacks and retries. Real source integration and browser interaction checks passed locally. Live source fetching and browser rendering are verified; real iPhone touch/scroll checks remain outstanding. See [architecture](architecture.md#expandable-trail-weather-and-facts).

## Next work

1. Verify the deployed Espoo coverage, iPhone empty-state background fix and user-configurable quiet hours on a real device. Track requirements and acceptance checks in the [issue log](issues.md).
2. Verify a naturally occurring city report change produces a notification on iPhone. Verify sign-in with another Google account and shared preferences across devices.
3. Complete public-service documentation: privacy information and an account-data deletion/contact process; review Google consent branding and publication configuration. Review the scope-dependent Google requirements in [setup](notifications-setup.md).
4. Choose a code license before inviting reuse or contributions. The repository currently has no license grant.
5. Consider notification links that open the relevant trail or summary. Current notification clicks open the app.
6. Reassess shared-hosting throughput and map tile provision if usage grows. Large-scale capacity has not been measured.

See [deployment](deployment.md), [morning summaries](morning-notifications.md) and [change alerts](change-notifications.md) for operational setup and verification boundaries.

## Account-local schedules

Shorter daily-message and quiet-hour help, plus account-local scheduling using the timezone of the device where a schedule is saved. Legacy schedules keep their timing until edited. Migration 005 preserves daily delivery history and supports timezone-aware uniqueness and retries. See [account timezone scheduling](morning-notifications.md#account-timezone-scheduling).
