# Hostinger deployment plan

Deployment is not configured in this foundation commit. Nothing has been uploaded to Hostinger.

## Preflight

- Confirm actual hosting plan supports custom PHP files, a database and cron jobs.
- Confirm PHP 8.2+ and the extensions required by the chosen Web Push library, including curl and OpenSSL with elliptic curve support.
- Verify outbound HTTPS to the trail source and push services.
- Confirm the document root for the intended domain/subdomain and its HTTPS certificate.
- Prefer a dedicated subdomain/document root to avoid overwriting an existing website.
- Confirm cron's effective timezone. The application evaluates due notifications in `Europe/Helsinki` regardless of the cron host timezone.

## Build and layout

Run `npm ci` and `npm run build` locally or in CI. Upload the contents of `dist/` to the chosen document root. PHP API entry points will live under `/api/` on the same origin. Keep backend source, Composer dependencies, secrets and operational data outside the document root as shown in [architecture](architecture.md).

Only put intentionally public values in `VITE_*` environment variables: Vite bundles these into client assets. Never store database credentials or push private keys there. Do not commit credentials or runtime subscription data.

Cron will invoke a PHP CLI script by its absolute path. Its actual command is to be documented once the script and account paths exist. Do not expose a public “send notifications” URL as a substitute.

## Release gate

Before a real deployment, implement private access, migrations, live-data checks, and notification handling. Add the PWA manifest and service worker with an explicit update/cache strategy. Never cache personalized API responses or an HTML SPA fallback as a service worker script. Confirm API/service-worker paths are excluded from any SPA rewrites.

Deployment automation and credentials will be added only after the target hosting paths are confirmed.
