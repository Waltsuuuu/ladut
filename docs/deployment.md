# Hostinger deployment

Ladut uses a static React frontend and a PHP backend on shared hosting. API requests and scheduled Web Push workers run in PHP; no production Node process or VPS is required.

## Requirements

- PHP 8.2+ with curl, mbstring, OpenSSL and PDO MySQL; Composer dependencies installed before packaging.
- MySQL/MariaDB, outbound HTTPS to the data and push services, and a one-minute cron job.
- One HTTPS origin, a verified document root, and a writable private backend directory outside that root.

Check the website and cron PHP runtimes separately. Keep the supported PHP version in `server/composer.json` compatible with both.

## Build and package

```sh
npm ci
composer install --working-dir=server --no-dev --no-interaction --prefer-dist
npm run package:hostinger
```

The ZIP under ignored `output/` contains `public_html/` and a private backend folder. Only the public folder belongs in the document root. The package excludes private configuration, credentials, VAPID keys, database backups, runtime data, tests and development dependencies. Generated API entry points reference the packaged private backend folder.

For a manual layout, expose only frontend assets and `server/public/api/`. Keep PHP source, dependencies, configuration, migrations, CLI files and storage outside the document root. Set the server-directory environment variable used by the API entry points, or configure their private path explicitly. The repository's default relative path is for local development.

## First installation

