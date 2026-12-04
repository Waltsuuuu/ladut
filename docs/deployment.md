# Hostinger deployment

Ladut runs at [ladut.wheino.com](https://ladut.wheino.com/) on shared PHP hosting. The frontend is static; the API and scheduled Web Push workers run in PHP. No production Node process or VPS is required.

## Requirements

- PHP 8.2+ with curl, mbstring, OpenSSL and PDO MySQL; Composer dependencies installed locally before packaging.
- MySQL/MariaDB, outbound HTTPS to the city and push services, and a one-minute cron job.
- One HTTPS origin, a verified document root, and a writable private backend directory outside that root.

The deployed website uses PHP 8.3 and cron uses PHP 8.2.36. Migrations 001–004 are installed. Google login, iPhone test pushes and morning-summary display have been verified. The change worker has a successful live heartbeat and saved baselines; a naturally triggered change alert still needs an iPhone delivery check. See [change notifications](change-notifications.md#production-verification).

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
4. Apply migrations 001–004 in order to the app database. Configure Google using the [account setup guide](notifications-setup.md).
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

## Rollback

Keep the previous frontend/backend package and a private database backup. Pause cron before restoring a compatible code release. Preserve current secrets, VAPID keys and runtime data; do not casually restore an older database over newer account preferences. Schema rollback needs a separate reviewed recovery plan. Confirm public API behaviour and a real scheduler heartbeat after recovery.

Delivery history and failure counters are private. Inspect them without publishing account identifiers, subscriptions, SQL errors or credentials. Deployment uses reviewed ZIP uploads; automated Hostinger deployment is not configured.

## Next release: trail weather and details (not deployed)

The repository includes a new `api/trail-details.php` entry point and `JsonSourceCache`, `TrailDetails` and `WeatherMapper` backend classes loaded by the matching bootstrap. The standard packager includes the endpoint and classes automatically. Update the frontend and matching backend together when deployment is explicitly requested; preserve all existing secrets, database data and `storage/`. No migrations or weather API key are needed for the current non-commercial API. PHP needs outbound HTTPS access to `api.hel.fi`, `api.lipas.fi` and `api.open-meteo.com`; new private `storage/details/` directories are created on demand.

Local verification of this change is recorded in [architecture](architecture.md#expandable-trail-weather-and-facts). No files have been uploaded to Hostinger for this feature. Before closing a future deployment, verify real API data, missing-fact omission, a source outage, independent map/settings actions and scrolling in the installed iPhone app. Never move the new runtime cache into `public_html`.
