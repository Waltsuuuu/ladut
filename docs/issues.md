# Issue log

Items recorded for later work. Recording an issue does not change the app or deploy a fix.

## 001 — Fill the full iPhone screen with the background image

- **Status:** Deployed 4 December 2026 — installed iPhone verification pending
- **Reported:** 3 December 2026
- **Observed:** The image now reaches the top of the iPhone screen, but a green bar remains at the bottom when no favourite trails have been added. With trails added, the background looks correct.
- **Expected:** The ski image fills typical phone screens from top to bottom, including the empty state and bottom safe area. Scrolling should not reveal the solid green background. Preserve the working coverage at the top.
- **Acceptance:** Check empty and populated home views on iPhone 13 and typical shorter/taller phone viewports, including scrolling and overscroll. No green gap should appear below the image.

- **Implementation and checks:** Shells now use the dynamic viewport height; the fixed dashboard image covers at least the large viewport, and the mobile page canvas also paints the image during overscroll. Checked empty and populated views at 375×667, 390×844 (iPhone 13 dimensions), 430×932 and 900×900 in headless Chrome, including bottom scroll and viewport expansion. Screenshots showed no bottom gap; build and formatting checks passed. Desktop emulation cannot verify installed Safari safe areas or native rubber-band overscroll; confirm those on an iPhone before closing this issue.

## 002 — Let users choose their quiet hours

- **Status:** Deployed 4 December 2026 — real-device delivery verification pending
- **Reported:** 3 December 2026
- **Previous behaviour:** Change notifications use fixed quiet hours of 22:00–07:00 Finnish time.
- **Expected:** Users can choose and save their own quiet-hour start and end times in settings instead of being restricted to the fixed schedule.
- **Acceptance:** The scheduler and retries respect each user's saved hours in `Europe/Helsinki`, including overnight ranges and daylight saving transitions. Keep the existing morning-summary schedule working, and make its relationship to quiet hours clear in settings.

- **Implementation and checks:** Added account-wide start/end settings with 22:00–07:00 defaults for existing preferences; equal times disable quiet hours. The change worker rechecks saved hours before sending, defers without spending retry attempts, and caps provider TTL at the next quiet start. Morning summaries keep their selected time. Daytime/overnight ranges, account isolation and restoration, edits during pending work, retry preservation, DST transitions and morning independence pass automated tests. No SQL migration is required. A local browser check confirmed custom quiet hours save and survive reload, and the settings explain the independent morning schedule. Build, formatting, frontend, PHP syntax, mapper/cache, authentication, device, morning and change-alert checks passed. Custom-hour delivery on a real phone is not yet verified.

## 003 — Add Espoo trails and other coverage available with the same effort

