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

## Espoo and interface update (prepared 4 December 2026)

This upgrade adds Espoo coverage, configurable quiet hours, the mobile background fix, a dismissible notification reminder, and aligned condition/grooming cards. It requires no database migration. Existing accounts, saved trail choices, device sessions, subscriptions, notification history and VAPID keys must be preserved. Missing quiet-hour fields use the previous 22:00–07:00 default until the user saves different hours.

The reviewed incremental archive contains only the built frontend, the five changed PHP classes (`SourceClient`, `DeviceInput`, `TrailChanges`, `ChangeStore`, `ChangeScheduler`) and the updated catalogue. It excludes configuration, storage, vendor dependencies and SQL files. Stage it privately, take fresh database/code backups, then copy these files into the existing installation. Deploy `ChangeScheduler` after its supporting classes; prevent a cron run from seeing a partial backend update. Upload frontend assets before replacing `index.html` and retain older hashed assets for already-open clients.

Existing home-screen installations keep the same manifest ID, URL, scope, cookie name, service worker URL and push keys. The service worker has no fetch handler or page cache. Users should close and reopen an already-open app to load the new version; removing and reinstalling it is unnecessary.

Deployment verification for this release is pending. Record the observed database checks, backup location, code release and cron/API results here after deployment; do not infer success from a prepared ZIP.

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
