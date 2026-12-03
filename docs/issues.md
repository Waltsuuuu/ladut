# Issue log

Items recorded for later work. Recording an issue does not change the app or deploy a fix.

## 001 — Fill the full iPhone screen with the background image

- **Status:** Implemented locally — installed iPhone verification pending
- **Reported:** 3 December 2026
- **Observed:** The image now reaches the top of the iPhone screen, but a green bar remains at the bottom when no favourite trails have been added. With trails added, the background looks correct.
- **Expected:** The ski image fills typical phone screens from top to bottom, including the empty state and bottom safe area. Scrolling should not reveal the solid green background. Preserve the working coverage at the top.
- **Acceptance:** Check empty and populated home views on iPhone 13 and typical shorter/taller phone viewports, including scrolling and overscroll. No green gap should appear below the image.

- **Implementation and checks:** Shells now use the dynamic viewport height; the fixed dashboard image covers at least the large viewport, and the mobile page canvas also paints the image during overscroll. Checked empty and populated views at 375×667, 390×844 (iPhone 13 dimensions), 430×932 and 900×900 in headless Chrome, including bottom scroll and viewport expansion. Screenshots showed no bottom gap; build and formatting checks passed. Desktop emulation cannot verify installed Safari safe areas or native rubber-band overscroll; confirm those on an iPhone before closing this issue.

## 002 — Let users choose their quiet hours

- **Status:** Open
- **Reported:** 3 December 2026
- **Current behaviour:** Change notifications use fixed quiet hours of 22:00–07:00 Finnish time.
- **Expected:** Users can choose and save their own quiet-hour start and end times in settings instead of being restricted to the fixed schedule.
- **Acceptance:** The scheduler and retries respect each user's saved hours in `Europe/Helsinki`, including overnight ranges and daylight saving transitions. Keep the existing morning-summary schedule working, and make its relationship to quiet hours clear in settings.

## 003 — Add Espoo trails and other coverage available with the same effort

- **Status:** Implemented locally — deployment and real-device delivery verification pending
- **Reported:** 3 December 2026
- **Expected:** Users can find and save Espoo trails and use the same condition reports, grooming times, maps and notification choices as for Helsinki and Vantaa. Include other Finnish cities, or nationwide coverage, in the same change only if reliable update data can be added with comparable effort.
- **Code findings:** Both `scripts/update-trail-catalogue.mjs` and `server/src/SourceClient.php` restrict Service Map service 191 to Helsinki/Vantaa. The catalogue script also validates those municipalities explicitly. `src/features/trails/model.ts`, `catalogue.ts` and `TrailPicker.tsx` hard-code the two cities in types, validation, labels and filters. `server/src/ReportMapper.php` already maps observations independently of municipality, but requires a complete single-page response. Source requests currently have an eight-second timeout and a 2 MB response limit. Maps use Service Map unit IDs and optional linked LIPAS routes; route availability must be checked for added trails.
- **Initial feasibility:** [Espoo's official trail page](https://www.espoo.fi/fi/liikunta-ja-luonto/liikunta-ja-ulkoilureitit/hiihtoladut) directs users to Ulkoliikunta.fi for current trail conditions. The [city-maintained Outdoor Exercise Map repository](https://github.com/City-of-Helsinki/outdoors-sports-map#readme) lists Helsinki, Espoo, Vantaa and Kirkkonummi. Espoo therefore looks like a small extension of the existing integration; Kirkkonummi is a candidate for the same change. This is a feasibility indication, not verification of the API's current observation coverage. A direct API check could not complete during planning because the host could not be resolved. Nationwide or other major-city update coverage has not been established.
- **Implementation:** Added Espoo only, following the requested priority. The refreshed catalogue contains 219 trails (65 Espoo, 49 Helsinki, 105 Vantaa), retaining every previous trail ID. On 3 December 2026, the actual PHP source client successfully mapped the combined feed within its existing limits; 63 Espoo units had condition and maintenance observations. Oittaa unit 81088 also passed location and linked LIPAS route parsing. These checks verify source compatibility, not notification delivery on a phone. Wider coverage remains deferred. Frontend build, formatting, frontend tests, PHP mapper/cache tests, and device/morning/change scheduler suites passed.
- **Scope decision before implementation:** Inspect service 191 catalogue and observation responses for Espoo, Kirkkonummi and any other municipalities offered by the same feed. Confirm usable condition/grooming observations, original timestamps, stable IDs, attribution and request limits. Include additional cities only when they use the existing report contract and remain within a small, reviewable change. If other major cities or nationwide coverage need separate providers, authentication, scraping, different report mapping or substantial pagination/performance work, record a separate follow-up rather than expanding this issue. A national route catalogue alone is not evidence of condition updates.
- **Acceptance:** Espoo trails are searchable by name and municipality, can be saved and restored across devices, and retain separate source condition/grooming timestamps, stale/missing-report warnings and map fallbacks. Existing Helsinki/Vantaa favourites and notification delivery remain intact. Newly covered trails work with daily summaries and change alerts without duplicate notifications. Refresh the catalogue and update coverage/attribution documentation only for verified municipalities; do not imply that every trail has recent reports or that nationwide updates are supported. Add meaningful mapping/validation regression tests, verify complete source retrieval within hosting limits, and run the relevant frontend/backend checks, including `npm run build` and `npm run format:check`, when implementing.
