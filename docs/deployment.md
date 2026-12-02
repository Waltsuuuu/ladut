# Hostinger deployment plan

The read-only PHP API works locally. Nothing has been uploaded to Hostinger, and account paths/extensions are not yet verified there.

## Preflight

- Confirm actual hosting plan supports custom PHP files, a database and cron jobs.
- For read-only conditions, confirm PHP 8.2+, curl, mbstring, outbound HTTPS and a writable private cache directory. For future push, also check the chosen library's requirements, including OpenSSL with elliptic curve support.
- Verify outbound HTTPS to the trail source and push services.
- Confirm the document root for the intended domain/subdomain and its HTTPS certificate.
- Prefer a dedicated subdomain/document root to avoid overwriting an existing website.
- Confirm cron's effective timezone. The application evaluates due notifications in `Europe/Helsinki` regardless of the cron host timezone.

## Build and layout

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

Before a real deployment, implement private access, migrations, live-data checks, and notification handling. Add the PWA manifest and service worker with an explicit update/cache strategy. Never cache personalized API responses or an HTML SPA fallback as a service worker script. Confirm API/service-worker paths are excluded from any SPA rewrites.

Deployment automation and credentials will be added only after the target hosting paths are confirmed.
