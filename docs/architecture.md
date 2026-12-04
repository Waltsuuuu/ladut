# Architecture

## Decisions

Use one repository, a React/TypeScript frontend, and a small PHP backend on the existing Hostinger hosting. Deploy under one HTTPS origin. Vite compiles the frontend to static files; Node is a development/build dependency only. Do not introduce Next.js, a persistent Node process, Docker, or a VPS.

The intended production layout is:

```text
Hostinger account (outside public_html)
  ladut-backend/       PHP source, config, dependencies, CLI jobs
  ladut-backend/storage/  Private report cache and locks
  public_html/
    index.html             Built React frontend
    assets/                Built JS/CSS
    api/                   Minimal public PHP entry points
    sw.js                  Push service worker
    manifest.webmanifest   Install manifest
```

Only public entry points and frontend assets belong in the document root. Keep database passwords, push private keys, subscriptions, and logs outside it. Repository visibility is independent of application access. Google-authenticated sessions protect account preferences and device subscriptions; public trail reports contain no account data.

## Boundaries

Feature boundaries: `src/features/trails/` owns the catalogue, browser preferences, live-report client validation and report UI. `usePreferences` validates stored choices without writing on initial mount. Unknown catalogue IDs and duplicate favourites are dropped on load. `useTrailReports` fetches the same-origin PHP endpoint every five minutes and on manual refresh when favourites exist. The response includes all city trails, so adding a favourite does not trigger a separate source request or send that preference to the server. Google account sign-in and shared preferences are deployed with migration 002 and private OAuth configuration. Google remains External / Testing, with only `openid email` requested. Google’s basic-identity exception permits users outside the test list; production sign-in is verified, while a second-account smoke test remains outstanding. iPhone Google sign-in, a test push and a scheduled morning notification have been verified. Morning delivery runs from the private CLI every minute with migration 003; change alerts use a second durable outbox in migration 004. The per-trail pause flag retains individual choices; morning inclusion is independent from event alerts, with a shared local delivery time.

- **Frontend:** renders reports, favourites, notification preferences, source timestamps, and stale/error states. It never needs a source API secret, database password, or push private key.
- **Source adapter (implemented):** fixed Service Map HTTPS endpoint for service 191 and Helsinki/Vantaa/Espoo, including observations. Separate exact `ski_trail_condition`, `ski_trail_maintenance` and `notice` properties, choose the latest per property independently, and preserve UTC source timestamps including microseconds. Validate responses before replacing the cache. Use sanitized public fixtures and attribution under CC BY 4.0.
  Espoo support was verified locally on 2026-12-03 against the live Service Map feed: 219 total units, including 65 Espoo trails, with condition and maintenance observations on 63 of them. The updated PHP source client mapped the complete single-page response within existing limits. Oittaa (81088) had a valid location and a linked LIPAS route. Existing Helsinki/Vantaa IDs were retained. Deployment was verified on 2026-12-04: the public API returned 219 reports and the live picker showed 65 Espoo trails. Real-device push delivery for Espoo remains unverified.

- **Storage:** report storage uses an ignored private file cache, atomic writes and a non-blocking refresh lock. Source fetch TTL is five minutes, outage retry backoff is one minute, and fallback is capped at 24 hours. Account storage uses database-backed preferences and subscriptions behind a hashed device-token cookie. Durable morning and change-alert outboxes store delivery state; the public report endpoint never receives personal preferences.
- **Notifications:** Web Push from PHP using a maintained library, with verified Hostinger PHP support. Store device subscriptions server-side; remove expired subscriptions based on push-service responses.
- **Scheduler:** PHP CLI invoked by Hostinger cron. The scheduler fetches data while the app is closed; do not rely on an iPhone background timer.

## Minimal interface

Signed-out users see a sunny ski-trail photograph, the short headline “Viimeisimmät latutiedot. Helposti.”, and Google sign-in. The existing app icon also serves as the site favicon. Account lookup completes before any saved trail cards are shown. Existing local preferences and the server-side account restoration flow remain intact.

The dashboard uses the same ski photograph as a fixed viewport background, with a dark overlay behind white header labels and opaque trail cards for readable reports. It contains the home-screen icon and Ladut wordmark, an account settings button, a trail picker, and saved trail cards. Each card shows municipality, name, source condition and report time, plus maintenance when available. Completed maintenance is labelled “Huollettu” only for the explicit `maintenance_finished` source value. A Kartta button opens the in-app map described below.

