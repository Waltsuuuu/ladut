# Architecture

## Decisions

Use one repository, a React/TypeScript frontend, and a small PHP backend on the existing Hostinger hosting. Deploy under one HTTPS origin. Vite compiles the frontend to static files; Node is a development/build dependency only. Do not introduce Next.js, a persistent Node process, Docker, or a VPS.

The intended production layout is:

```text
Hostinger account (outside public_html)
  antin-ladut/server/       PHP source, config, dependencies, CLI jobs
  antin-ladut/server/storage/  Private report cache and locks
  public_html/
    index.html             Built React frontend
    assets/                Built JS/CSS
    api/                   Minimal public PHP entry points
    sw.js                  Future push service worker
    manifest.webmanifest   Future install manifest
```

Only public entry points and frontend assets belong in the document root. Keep database passwords, push private keys, subscriptions, and logs outside it. A private GitHub repository does not make the deployed app private; an authenticated access mechanism must be implemented before storing personal subscriptions on a reachable deployment.

## Boundaries

Current milestone: `src/features/trails/` owns the catalogue, browser preferences, live-report client validation and report UI. `usePreferences` validates stored choices without writing on initial mount. Unknown catalogue IDs and duplicate favourites are dropped on load. `useTrailReports` fetches the same-origin PHP endpoint every five minutes and on manual refresh when favourites exist. The response includes all city trails, so adding a favourite does not trigger a separate source request or send that preference to the server. Google account sign-in and shared preferences are deployed with migration 002 and private OAuth configuration. Google remains External / Testing, with only `openid email` requested. Google’s basic-identity exception permits users outside the test list; the owner’s sign-in is verified, while a second-account smoke test remains outstanding. The owner has confirmed iPhone Google sign-in, a test push and a scheduled morning notification. Morning delivery runs from the private CLI every minute with migration 003; change alerts remain future work. The per-trail pause flag retains individual choices; morning inclusion is independent from event alerts, with a shared local delivery time.

- **Frontend:** renders reports, favourites, notification preferences, source timestamps, and stale/error states. It never needs a source API secret, database password, or push private key.
- **Source adapter (implemented):** fixed Service Map HTTPS endpoint for service 191 and Helsinki/Vantaa, including observations. Separate exact `ski_trail_condition`, `ski_trail_maintenance` and `notice` properties, choose the latest per property independently, and preserve UTC source timestamps including microseconds. Validate responses before replacing the cache. Use sanitized public fixtures and attribution under CC BY 4.0.
- **Storage:** the read-only milestone uses an ignored private file cache, atomic writes and a non-blocking refresh lock. Source fetch TTL is five minutes, outage retry backoff is one minute, and fallback is capped at 24 hours. The device milestone adds database-backed personal preferences and subscriptions behind a hashed device-token cookie. A durable notification outbox remains future work; the public report endpoint never receives personal preferences.
- **Notifications:** Web Push from PHP using a maintained library, after checking Hostinger's PHP version/extensions. Store device subscriptions server-side; remove expired subscriptions based on push-service responses.
- **Scheduler:** PHP CLI invoked by Hostinger cron. The scheduler fetches data while the app is closed; do not rely on an iPhone background timer.

## Minimal interface

Signed-out users see a sunny ski-trail photograph, the short headline “Viimeisimmät latutiedot. Helposti.”, and Google sign-in. The existing app icon also serves as the site favicon. Account lookup completes before any saved trail cards are shown. Existing local preferences and the server-side account restoration flow remain intact.

The dashboard uses the same ski photograph as a fixed viewport background, with a dark overlay behind white header labels and opaque trail cards for readable reports. It contains the home-screen icon and Ladut wordmark, an account settings button, a trail picker, and saved trail cards. Each card shows municipality, name, source condition and report time, plus maintenance when available. Completed maintenance is labelled “Huollettu” only for the explicit `maintenance_finished` source value. Links use `https://servicemap.hel.fi/fi/unit/:id`; the Hakunila detail page was verified in the browser.