- **Status:** Deployed 4 December 2026 — real-device delivery verification pending
- **Reported:** 3 December 2026
- **Expected:** Users can find and save Espoo trails and use the same condition reports, grooming times, maps and notification choices as for Helsinki and Vantaa. Include other Finnish cities, or nationwide coverage, in the same change only if reliable update data can be added with comparable effort.
- **Initial code findings:** Both `scripts/update-trail-catalogue.mjs` and `server/src/SourceClient.php` restrict Service Map service 191 to Helsinki/Vantaa. The catalogue script also validates those municipalities explicitly. `src/features/trails/model.ts`, `catalogue.ts` and `TrailPicker.tsx` hard-code the two cities in types, validation, labels and filters. `server/src/ReportMapper.php` already maps observations independently of municipality, but requires a complete single-page response. Source requests currently have an eight-second timeout and a 2 MB response limit. Maps use Service Map unit IDs and optional linked LIPAS routes; route availability must be checked for added trails.
- **Initial feasibility:** [Espoo's official trail page](https://www.espoo.fi/fi/liikunta-ja-luonto/liikunta-ja-ulkoilureitit/hiihtoladut) directs users to Ulkoliikunta.fi for current trail conditions. The [city-maintained Outdoor Exercise Map repository](https://github.com/City-of-Helsinki/outdoors-sports-map#readme) lists Helsinki, Espoo, Vantaa and Kirkkonummi. Espoo therefore looks like a small extension of the existing integration; Kirkkonummi is a candidate for the same change. This is a feasibility indication, not verification of the API's current observation coverage. A direct API check could not complete during planning because the host could not be resolved. Nationwide or other major-city update coverage has not been established.
- **Implementation:** Added Espoo only, following the requested priority. The refreshed catalogue contains 219 trails (65 Espoo, 49 Helsinki, 105 Vantaa), retaining every previous trail ID. On 3 December 2026, the actual PHP source client successfully mapped the combined feed within its existing limits; 63 Espoo units had condition and maintenance observations. Oittaa unit 81088 also passed location and linked LIPAS route parsing. These checks verify source compatibility, not notification delivery on a phone. Wider coverage remains deferred. Frontend build, formatting, frontend tests, PHP mapper/cache tests, and device/morning/change scheduler suites passed.
- **Scope decision before implementation:** Inspect service 191 catalogue and observation responses for Espoo, Kirkkonummi and any other municipalities offered by the same feed. Confirm usable condition/grooming observations, original timestamps, stable IDs, attribution and request limits. Include additional cities only when they use the existing report contract and remain within a small, reviewable change. If other major cities or nationwide coverage need separate providers, authentication, scraping, different report mapping or substantial pagination/performance work, record a separate follow-up rather than expanding this issue. A national route catalogue alone is not evidence of condition updates.
- **Acceptance:** Espoo trails are searchable by name and municipality, can be saved and restored across devices, and retain separate source condition/grooming timestamps, stale/missing-report warnings and map fallbacks. Existing Helsinki/Vantaa favourites and notification delivery remain intact. Newly covered trails work with daily summaries and change alerts without duplicate notifications. Refresh the catalogue and update coverage/attribution documentation only for verified municipalities; do not imply that every trail has recent reports or that nationwide updates are supported. Add meaningful mapping/validation regression tests, verify complete source retrieval within hosting limits, and run the relevant frontend/backend checks, including `npm run build` and `npm run format:check`, when implementing.

Use the [deployment verification procedure](deployment.md#verification) for integration checks. Keep account-specific results and production inventories in the private operational record.

## 004 — Reuse weather details when reopening a trail card

- **Status:** Implemented — installed iPhone verification pending
- **Reported:** 5 December 2026
- **Observed:** Reopening a favourite card briefly shows loading. Code inspection confirms that closing unmounts the details panel, so reopening starts another request to the app's detail API. The backend already caches upstream data; this does not mean every tap requests Open-Meteo again.
- **Expected:** Cache successful details per trail in the frontend so reopening promptly shows available data without a loading flash. Share in-flight requests, refresh expired data in the background, and retain source timestamps and stale-data warnings. Keep retries available after errors and ensure cached forecasts advance correctly as time passes.
- **Acceptance:** Repeated close/open actions within the freshness window reuse data without another request or loading flash. Expired data refreshes without blanking usable content. Trail data stays isolated by ID; visibility changes do not cause unnecessary fresh-cache requests. Choose and document a bounded freshness window during implementation.

- **Implementation:** Added a per-trail frontend memory cache with a 15-minute freshness window, shared in-flight requests and background refresh without clearing usable data. Closing a panel no longer aborts a shared request. Fresh-cache foreground checks skip requests; errors remain retryable. Source timestamps, stale-data warnings and clock-based forecast selection are preserved.
- **Checks:** Build, formatting and all 59 frontend tests passed, including five new cache tests. A local headless Chrome check with clearly labelled sample data verified fresh reopen/foreground reuse, in-flight close/reopen, trail isolation, background refresh without blanking, failure warnings, retry and advancing forecast slots. This is not a production or iPhone delivery check.

## 005 — Align the card expansion indicator with the report line

- **Status:** Implemented — installed iPhone verification pending
- **Reported:** 5 December 2026
- **Expected:** Move the clickable/expandable card indicator to the far right of the bottom report row, aligned with the `Raportti:` text. Preserve whole-card opening/closing and scroll protection.
- **Acceptance:** Check collapsed and expanded cards, long/wrapped report text, and especially `Lähteessä ei ole kuntoraporttia tälle ladulle`. Keep the indicator aligned with that bottom row even when no report timestamp exists; no overlap, awkward floating icon or extra clutter. Preserve accessible expansion state and keyboard operation.

- **Implementation:** The chevron now participates in the bottom report row layout instead of using absolute positioning. When there is no condition report, the existing missing/loading/unavailable message occupies that row without a duplicate message. The title still provides the keyboard-accessible expansion button; whole-card taps and drag/scroll protection are unchanged.
- **Checks:** Build, formatting and all 59 frontend tests passed. Local headless Chrome checks at 320, 390, 430 and 900 pixels verified collapsed/expanded alignment for timestamp and wrapped missing-report rows (including enlarged timestamp text), keyboard Enter/Space activation, chevron taps, drag protection and independent settings controls. Installed iPhone touch/scroll behaviour remains unverified.

## 006 — Add a compact favourites filter and ordering control

- **Status:** Implemented — real-device verification pending
- **Reported:** 5 December 2026
- **Expected:** Add a funnel icon next to refresh for filtering or organizing the user's chosen trails. Keep the main view focused on essential ski information at a glance.
- **Initial scope:** Manual ordering and nearest-first ordering. Consider only useful additional choices: recently groomed first, best reported condition first, and filters for skiing style or lighting. These additional choices are candidates to assess when designing the control, not a requirement to include every option.
- **Acceptance:** Make the selected ordering clear, preserve the user's manual order when switching modes, and persist the choice. Request location only when nearest-first is selected; handle denial/unavailability without blocking the list. Clearly handle unknown location, missing reports and stale conditions instead of implying accuracy. Keep the control compact and accessible, with a clear way to reset filters; filtering must not remove favourites or change notification selections.

- **Implementation:** Added a minimal funnel dialog beside refresh, manual touch-drag and up/down ordering, nearest-first, recent completed grooming and best current reported condition, plus a city filter and reset. Manual order uses existing account preference sync; the selected order/city view is stored separately in this browser, scoped to the signed-in device. View changes never change favourites or notification choices. Verified public Service Map points for all 219 existing trails on 6 December 2026; the catalogue updater now maintains that bundled location file. Nearest selection alone requests browser location, retained only in page memory for ten minutes; restored nearest views wait for an explicit location action. Missing, denied, unavailable or expired user location keeps the manual order. Distances are approximate straight-line distances to catalogue points, with accuracy shown. Old, future, expired and unknown report values sort last; report-fetch failure retains manual order. Skiing-style and lighting filters remain deferred because those details load per card.
- **Checks:** Build, formatting and all 70 frontend tests passed, including eleven ordering/location/data/drag tests. Local headless Chrome checked manual-order persistence, mode switching, report sorts, filtering/reset and reload, notification-choice preservation, sorted remove/undo, account view isolation, denied/unavailable location and 320/390/430/900 px layouts using labelled sample data and location. Mobile touch emulation also verified cross-row dragging, save-on-release, cancellation rollback, keyboard arrows, long-list autoscroll and native name-area scrolling. Real-device touch/permission UX and physical distance accuracy have not been verified.

## 007 — Maintain bounded deployment recovery copies

- **Status:** Ongoing operational maintenance
- **Expected:** Keep compatible recovery sets and remove redundant release/staging copies after verification. Preserve private configuration, stable keys, runtime data and unrelated websites.
- **Procedure:** Follow [backup retention and rollback](deployment.md#backup-retention-and-rollback). Keep remote inventories, recovery filenames, quota readings and cleanup evidence in the private operational record.

## 008 — Remove filter explanation boxes from the home view

- **Status:** Deployed 12 December 2026
- **Reported:** 10 December 2026
- **Observed:** Selecting `Viimeksi huollettu` leaves a persistent explanation box above the trail cards beginning `Vanhat, puuttuvat ja tuntemattomat tiedot…`. Similar explanation boxes appear for other filter/order choices and add clutter.
- **Expected:** Filter and order the cards without adding explanation boxes or active-selection text to the home view. Selections remain available in the filter dialog.
- **Acceptance:** Check every filter/order choice, including combined selections and reset. No filter explanation box, selection label or active-filter highlight appears on the home view. Preserve source-report timestamps and trail-specific data warnings.

- **Implementation:** Removed persistent filter/order explanation panels, the selection text and the funnel's active-selection highlight. The existing funnel button opens the view controls for changes or reset. Location accuracy, source details and retry controls now live in that dialog. Trail-specific warnings and source timestamps remain.
- **Checks:** Build, formatting and all 70 frontend tests passed. Local browser checks with labelled sample data covered all four ordering modes, combined city filtering and reset. Production HTML and assets match the tested build; signed-out rendering and public API responses passed. Signed-in production interactions, installed iPhone behaviour and physical location accuracy were not retested. See the [release record](deployment.md#release-state-12-december-2026).

## 009 — Clear the refresh button highlight after tapping on iPhone

- **Status:** Todo
- **Reported:** 15 December 2026
- **Observed:** On iPhone, tapping the refresh button next to the filter button leaves it highlighted. The normal colour returns only after tapping elsewhere.
- **Expected:** After refresh finishes, the button returns to its normal appearance without requiring another tap.
- **Acceptance:** Verify repeated refreshes on a real iPhone, including successful and failed requests. Preserve loading feedback, accessible keyboard focus indicators and normal filter-button behaviour. Investigate touch hover/focus styling before choosing a fix; the cause has not been confirmed.
