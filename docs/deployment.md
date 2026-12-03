# Hostinger deployment plan

The Google sign-in release is deployed at **https://ladut.wheino.com/** as of 2026-12-03. Migration 002 was applied after saving an ignored private SQL backup. The Google web client uses exactly `https://ladut.wheino.com/api/auth.php`; credentials are installed outside `public_html`. `/api/device.php` returns `ready: true, signedIn: false`; the app and trail reports return HTTP 200. Credential and private deployment-archive URLs return 404. The live sign-in button successfully reaches Google's account chooser for the registered website.

Google Auth Platform is **External / Testing**, with the owner's account registered as the initial test user. The app requests only `openid email`, so Google’s [basic-identity exception](https://support.google.com/cloud/answer/15549945?hl=en) permits users outside the test list. Only the owner’s completed sign-in has been verified; a second-account smoke test remains outstanding. The registered app home page is `https://ladut.wheino.com/` and authorized domain is `wheino.com`. The Publish app button is currently disabled until the remaining branding configuration is completed. This does not change the documented basic-identity exception.

The existing runtime storage, database password and stable VAPID keys were preserved during the update. The private backend directory retains owner-only access (700); the Google credential JSON and private PHP configuration were set to 600. Historical code-based registration is disabled by the deployed account release. The owner has confirmed iPhone Google sign-in, a test push and a scheduled morning summary. Migration 003 is installed, and a one-minute Hostinger cron runs the private scheduler. Its first daily summary was accepted at 02:54:02 Helsinki time on 2026-12-03 on the first attempt; the subsequent run sent zero duplicates. Cron uses PHP 8.2.36 and the website uses PHP 8.3. The pending change-alert release adds migration 004 and the second worker; see [change notifications](change-notifications.md). See [morning scheduler setup](morning-notifications.md).

## UI release — 2026-12-03

The approved minimal redesign is deployed. The frontend-only archive replaced assets, icons, index, manifest and service worker, and added the ski background image. The PHP API, private configuration, database, runtime data and scheduler were not changed. The previous frontend build remains available in the ignored `output/ladut-name-deploy/` release for rollback.

Live HTML, JavaScript and CSS match the built release byte for byte. The ski image is served successfully at its original dimensions, with a smaller re-encoded response from the hosting/CDN. Trail reports and the unsigned device-status endpoint return HTTP 200. The welcome page includes the logo favicon, and the dashboard retains source-date warnings, per-trail dialogs, removal undo, and morning settings. All UI review fixtures remain outside the deployment.

## Preflight

- Confirm actual hosting plan supports custom PHP files, a database and cron jobs.
- For read-only conditions, confirm PHP 8.2+, curl, mbstring, outbound HTTPS and a writable private cache directory. For future push, also check the chosen library's requirements, including OpenSSL with elliptic curve support.
- Verify outbound HTTPS to the trail source and push services.
- Confirm the document root for the intended domain/subdomain and its HTTPS certificate.
- Prefer a dedicated subdomain/document root to avoid overwriting an existing website.
- Confirm cron's effective timezone. The application evaluates due notifications in `Europe/Helsinki` regardless of the cron host timezone.

## Build and layout

### File Manager package

For `ladut.wheino.com`, File Manager exposes a site root containing `public_html/`. The dashboard was verified as Premium Web Hosting with PHP 8.3 on 2026-12-03. The deployed endpoint successfully fetched and normalized live reports, verifying the current curl/mbstring requirements and private cache writes on this host.

Run `npm run package:hostinger`. This builds the frontend and creates a timestamped ZIP under ignored `output/`. The archive contains `public_html/` and a sibling `antin-ladut-backend/`, with a generated API entry pointing to that sibling. It deliberately excludes runtime cache, source fixtures, tests, secrets and development dependencies. The PHP source remains outside the public directory. The generated `DirectoryIndex index.html` directive selects the app ahead of the empty site's `default.php` without deleting that file.

Upload the ZIP at the File Manager directory **containing** `public_html/`. Hostinger's extraction dialog requires a normal folder name; extracting into `.` was rejected. Extract into a temporary folder such as `ladut-release`, then move `antin-ladut-backend/` to the site root and move all items inside the extracted `public_html/` (including `api/`, `assets/`, icons, manifest and service worker) into the live `public_html/`. Check the destination paths in the Move dialog before applying. Existing unrelated website roots must not be used. The generic manual layout below is an alternative; do not combine its private-directory path with the packaged API entry.

For subsequent releases, back up the existing app/backend first and preserve the private `storage/` directory. The package excludes current cache state; never replace a future database/config or push keys with empty defaults. Release archives and temporary folders from this first upload are outside `public_html/` and are not served by the site.

Run `npm ci` and `npm run build` locally or in CI. Upload the contents of `dist/` to the chosen document root. PHP API entry points will live under `/api/` on the same origin. Keep backend source, Composer dependencies, secrets and operational data outside the document root as shown in [architecture](architecture.md).

For the implemented read-only API:

1. Upload `server/bootstrap.php` and `server/src/` outside the document root, for example to `/home/ACCOUNT/antin-ladut/server/`.
2. Create `/home/ACCOUNT/antin-ladut/server/storage/`, writable by the PHP worker, with private permissions. Runtime contents are not committed or deployed as sample data.
3. Copy only `server/public/api/trails.php` to the site's `public_html/api/trails.php`.
4. Configure `ANTIN_LADUT_SERVER_DIR` to the absolute private server directory. If the hosting configuration cannot set that environment variable, set `$serverDirectory` in the deployed public entry point to that same verified path. The default relative path in the repository is for local development and must not be used unchanged with the proposed production layout.
5. Verify `/api/trails.php` returns JSON with `fetchedAt`, `servedAt`, `isFallback` and `reports`. Confirm `/server/`, storage and bootstrap files cannot be requested over HTTP. POST to the public endpoint must return 405.
6. Confirm the React app uses `/api/trails.php` on the same origin. The Vite localhost proxy is development/preview only and is not included in the production bundle.

The current endpoint fetches public reports on demand and shares a five-minute cache; no cron is needed for this read-only stage. Database setup and cron become necessary when private preferences and unattended delivery are implemented. No production PHP development server is needed.

Only put intentionally public values in `VITE_*` environment variables: Vite bundles these into client assets. Never store database credentials or push private keys there. Do not commit credentials or runtime subscription data.

Cron will invoke a PHP CLI script by its absolute path. Its actual command is to be documented once the script and account paths exist. Do not expose a public “send notifications” URL as a substitute.

## Release gate

Personal preference/subscription endpoints require authentication. The Google account replacement requires migration 002 and private OAuth configuration before activation. Never cache personalized API responses or an HTML SPA fallback as a service worker script. Confirm API/service-worker paths are excluded from any SPA rewrites.

Deployment currently uses a reviewed ZIP through File Manager. No hosting credentials are committed. Automated deployment is not configured.
