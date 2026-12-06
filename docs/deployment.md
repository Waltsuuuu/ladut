# Hostinger deployment

Ladut runs at [ladut.wheino.com](https://ladut.wheino.com/) on shared PHP hosting. The frontend is static; the API and scheduled Web Push workers run in PHP. No production Node process or VPS is required.

## Requirements

- PHP 8.2+ with curl, mbstring, OpenSSL and PDO MySQL; Composer dependencies installed locally before packaging.
- MySQL/MariaDB, outbound HTTPS to the city and push services, and a one-minute cron job.
- One HTTPS origin, a verified document root, and a writable private backend directory outside that root.

The deployed website uses PHP 8.3 and cron uses PHP 8.2.36. Migrations 001–005 are installed. Google login, iPhone test pushes and morning-summary display have been verified. The change worker has a successful live heartbeat and saved baselines; a naturally triggered change alert still needs an iPhone delivery check. See [change notifications](change-notifications.md#production-verification).

## Build and package

```sh
npm ci
composer install --working-dir=server --no-dev --no-interaction --prefer-dist
npm run package:hostinger
```

The ZIP under ignored `output/` contains `public_html/` and a private backend folder. Only the public folder belongs in the document root. The package excludes private configuration, credentials, VAPID keys, database backups, runtime data, tests and development dependencies. The generated API entry points reference the packaged private backend folder.

The packager retains the existing backend folder name for upgrade compatibility. For new installations, the folder name is an implementation detail; keep public API paths and cron consistent with the chosen private location. Never rename an active backend folder without updating all public entry points and the cron command together.

## First installation

1. Extract the ZIP into a staging folder outside `public_html`. Hostinger requires a normal extraction folder name, such as `ladut-release`.
2. Move the packaged backend beside `public_html`, then move the contents of the staged public folder into the live document root. Confirm destination paths before moving files. Preserve unrelated websites.
3. Set the private backend directory to mode 700. Create `config.local.php` from the example with the exact HTTPS origin, database credentials and Google OAuth client. Set the config and credential/key files to 600. Never upload secrets beneath `public_html`.
4. Apply migrations 001–005 in order to the app database. Configure Google using the [account setup guide](notifications-setup.md).
5. Generate stable VAPID keys with the private setup CLI described in the [backend guide](../server/README.md). Preserve these keys across releases.
6. Configure a one-minute cron invoking the absolute private `bin/schedule.php` path with PHP. Enable `morningDeliveryEnabled` and `changeDeliveryEnabled` only after their migrations are installed.
7. Complete the checks below. See [morning activation](morning-notifications.md) and [change activation](change-notifications.md) for precise scheduling behaviour.

For a manual layout, copy PHP source, bootstrap, dependencies, catalogue, migrations and CLI files outside the document root, and expose only `server/public/api/`. Configure the server-directory environment variable used by those entry points, or set their private path explicitly. The repository’s default relative path is for local development.

## Updating an installation

1. Run the required tests and build. Save private database and code backups before changing production.
2. Stage the package outside the document root. Preserve the existing backend directory, database, `config.local.php`, `storage/`, Google credentials and stable VAPID keys. Do not copy the package’s empty storage over live runtime data.
3. Apply only migrations not already installed. Deploy backend classes, bootstrap, CLI files and public PHP entry points as one compatible release. Namespace changes require updating all PHP callers together; briefly pause cron during the switch if needed.
4. Deploy the built frontend, icons, images, manifest and service worker. Preserve API entries and `.htaccess` unless intentionally replacing them with the matching release versions.
5. Recheck private permissions and cron. Do not write a synthetic heartbeat to mark delivery active.

Browser preference keys, authentication cookie names, existing environment-variable names and the packaged backend directory retain stable compatibility identifiers. Changing those requires a separate migration; publishing or renaming the GitHub repository does not require changing them.

## Espoo and interface update (deployed 4 December 2026)

Deployed code through `e9b306b`: Espoo coverage, configurable quiet hours, the mobile background fix, a dismissible notification reminder, clearer sign-out styling, and aligned condition/grooming cards. No database migration was needed. Missing quiet-hour fields retain the previous 22:00–07:00 default until the user saves different hours.

Fresh database and code backups were taken before deployment. The database export is in ignored private `server/storage/backup-pre-espoo-2026-12-04.sql` (mode 600). Remote rollback archives `backup-backend-2026-12-04.zip` and `backup-frontend-2026-12-04.zip` are outside the public document root; the backend archive has owner-only permissions. Existing configuration, storage, vendor dependencies, Google credentials and stable VAPID keys were preserved. The database was not replaced or migrated.

The first incremental upload missed an earlier, undeployed PHP namespace rename and temporarily caused trail API failures and interrupted scheduler execution. The correction replaced all 16 backend classes, all five matching public PHP entry points and the scheduler CLI together. The catalogue and frontend were also updated. Cron was restored at its existing path and command. Future incremental packages must be compared against the actual deployed revision, including compatible callers, rather than assuming earlier repository commits are already live.

Verified after the correction:

- Database checks before and after deployment retained **2 accounts and 6 device records**, with matching fingerprints covering identities, preferences, account links, subscription data and creation times. No account or subscription values are recorded here.
- The authenticated browser restored its two existing favourites. Settings retained the morning time and default quiet hours; the live picker showed 219 trails, including 65 in the Espoo filter. No preferences were changed during these checks.
- The public trail API returned HTTP 200 with 219 reports and no fallback, including Oittaa's condition observation. Live HTML, all four built JS/CSS assets, manifest and service worker matched the prepared release byte for byte. Signed-out device status returned readiness without account data.
- Private configuration, bootstrap, scheduler storage and backup/release archive paths returned HTTP 404 through the public origin.
- A real cron heartbeat at **02:28:01 Europe/Helsinki on 4 December 2026** included both workers and zero failures or retries. Signed-in settings subsequently showed delivery health active. No synthetic heartbeat or test push was sent.
- Before packaging, all 117 frontend/backend tests, PHP syntax checks, build and formatting checks passed. Installed iPhone safe-area/overscroll behaviour, actual custom-hour delivery and the first natural change alert still require device verification.

The optional production POST-method smoke check was rejected by automatic approval review; final HTTP verification used read-only GET requests.

Existing home-screen installations keep the same manifest ID, URL, scope, cookie name, service worker URL and push keys. The service worker has no fetch handler or page cache. Users should close and reopen an already-open app to load the new version; removing and reinstalling it is unnecessary.

## Verification

- Confirm the live HTML/JS/CSS match the built release and the artwork loads.
- Check `/api/trails.php` returns validated reports and `POST` returns 405. A successful fetch does not make old source reports current.
- Check signed-out `/api/device.php` reports readiness without revealing account data. Verify authenticated account restoration, per-trail controls, maps, logout and subscription isolation.
- Confirm private configuration, storage, bootstrap and release archive URLs cannot be fetched through the public origin.
- Verify a real cron heartbeat contains both worker counters. Check signed-in `scheduledDelivery` and `changeDelivery` health flags; they require recent successful execution.
- Check the installed iPhone app and actual notification display. Provider acceptance alone is not delivery verification.

Never cache account API responses or rewrite API/service-worker requests to the SPA HTML fallback. The generated public `.htaccess` selects `index.html` and prevents stale manifest/service-worker caching where supported.

## Backup retention and release cleanup

Keep **two verified recovery sets**, each with compatible frontend, backend/private configuration and a database export. Keep the corresponding verified private copy off the hosting account before deleting its last remote copy. A schema change also needs a compatible pre-migration recovery set until the migration and recovery requirements have been reviewed. Git recovers tracked source; it cannot recover production credentials, VAPID keys, subscriptions or delivery history.

Store remote recovery files under the private `rollback/` directory beside the active backend and `public_html`. Use directory mode **700** and recovery-file mode **600**. Local copies belong in ignored private storage with equivalent permissions. Recovery archives may contain configuration, keys and runtime data; never put them under `public_html`, commit them, or treat them as ordinary public release packages.

For every release:

1. Record the active document root, public API backend paths, configuration file references and exact cron command. Inventory candidate leftovers by full path, size, date and references; a numbered suffix is not sufficient proof that a directory is unused.
2. Save and integrity-check private code/frontend/database backups. Create a dry-run keep list for `src/`, `bin/`, `vendor/`, `storage/`, migrations, configuration and the active public files. Preserve stable credentials, keys, subscriptions and runtime history.
3. Extract uploads outside the public root. Move/copy **files into the existing directories**, with explicit replacement of the intended conflicts. Avoid “rename all” and whole-folder merges: these created the old `src.<number>`, `api.<number>`, asset and media copies. Deploy new hashed assets first and replace `index.html` last for a frontend-only release.
4. Verify live HTML/assets, APIs, existing account restoration and a real cron heartbeat. Keep current and immediately previous frontend assets, including dynamically loaded map chunks, so already-open clients can still load them. Remove assets older than that previous release after verifying the new release.
5. Move reviewed obsolete ZIPs, extracted staging folders and old duplicate directories to an owner-only quarantine. Check each selection against a fresh file-name listing; do not rely on row positions or select all inside a live directory. Verify the app again before permanent deletion.
6. Remove the quarantine and completed upload/extraction copies after the required deletion approval, retaining the two recovery sets and the documented migration exception. Do not empty unrelated trash or remove other websites' files. Record both logical candidate size and the provider's final quota/inode readings; allocated-space accounting can differ from summed file sizes.

A frontend-only release does not need a database migration, replacement of PHP/config/vendor/storage, or a paused cron job. A backend/schema update still needs the coordinated compatibility steps above. Rollback should preserve current configuration, keys and runtime data; restoring an older database over newer preferences/history requires a separate recovery decision.

## Rollback

Keep the previous frontend/backend package and a private database backup. Pause cron before restoring a compatible code release. Preserve current secrets, VAPID keys and runtime data; do not casually restore an older database over newer account preferences. Schema rollback needs a separate reviewed recovery plan. Confirm public API behaviour and a real scheduler heartbeat after recovery.

Delivery history and failure counters are private. Inspect them without publishing account identifiers, subscriptions, SQL errors or credentials. Deployment uses reviewed ZIP uploads; automated Hostinger deployment is not configured.

## Weather and local-time settings (deployed 5 December 2026)

PRs [#1](https://github.com/Waltsuuuu/ladut/pull/1) and [#2](https://github.com/Waltsuuuu/ladut/pull/2) were merged into `main`. The deployed application source is `a8936f5`: expandable favourite cards with real area weather, verified LIPAS facts, unknown-field omission, whole-card tapping with scroll protection, shorter settings help and account-local notification schedules. The README now explains using these features.

Before the update, private backend/frontend rollback ZIPs were created outside `public_html`. The backend archive `backup-backend-2026-12-05.zip` is owner-only (600). A fresh database export is in ignored `server/storage/backup-pre-weather-timezones-2026-12-05.sql`, also mode 600. The existing cron command was preserved. Its private scheduler file was temporarily renamed while the migration and compatible code update were applied, then the matching scheduler was restored.

Migration 005 was applied as an equivalent non-destructive MariaDB `ALTER TABLE`: add `time_zone` with the Helsinki default, extend daily uniqueness to device/date/timezone, and change the account history index to account/sent time. No delivery table or row was deleted. An initial multi-query submission was rejected because phpMyAdmin inferred `information_schema` as its database context; the schema was checked unchanged before the fully qualified single-statement migration was applied. Do not run migration 005 again on this installation.

Before/after fingerprint checks confirmed all **2 accounts, 6 device records and 6 morning-delivery records** were unchanged, including preferences, identity/account links, subscriptions, attempts, timestamps and stored summaries. All six historical delivery rows received the legacy `Europe/Helsinki` timezone. Private configuration, Google credentials, VAPID keys, dependencies and runtime storage were preserved.

The release was staged outside the public directory and copied as file batches into existing directories, replacing all 19 backend classes, bootstrap, catalogue, six API entries, CLI files and the frontend. The migration file was retained privately. App images/icons were also aligned with the release. Existing storage/vendor directories and public server configuration were preserved. The new private `storage/details/` cache was created automatically by actual weather/detail requests.

Verification:

- The combined build, formatting check, 54 frontend tests, PHP syntax checks and all PHP report/detail/authentication/device/morning/change suites passed locally before packaging. Both PR heads passed CI before merge.
- Public HTML, all four built JS/CSS assets, the manifest and service worker matched the prepared release byte for byte. Media is served in a re-encoded form: all three icon images have identical decoded pixels, and the background remains a 1024×1536 JPEG.
- Private configuration, bootstrap, scheduler storage and backup/release archive paths returned HTTP 404 through the public origin. Unknown trail IDs were rejected with HTTP 404.
- The new production detail endpoint returned real current/hourly weather and Paloheinä’s classic/skating, length and lighting metadata; the public reports endpoint retained 219 trails. Signed-out account status reported readiness without account data.
- The authenticated browser restored its two existing favourites, displayed real icon/temperature forecasts and LIPAS facts, and showed the shorter settings copy. The saved 08:00 morning time and 22:00–07:00 quiet hours were retained; no account settings were changed during verification.
- A real cron heartbeat at **00:23:01 Europe/Helsinki on 5 December 2026**, using PHP **8.2.36**, contained both workers with zero failures, retries or source errors. The live settings reported the change-alert scheduler active. No synthetic heartbeat or test push was sent.
- Installed iPhone touch/scroll behaviour, delivery in another timezone and the first natural change alert still require actual device verification. Provider/API/browser checks do not establish phone receipt.

Evidence files are kept under ignored `output/ladut-2026-12-05-deploy/`; no private database values or subscriptions are committed. Existing home-screen installations keep their URLs, manifest identity, sessions and push keys; close and reopen the app to load the update.

## Favourites cache, controls and hosting cleanup (deployed 6 December 2026)

Deployed application revision **`2384911`**, including merged PRs [#3](https://github.com/Waltsuuuu/ladut/pull/3), [#4](https://github.com/Waltsuuuu/ladut/pull/4) and [#5](https://github.com/Waltsuuuu/ladut/pull/5): the 15-minute weather/details memory cache, report-row chevron, minimal favourites controls, touch dragging, city filtering and manual/nearest/grooming/reported-condition ordering. This was a frontend-only update: three new hashed assets were installed in the existing `assets/` directory before replacing `index.html`. The common map stylesheet, PHP entry points, backend code, configuration, vendor dependencies, database and migrations were left in place.

### Inventory and cleanup result

Initial Hostinger readings were **106.56 MiB and 3,211 file entries**. The inventory found:

| Area            | Retired items                                                                                          | Preserved                                                                                    |
| --------------- | ------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------- |
| Site root       | 14 old upload archives, extracted release/media folders and earlier recovery copies                    | Active backend/public root and the two retained recovery sets                                |
| Private backend | 24 duplicate/staging directories and deployment ZIPs, plus `bin/schedule-before-weather-timezones.php` | Active `src`, `bin`, `vendor`, `storage`, migrations, bootstrap, catalogue and configuration |
| Public root     | 16 duplicate API/assets/media folders and the unused Hostinger `default.php`                           | Active API, assets, icons, images, HTML, manifest, service worker and server configuration   |
| Active assets   | Six files older than the immediately previous frontend                                                 | Four current assets and three previous-release JS/CSS files                                  |
| Current staging | Finished frontend ZIP/extraction directory and one redundant media upload                              | Verified retained recovery files only                                                        |

Before removal, full backend/frontend snapshots and the retired root files were downloaded outside hosting and passed ZIP CRC checks. The existing public PHP entry points referenced the active backend, configuration referenced its active storage files, and the one-minute cron still invoked `antin-ladut-backend/bin/schedule.php`. All 22 application PHP source/bootstrap/CLI files compared equal to the repository; the installed Composer lock and vendor tree were preserved.

During the first bulk quarantine move, the live `src/` and `bootstrap.php` were inadvertently included, temporarily interrupting the API/backend. Both were restored immediately, then the report API returned 219 reports without fallback. Remaining moves used a fresh name check before each selection and an explicit destination-path check. No replacement backend was installed. This is why future cleanup uses the file-by-file keep list rather than bulk selection by row position.

The reviewed quarantine was **34.23 MiB logically and 1,261 file entries**. After explicit approval it was permanently deleted. Final Hostinger readings were **74.38 MiB and 1,963 entries**: a net reduction of **32.18 MiB and 1,248 entries**, including the new release and retained backup files. The root now contains only `antin-ladut-backend/`, `public_html/`, private `rollback/` and Hostinger's zero-byte `DO_NOT_UPLOAD_HERE` marker. Other websites and unrelated trash were not changed.

### Retained recovery sets

The owner-only `rollback/` directory contains six files:

- **5 December set:** `backup-backend-2026-12-05.zip`, `backup-frontend-2026-12-05.zip`, and the matching `backup-pre-weather-timezones-2026-12-05.sql`. This preserves the pre-migration recovery point documented in the previous release.
- **6 December set:** `rollback-backend-2026-12-06.zip`, `rollback-frontend-2026-12-06.zip`, and `backup-pre-cleanup-release-2026-12-06.sql`. The code/private runtime recovery copy represents the working pre-deployment application; the frontend archive omits older unused asset copies.

The user explicitly approved uploading the four new private recovery files. Directory permissions are 700 and all six files are 600. A round-trip download of both retained sets passed all outer/nested ZIP integrity checks; the four newly uploaded files matched their local copies byte for byte. Verified local snapshots, database exports and retained-set copies remain in ignored private `server/storage/` with restricted permissions. These files are not included in the repository or ordinary release package.

### Verification

- Build, formatting, all **70 frontend tests**, PHP syntax checks and the report/detail/authentication/device/morning/change suites passed before deployment.
- Public HTML, all four current JS/CSS files, manifest and service worker match the prepared build byte for byte. The public trail API returned **219 reports with no fallback**; the detail endpoint returned real weather and trail information; signed-out account status reported readiness without private account data.
- The existing signed-in browser retained its **two favourites**, opened the new minimal ordering/filtering dialog and rendered real expanded weather. No account preferences or notification selections were edited during production verification.
- Before/after private SQL exports have identical inserted rows for **2 accounts, 6 devices, 12 morning deliveries and 13 change deliveries**, covering preferences, identities, subscriptions and delivery history without publishing their values.
- Public probes for configuration, bootstrap, runtime storage and archive paths were denied: HTTP 404 except the SQL-backup URL, which was rejected with HTTP 403. No private file contents were exposed.
- A real post-cleanup heartbeat at **21:59:01 Europe/Helsinki on 6 December 2026**, using PHP **8.2.36**, contained both worker counters with zero failures, retries or source errors. Cron's command and one-minute schedule were preserved; no synthetic heartbeat or test push was sent.
- Final read-only checks after permanent deletion again returned 219 reports without fallback and the exact deployed HTML.

Evidence is under ignored `output/ladut-2026-12-06-deploy/`, with sensitive recovery data kept separately in private local storage. Installed iPhone drag/scroll/location permission behaviour, physical distance accuracy and actual notification receipt remain device-verification tasks. Existing installations keep their URLs, manifest identity, sessions and push keys; close and reopen the app to load the new frontend.