When device notifications are off, a card beneath the header explains trail updates and the daily summary and directs users to the settings gear. The card can be dismissed with its X button, Escape while focused, or a horizontal swipe in either direction. Dismissal is saved per device for the current browser session, including reloads; vertical scrolling and short/cancelled drags do not dismiss it. The card shares its swipe handling with the trail-removal notice. Its button opens the same settings dialog. The dashboard and device panel share notification state: enabled requires the server's subscription flag, granted browser permission and a local push subscription. The check refreshes when the page becomes visible or focused, and successful subscription changes update both views. Unknown lookup results do not show an off-state reminder. iPhone Safari includes home-screen installation guidance; unsupported browsers get an explicit compatibility message. This UI was deployed on 2026-12-04; it does not establish real-device delivery.

A per-trail gear opens a native modal for notification pause, morning inclusion and removal. Removal retains undo in a notice that can be swiped horizontally away or dismissed with its close button (Escape also works while focused). Vertical scrolling is preserved, and dismissing the notice does not undo the removal. Independent grooming and condition-change switches retain the existing saved flags. Global settings hold the morning time, account-wide change-alert quiet hours, device notification controls, sign-out and source attribution. The home cards are the only status view; there is no separate morning-summary history. Native dialogs support Escape, close buttons, modal focus and background isolation.

Local review uses an ignored loopback-only server in `output/ui-review/` with clearly labelled example data. It is not part of the production build or authentication system. Browser checks cover adding/searching, toggles, removal/undo, time selection, signed-out UI, and 320/390/900px layouts. The frontend update was deployed on 2026-12-03.

### Responsive layout and safe areas

The UI caps both welcome and dashboard layouts at 26rem, centered on wider screens. The fixed dashboard photograph is confined to the same column, and desktop typography and card spacing match the mobile layout. Dialogs share the same width limit.