1. Extract the package into a staging folder outside the public document root. Confirm the selected website and destination paths before moving files.
2. Move the packaged backend beside the document root, then move the contents of the staged public folder into the live document root. Preserve unrelated websites.
3. Set the private backend directory to mode **700**. Create `config.local.php` from the example using the exact HTTPS origin without a trailing slash. Set credential/key files to **600** and keep them outside the public root. Do not put private values in `VITE_*` variables.
4. Apply migrations 001–005 in order to the app database. Configure Google using the [account setup guide](notifications-setup.md).
5. Generate stable VAPID keys with the private setup CLI described in the [backend guide](../server/README.md). Preserve these keys across releases.
6. Configure a one-minute cron invoking the absolute private `bin/schedule.php` path with PHP. Enable `morningDeliveryEnabled` and `changeDeliveryEnabled` only after their migrations and cron are installed. See [morning activation](morning-notifications.md#hostinger-activation) and [change activation](change-notifications.md#activation).
7. Complete the verification below before treating delivery as active.

## Updating an installation

1. Run the relevant tests, build, formatting and dependency security checks. Compare the release with the actual installed revision and dependency versions.
2. Save compatible private code and database backups, and verify recovery copies before changing production. Keep inventories, absolute hosting paths, account-specific checks and detailed deployment evidence in an access-controlled operational record outside Git.
3. Stage the package outside the document root. Preserve the active database, private configuration, Google credentials, stable VAPID keys and runtime storage. Do not copy the package's empty storage folder over live data.
4. Apply only migrations not already installed. Deploy compatible backend classes, bootstrap, CLI files and public PHP entry points together. Pause scheduled work when changing schema or replacing dependencies; resume it after compatible files are in place.
5. Copy files into the existing directories with explicit replacement of the intended conflicts. Avoid “rename all” and ambiguous whole-folder merges. For a frontend release, install new hashed assets before replacing `index.html`.
6. Recheck permissions, cron and the application. Do not write a synthetic heartbeat to mark delivery active.

A frontend-only release does not need a database migration, replacement of PHP/config/vendor/storage, or a paused cron job. A dependency-only update needs the matching lockfile and installed vendor files; replacing a lockfile alone does not patch production code. Verify installed Composer metadata and file checksums against the tested release.

Browser preference keys, authentication cookie names, environment-variable names, manifest identity and backend path references are compatibility boundaries. Rename an active backend folder only after coordinating all public entry points and the cron command. Existing home-screen installations should keep their URLs, service worker and push keys.

## Verification

- Confirm public HTML, JS/CSS, manifest and service worker match the intended build.
- Check the report API returns validated source timestamps and honest fallback/error states. A successful fetch does not make old observations current.
- Check signed-out account status reveals no private account data. Verify authenticated restoration, logout and subscription isolation with authorized test accounts; leave existing preferences unchanged.
- Use header-only requests to check private configuration, storage, dependency and backup URLs are denied. Do not retrieve private payloads through the public origin.
- Inspect a real scheduled heartbeat for both worker counters. Signed-in `scheduledDelivery` and `changeDelivery` flags require enabled workers and recent successful execution.
- Verify actual notification display on an authorized test device. Provider acceptance, API responses and browser rendering do not establish phone receipt.

Never cache account API responses or rewrite API/service-worker requests to the SPA HTML fallback. The generated public `.htaccess` selects `index.html` and prevents stale manifest/service-worker caching where supported.

## Backup retention and rollback

Keep two verified recovery sets with compatible frontend, backend/private configuration and database exports. Retain a compatible pre-migration recovery set until the migration and recovery requirements have been reviewed. Keep an access-controlled off-host recovery copy before removing its last remote copy. Git can recover tracked source; it cannot recover production credentials, VAPID keys, subscriptions or delivery history.

Store sensitive recovery files outside the public root, using directory mode **700** and file mode **600**. Never commit them or include them in ordinary release packages. Keep current and immediately previous frontend assets so already-open clients can still load their dynamic chunks.

Before cleaning up, inventory candidate files and check live references by name and full path. Move obsolete staging files to a private quarantine, verify the app again, and review the selection before permanent deletion. Preserve unrelated websites and retained recovery sets.

For rollback, pause scheduled work, restore compatible code/dependencies and their lockfile, then recheck the application and a real scheduler heartbeat. Preserve current configuration, keys and runtime data. Restoring an older database over newer preferences/history requires a separate recovery decision.

Local Git-ignored operational notes need their own protected backup; ignoring a file does not encrypt it or remove previously committed copies from Git history. Public documentation should describe reusable procedures and security controls. Keep production inventories, backup filenames, account/device counts, exact runtime evidence and incident chronology in the private operational record.

## Pending deployment

No prepared updates are awaiting deployment. Issue 009 remains a todo; the iPhone refresh-button highlight has not been fixed.

## Release state: 15 December 2026

Frontend revision `4dc72ac` is deployed. The existing dark palette now applies regardless of device appearance, including native form controls.

This frontend-only release saved the previous entry point to private rollback storage and a local recovery copy, uploaded and verified the three new hashed assets, then replaced `index.html`. Previous assets were retained. No PHP, dependency, configuration, database, migration or cron changes were needed.

Validation passed: TypeScript/Vite build, formatting, all 70 frontend tests and a production dependency audit with no reported vulnerabilities. Public HTML, both JavaScript chunks, both stylesheets, manifest and service worker matched the tested build byte for byte. The live browser rendered trail cards and the filter dialog with dark controls; existing favourite selections were left unchanged. The public report API returned 218 reports without fallback, matching the current city source's complete set of IDs. The signed-out account response exposed only readiness and sign-in status.

Installed iPhone appearance, notification receipt and authentication/subscription flows were not retested. Close and reopen an existing home-screen installation to load the update. Detailed checksums and operational recovery evidence stay in ignored local records outside public documentation.

## Release state: 12 December 2026

Frontend revision `c3ed2a1` is deployed. The favourites home view no longer shows filter explanation panels, selection labels or an active-filter highlight. Ordering, city selection and reset remain in the funnel dialog; nearest-first location status, accuracy, attribution and retry controls now appear there. Source timestamps and trail-specific warnings remain on the cards.

This frontend-only release installed new hashed assets before replacing the entry point. The previous entry point was copied to private rollback storage, and previous assets were retained. No PHP, dependency, configuration, database, migration or cron change was needed. Production retains the PHP security dependency update verified on 10 December; this release did not repeat that private dependency inspection.

Validation passed: TypeScript/Vite build, formatting, all 70 frontend tests and local browser checks using labelled sample data for all four ordering modes, combined city filtering and reset. Public production HTML, both JavaScript chunks, both stylesheets, manifest and service worker matched the tested build byte for byte. The signed-out page rendered its Google sign-in button; the trail API returned 219 reports without fallback, and the signed-out account response exposed only readiness and sign-in status. Source-report age remains independent of API success.

Signed-in production filter interactions, installed iPhone behaviour, physical location accuracy and actual notification receipt were not retested. Close and reopen an existing home-screen installation to load the update. Detailed checksums and operational recovery evidence stay in ignored local records outside public documentation.