A per-trail gear opens a native modal for notification pause, morning inclusion and removal. Removal retains undo. Unimplemented maintenance/condition alerts are described as upcoming rather than offered as working controls; their existing saved flags are preserved. Global settings hold the morning time, device notification controls, sign-out and source attribution. The home cards are the only status view; there is no separate morning-summary history. Native dialogs support Escape, close buttons, modal focus and background isolation.

Local review uses an ignored loopback-only server in `output/ui-review/` with clearly labelled example data. It is not part of the production build or authentication system. Browser checks cover adding/searching, toggles, removal/undo, time selection, signed-out UI, and 320/390/900px layouts. The owner approved this frontend update for Hostinger deployment on 2026-12-03.

## Report presentation

Source report time, maintenance time, fetch time and response serve time are distinct. A successful fetch does not make an old observation current. The UI flags condition reports older than 48 hours, past their explicit expiration, or dated more than five minutes into the future. Old reports have a prominent amber warning with elapsed age in hours or days and a reminder that conditions may have changed. Maintenance retains its separate source timestamp without a repeated relative-age label. Old or fallback conditions receive neutral styling while retaining the source label and date. The 48-hour threshold is an app warning, not a city rule or inferred change to physical conditions. Unknown/missing reports are never green. Notice text is rendered as React text, not HTML.

## Morning summaries and change alerts

The morning scheduler runs every minute from Hostinger cron and evaluates due time in `Europe/Helsinki`. It sends the first eligible summary at/after the chosen local time. No source fetch is made when there is no eligible pending work. See [morning delivery](morning-notifications.md) for the deployed behaviour and verification.

Morning deliveries use a unique phone ID + Helsinki calendar date key in a durable private outbox. Use source event identity or meaningful report changes for change alerts. Fetch timestamps alone must not trigger alerts. A new maintenance timestamp can be meaningful even if the condition label is unchanged.

Use a non-overlapping job lock, a durable outbox, bounded retries and retry backoff. Preserve pending deliveries after transient errors. Push delivery is best effort; exact display time and exactly-once display cannot be guaranteed. Define how quiet hours defer or consolidate change alerts, and avoid sending the same event both in the morning summary and a separate alert.

Summaries should still be generated if conditions are unchanged. If fetching fails, explicitly label cached source information as stale/unavailable instead of reporting it as fresh. Keep notification payloads concise. Full summaries remain stored privately for delivery records; the minimal UI shows current trail cards rather than a duplicate summary view.

## iPhone requirements

iOS 16.4+ supports Web Push for home-screen web apps. Installation, HTTPS, a service worker, and permission requested from a user action are required. The app does not need to be open to receive a push. Test on a real iPhone; Focus modes, permissions, and connectivity affect delivery.

- [Apple/WebKit: iOS Web Push](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)
- [PHP Web Push library](https://github.com/web-push-libs/web-push-php)
- [City source application](https://github.com/City-of-Helsinki/outdoors-sports-map)

## Device milestone

See [Google and notification setup](notifications-setup.md) for authentication and test-push boundaries. Accounts are keyed by Google's verified `sub`, with email used only for display. Everyone with a Google account can create a Ladut account; no Google API access beyond basic identity is requested. Account trail preferences are shared across signed-in devices and restored on load. Each device has an independent session and subscription; logout revokes only that device.

The PHP authorization-code flow uses short-lived browser-bound state, nonce and S256 PKCE, with Google's authentication library for token exchange and signature verification. JWT audience, issuer, expiration, nonce and verified email are required. No Google access/refresh tokens are saved. The app's random token is an HttpOnly/Secure/SameSite=Lax cookie, with only its hash stored in MySQL. The callback needs Lax on the top-level return from Google; API writes retain exact-Origin and JSON checks. Historical anonymous devices and one-time codes cannot authenticate through the new release.

Local dirty drafts retry after reconnect only for the same device session. Writes are serialized within one app instance; concurrent account edits use last-write-wins. VAPID keys and database/Google config stay outside the public directory and release archives. A signed-in request may only change or test its own phone subscription. Attempt limits and push-host allowlists protect outbound requests. Push-service acceptance remains distinct from observed iPhone delivery.