The viewport opts into `viewport-fit=cover`, and the installed iOS web app uses `apple-mobile-web-app-status-bar-style=black-translucent`. Backgrounds can extend behind the status area while header and control padding respect `env(safe-area-inset-*)`. This follows [WebKit’s safe-area guidance](https://webkit.org/blog/7929/designing-websites-for-iphone-x/) and [Apple’s status-bar documentation](https://developer.apple.com/library/archive/documentation/AppleApplications/Reference/SafariHTMLRef/Articles/MetaTags.html). The deployed top safe-area coverage has been confirmed on iPhone. The fix deployed on 2026-12-04 for the empty-state bottom gap uses `100dvh` shell height, a fixed image layer covering at least `100lvh`, and an image on the mobile root canvas for overscroll. Empty and populated layouts passed 375×667, 390×844, 430×932 and 900×900 Chrome viewport checks, including scrolling and height expansion. Installed iPhone safe areas and native overscroll remain unverified; see the [issue log](issues.md).

## Compact cards and in-app maps

The compact card keeps location, name, condition, report/grooming dates and the old-report warning, and replaces the external map link with a “Kartta” button beside the condition. A native dialog contains an interactive Leaflet map, loaded only when opened. Maps and compact cards are deployed.

Map metadata is fetched on demand from the public Service Map API using the selected catalogue ID, with cookies omitted. The city location and exact `lipas` identifier are validated before requesting that linked site from LIPAS API v2. Both APIs support browser CORS; no proxy, API key or additional PHP endpoint is needed. Successful metadata is cached in memory for 30 minutes. Public requests have a 15-second deadline and abort on dialog close. The map only requests basemap tiles while displayed.

Only validated LineString/MultiLineString features for the exact linked LIPAS site are drawn. Altitude is ignored, separate segments are preserved, retired sites are not drawn, and coordinate/vertex limits reject malformed geometry. A missing route or LIPAS failure produces a clearly labelled location marker instead of an invented route. City lookup failures offer retry. Route geometry does not describe the current groomed extent or segment-level conditions; condition reports still refer to the city’s trail unit as a whole.

Basemap tiles use OpenStreetMap’s standard service with visible attribution and normal browser caching/referrer behaviour. There is no bulk download, offline caching or tile proxy. The provider is configurable in `TrailMap.tsx` and must be reconsidered if usage grows beyond modest interactive traffic. City and LIPAS sources are attributed with CC BY 4.0. Map requests contact these public providers directly; application credentials are not sent.

References: [Leaflet 1.9.4](https://leafletjs.com/reference-1.9.4.html), [LIPAS API v2 data model](https://github.com/lipas-liikuntapaikat/lipas/blob/master/docs/api-v2.md), [LIPAS data terms](https://www.jyu.fi/fi/liikunta/yhteistyo/lipas-liikunnan-paikkatietojarjestelma/avoimet-rajapinnat-ja-ladattavat-lipas-aineistot), [OSM tile usage policy](https://operations.osmfoundation.org/policies/tiles/).

## Expandable trail weather and facts

Deployed on 5 December 2026. The existing compact summary, warnings and map button stay visible. A short primary-pointer tap anywhere on a card toggles the area above the report timestamp. Map/settings buttons, links and notice controls act independently. The trail-name button exposes `aria-expanded` and a controlled region for keyboard/assistive-technology access. No pointer capture or touch-event cancellation is used: movement beyond eight CSS pixels, pointer cancellation, multiple touches, a scroll event or a hold beyond 600 ms invalidates a tap. Taps during the first 200 ms after scrolling are ignored. Real iPhone touch/scroll validation remains outstanding.

The expansion mounts `TrailDetailsPanel` on demand. `useTrailDetails` requests `GET /api/trail-details.php?id=<catalogue ID>`, cancels on close, and refreshes every 15 minutes while expanded and on return to the foreground. Exact weather UTC instants are formatted in `Europe/Helsinki`. The strip shows the current model estimate and four upcoming slots at two elapsed-hour intervals, starting at the next even Helsinki hour; it can cross midnight with “huomenna” labels. Unix timestamps avoid ambiguous DST offsets. Missing individual values and unknown trail facts are omitted. The card contains no sample data, inferred grooming, weather-derived trail condition or invented lighting schedules.

The public PHP endpoint accepts only known catalogue IDs, never caller-provided coordinates, upstream URLs or cache paths. `TrailDetails` fetches the exact Service Map unit and follows only its numeric LIPAS identifier. LIPAS type 4402 and the linked ID must match. Boolean `ski-track-traditional?`/`ski-track-freestyle?` values supply the skiing styles; `route-length-km` and `lit-route-length-km` supply length and lighting coverage. Missing lighting data is unknown; explicit zero means unlit, full matching distance means lit, and shorter illuminated distance is shown as a partial coverage. Conflicting lengths are omitted. LIPAS `event-date` is distinct from the fetch time, including normalization of its nanosecond precision. Empty LIPAS properties, such as those currently returned for Oittaa 81088, produce no invented facts. No lighting operating hours were available in the verified fields.

Weather requests use the city trail coordinates rounded to 0.01° for shared area forecasts. The fixed Open-Meteo Forecast API requests Celsius `temperature_2m`, WMO `weather_code` and `is_day` for current/hourly values, two forecast days, `timeformat=unixtime` and `timezone=Europe/Helsinki`. “Nyt” is a weather-model estimate, not an on-trail station measurement. Weather symbols have Finnish accessible labels and distinguish rain, freezing rain, snowfall, fog, storm and day/night clear skies. Temperatures are rounded for display. No user identity, browser position or private preferences are sent to upstream providers; the browser contacts the same-origin API.

`JsonSourceCache` uses private `storage/details/` subdirectories, atomic writes, non-blocking refresh locks and a 60-second failure backoff. Unit/LIPAS metadata refresh after 24 hours with a seven-day fallback; weather refreshes after 15 minutes with a one-hour fallback. Separate caches preserve successful weather during a LIPAS outage and metadata during a weather outage (the city location is needed first). A failed refresh never retimestamps cached data. Requests have a two-second connect/six-second total timeout, a 2 MB response ceiling, HTTPS-only fixed hosts and no redirects. The frontend caps the request at 25 seconds, warns on weather fallbacks/old model times, and removes weather older than one hour. Retained metadata from a failed refresh has a visible cached-data warning. New cache data is validated before replacement. Cache paths and JSON remain outside the public document root; no database migration, new secret, background job or production Node process is needed.

The only routine attribution text is an adjacent Open-Meteo link and a small LIPAS/CC BY 4.0 credit as applicable, with a formatting notice. Full report timestamps stay visible; weather/fact source times are available on time elements and provider-link tooltips. Open-Meteo's free API is for non-commercial usage with provider rate limits; shared caching suits the current personal app. Review terms and request volume before adding advertising, subscriptions or substantially expanding usage.

Verified locally on 4 December 2026: real PHP endpoint returned current/hourly model data and LIPAS classic/skating, 3 km length and 3 km illuminated distance for Paloheinä unit 54009. Public fixtures and regression tests cover mappings, unknown/false distinctions, invalid IDs/units, midnight/DST selection, failure backoff, cache expiry, concurrent refresh suppression and tap-versus-scroll decisions. Browser checks use production React components in an ignored local preview without changing accounts. Live source fetching and the installed browser interface were verified after deployment on 5 December 2026; actual iPhone gesture behaviour remains unverified.

References: [Open-Meteo Forecast API](https://open-meteo.com/en/docs), [weather data licence and attribution](https://open-meteo.com/en/licence), [service terms and limits](https://open-meteo.com/en/terms), [LIPAS API v2 data model](https://github.com/lipas-liikuntapaikat/lipas/blob/master/docs/api-v2.md) and its `/v2/sports-site-categories` property definitions.

## Report presentation

Source report time, maintenance time, fetch time and response serve time are distinct. A successful fetch does not make an old observation current. The UI flags condition reports older than 48 hours, past their explicit expiration, or dated more than five minutes into the future. Old reports have a prominent amber warning with elapsed age in hours or days and a reminder that conditions may have changed. The card update groups the condition badge and maintenance age in a vertical stack on the left, with the Kartta button stretching to match the stack’s top and bottom edges on the right. Maintenance uses readable text with Finnish elapsed minutes, hours or days (whole units rounded down; under a minute is labelled explicitly). It uses the maintenance source timestamp, with its exact Helsinki date/time retained in the time element’s tooltip. Ages update once a minute and when the page becomes visible; elapsed time remains correct across DST. Future maintenance timestamps beyond the existing five-minute tolerance show a future-time warning. Non-completed maintenance retains its source label. The full condition-report timestamp stays at the bottom of the card, below any source notice. This display update passed local example-data checks and was verified on the live dashboard after deployment on 2026-12-04. Old or fallback conditions receive neutral styling while retaining the source label and date. The 48-hour threshold is an app warning, not a city rule or inferred change to physical conditions. Unknown/missing reports are never green. Notice text is rendered as React text, not HTML.

## Morning summaries and change alerts

A private one-minute Hostinger cron runs both workers under one file lock and a shared 45-second work budget. Each phone gets at most one morning summary per account-local calendar date, including unchanged conditions. Change detection tracks per-phone/trail/kind baselines and source fingerprints; newly enabled subscriptions seed quietly. Source fetch times never count as report changes.

The change worker uses fresh reports only, coalesces pending events per trail, respects per-kind opt-outs and account-wide quiet hours in the saved timezone (default 22:00–07:00; Helsinki for legacy preferences), and suppresses reports already covered by that phone’s morning summary. Morning summaries keep their chosen delivery time even during quiet hours. Existing version-1 preference JSON without `quietStart`/`quietEnd` receives the defaults on read; saving persists the fields without a schema migration. Both outboxes have leases, bounded retries, expiry and conditional endpoint cleanup. Provider acceptance and actual iPhone display are separate outcomes.

See [morning delivery](morning-notifications.md) and [change alerts](change-notifications.md) for precise behaviour, activation and tests.

## iPhone requirements

iOS 16.4+ supports Web Push for home-screen web apps. Installation, HTTPS, a service worker, and permission requested from a user action are required. The app does not need to be open to receive a push. Test on a real iPhone; Focus modes, permissions, and connectivity affect delivery.

- [Apple/WebKit: iOS Web Push](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)
- [PHP Web Push library](https://github.com/web-push-libs/web-push-php)
- [City source application](https://github.com/City-of-Helsinki/outdoors-sports-map)

## Accounts and device sessions

See [Google and notification setup](notifications-setup.md) for authentication and test-push boundaries. Accounts are keyed by Google's verified `sub`, with email used only for display. Everyone with a Google account can create a Ladut account; no Google API access beyond basic identity is requested. Account trail preferences are shared across signed-in devices and restored on load. Each device has an independent session and subscription; logout revokes only that device.

The PHP authorization-code flow uses short-lived browser-bound state, nonce and S256 PKCE, with Google's authentication library for token exchange and signature verification. JWT audience, issuer, expiration, nonce and verified email are required. No Google access/refresh tokens are saved. The app's random token is an HttpOnly/Secure/SameSite=Lax cookie, with only its hash stored in MySQL. The callback needs Lax on the top-level return from Google; API writes retain exact-Origin and JSON checks. Historical anonymous devices and one-time codes cannot authenticate through the new release.

Local dirty drafts retry after reconnect only for the same device session. Writes are serialized within one app instance; concurrent account edits use last-write-wins. VAPID keys and database/Google config stay outside the public directory and release archives. A signed-in request may only change or test its own phone subscription. Attempt limits and push-host allowlists protect outbound requests. Push-service acceptance remains distinct from observed iPhone delivery.

## Account schedule timezone

Schedule preferences include a validated `timeZone` alongside the three wall-clock times. Saving a schedule adopts the editing device’s named zone; restoring an account or opening settings does not change it. Legacy records retain `Europe/Helsinki`. `MorningSummary` supplies account-local dates and actual UTC day boundaries; each device’s queue expires independently. Migration 005 preserves existing delivery rows while adding the timezone to daily uniqueness. Sent-in-day checks suppress duplicates across timezone edits without losing the next day’s summary. `TrailChanges` uses the saved zone for quiet-hour transition boundaries and push TTL; morning coverage queries use sent timestamps inside the same local day. Source-report timestamps retain Finnish time. See [the scheduling guide](morning-notifications.md#account-timezone-scheduling) for release and verification details.
