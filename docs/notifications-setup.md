# Private device and test-push setup

The device/push release is deployed with production database configuration as of 2026-12-03. The readiness endpoint returns `ready: true`; actual iPhone pairing and push delivery still need testing. Automatic morning/change delivery is a later milestone.

## What this release adds

- One-use, 80-bit pairing codes expiring after 15 minutes; only their hashes are stored in MySQL.
- A separate device record for each paired browser/home-screen app. Its existing local preferences become that device's initial server preferences.
- A random device token in an HttpOnly, Secure, SameSite=Strict `__Host-antin_device` cookie. Only the token hash is in MySQL. Cookies and backend authentication expire after a year. Local HTTP development uses a separate non-secure localhost cookie name.
- Authenticated preference saving, subscription registration/removal, test push and device revocation. Writes require the exact configured Origin and JSON content type.
- A one-minute test-message limit; pairing has a per-address attempt limit. Subscription destinations are limited to Apple, Google FCM and Mozilla push endpoints to prevent arbitrary outbound requests.
- Pending offline edits remain in browser storage and retry when connectivity returns or the user retries. Saves are debounced and serialized within the app. Each device has its own choices; there is no shared family account. Concurrent tabs use last-write-wins preferences.
- PWA manifest, generated app icons, push-only service worker and notification-click handling. No private API caching or offline fetch handler.

## 1. Create a dedicated MySQL database

In the Hostinger dashboard for `ladut.wheino.com`, open Databases → Management and create a database and its user. Use a new strong password and keep it in your password manager. This credential must be entered by the account owner; do not put it in chat or commit it.

Keep the full database name and full user name, including Hostinger's prefix. Import `server/migrations/001_devices.sql` into **that empty database** using phpMyAdmin. It creates `devices`, `pairing_codes`, and `pairing_limits`. Do not import into an existing unrelated site's database.

## 2. Configure the private backend

Copy `server/config.example.php` to ignored `server/config.local.php` and fill in the database DSN, user and password. Keep `origin` exactly `https://ladut.wheino.com` without a trailing slash. The VAPID subject can remain that same HTTPS origin. If editing PHP string literals, escape single quotes and backslashes as needed.

Upload this file only to the non-public `antin-ladut-backend/` folder beside `public_html/`. Never put it in `public_html`, an API folder, GitHub or a publicly downloadable archive.

Check PHP 8.3 with curl, mbstring, OpenSSL with `prime256v1` support, and pdo_mysql enabled. Local tests use pdo_sqlite; production does not require SQLite.

## 3. Install code and stable push keys

Install locked dependencies locally:

```sh
composer install --working-dir=server --no-dev --no-interaction --prefer-dist
```

`npm run package:hostinger` includes Composer dependencies, CLI setup, schema and the current catalogue, but excludes all private config, VAPID key material and runtime storage. Preserve the existing private `storage/` and `config.local.php` on every release.

Create VAPID keys **once**, either locally and upload `server/storage/vapid.json` separately into the private backend's `storage/`, or through an existing authorized SSH session on Hostinger:

```sh
php /absolute/private/path/antin-ladut-backend/bin/setup.php init-keys
```

This never prints key material and refuses to replace existing keys. Stable keys must survive deployments. Keep the private file readable only by the owning PHP account. The local development keys are already present in ignored `server/storage/vapid.json`; they are not in the repository or release ZIP.

## 4. Generate the one-use code

Using your own existing authorized SSH session, after importing the schema and filling the private config:

```sh
php /absolute/private/path/antin-ladut-backend/bin/setup.php pair-code
```

The command prints the one-time code to your terminal. It expires in 15 minutes. Generate a separate code for each phone; do not publish codes in GitHub or URLs. A public web endpoint cannot create pairing codes.

Without SSH, run this locally once the site and database are configured:

```sh
php server/bin/setup.php pairing-sql
```

Import the generated ignored `server/storage/pairing-code.sql` into the app's database through phpMyAdmin, then enter the code printed in your terminal on the phone within 15 minutes. The SQL contains only the code hash, not the usable code. Do not create an unauthenticated setup endpoint as a workaround.

## 5. Pair and test on iPhone

1. Open the installed app from its Home Screen icon. Pairing inside ordinary Safari may use a different storage/cookie context from the installed app, so pair in the app you intend to use.
2. Enter the one-time code under “Laitteen yhdistäminen ja ilmoitukset”. Existing local favourites are uploaded; verify “Laite yhdistetty” and the saved-preferences message.
3. Tap “Ota ilmoitukset käyttöön” and accept the native permission prompt yourself. If denied, allow notifications through iPhone settings rather than expecting repeated prompts.
4. Tap “Lähetä testi-ilmoitus”. The app confirms acceptance by the push provider, not guaranteed display on the phone. Check the actual notification, then tap it to open the app.
5. Close the app and repeat a test after at least a minute to verify background delivery. Focus modes, connectivity and notification settings can delay display.
6. Only after a real test succeeds, pair Dad's phone with a new code.

If an older Home Screen shortcut opens ordinary Safari instead of the standalone app, check installation behaviour before changing it; deleting/reinstalling a Home Screen app can affect its local choices. Do not silently erase preferences to troubleshoot.

## Verification and release limits

The endpoint `/api/device.php` returns `{ "ready": false, "paired": false }` while private configuration/keys are absent. This leaves public trail management working without exposing an open registration service. Once configured, an unpaired request reports `ready: true`, and paired requests return only that device's preferences and public VAPID key, never its raw token or subscription endpoint/keys.

Run `npm test`, `npm run check:php`, `npm run test:php`, and `npm run test:devices`. CI runs the device tests on SQLite and a dedicated MySQL 8.4 database. Browser QA verifies pairing, preference saving/reload and revocation against an isolated local database. A real iPhone push is still a manual release check, not something offline tests can establish.

Unpairing revokes the token and deletes that device's server-side preferences/subscription while retaining local favourites. Disabling notifications removes the server subscription and attempts to unsubscribe in the browser; it does not revoke the iPhone's permission setting. Expired push endpoints are removed conditionally so an old failed send cannot delete a replacement subscription.
