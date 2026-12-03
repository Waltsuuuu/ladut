# Google sign-in and notification setup

The Google account release replaces one-use pairing codes and is **deployed with its production OAuth client and migration 002 as of 2026-12-03**. The live login button reaches Google's account chooser. Google Auth Platform remains External / Testing with an initial test account; the current `openid email` request qualifies for Google’s [basic-identity exception](https://support.google.com/cloud/answer/15549945?hl=en), which permits sign-in outside the test list. A second-account sign-in has not yet been verified end to end. Successful iPhone Google login and receipt of a test push have been confirmed. Morning delivery is deployed with migration 003 and active cron, with actual iPhone receipt confirmed; see [morning setup](morning-notifications.md). Change alerts are deployed and active with migration 004; see [change setup](change-notifications.md).

## Account behaviour

- Anyone with a Google account can sign in; there is no email allowlist. Google accounts using non-Gmail addresses also work.
- The first successful sign-in automatically creates an account using Google's verified `sub` identifier, not the email address as an identity key. We store the verified email for display, favourite trails and notification choices. We request only `openid email`; no Gmail, Drive or Contacts access.
- New accounts receive the browser's current trail choices. Existing accounts restore their saved choices, including on another phone. Account preferences are loaded when the app opens/reloads; concurrent edits use last-write-wins rather than live collaborative sync.
- Each phone/browser has a separate random device-token cookie and push subscription. Notification permission must be granted on each phone. Logging out removes that device's session/subscription; it preserves the account and browser's local trail list. Signing in again requires enabling notifications on that device again.
- Signing in with a different Google account revokes this browser's previous session/subscription. Pending local drafts from a different device session never overwrite the newly signed-in account.

## 1. Configure Google once

Use [Google Cloud Console](https://console.cloud.google.com/) with the website owner's Google account:

1. Create/select a project for Ladut. Google Cloud hosting, a VPS and a production Node server are not required.
2. In Google Auth Platform, configure Branding with the app name, support/developer contact and the authorized domain `wheino.com`. Prepare a public privacy policy describing the actual stored data and an account-data deletion/contact process before a public launch.
3. Set Audience to **External**. For broader scopes, follow Google’s test-user and production publication requirements. This app requests only `openid email`, which qualifies for the linked basic-identity exception; do not assume that exception applies if scopes change. Review branding, privacy information and any publication checks before promoting the service.
4. Create an OAuth client with type **Web application**. Set the authorized redirect URI to exactly:

   `https://ladut.wheino.com/api/auth.php`

   This is a server-side redirect flow, so a JavaScript origin is not needed. Do not use wildcard or shortened callback paths.

5. Save the client ID and client secret privately. Put them in the private backend configuration, never the frontend, Git, chat or a public release archive. Creating/copying a new secret in the browser is an owner setup step.

Google references: [OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect), [server authorization-code flow](https://developers.google.com/identity/protocols/oauth2/web-server), [PHP authentication library](https://github.com/googleapis/google-auth-library-php).

## 2. Database migration and private configuration

The existing Hostinger database and credentials can be reused. Back up the database first. Apply `server/migrations/002_google_accounts.sql` **once**, after the existing `001_devices.sql` schema. The new migration creates accounts and adds a nullable account reference to devices; it preserves existing rows. Historical anonymous devices cannot authenticate through the new account query. The old code-registration endpoint and CLI code-generation commands are removed; historical pairing tables can remain unused.

For a fresh full installation, apply 001, 002, 003 and 004 in order. Never run these migrations against an unrelated website database.

Add to the existing private `config.local.php` alongside `origin`, `database` and `vapidSubject`:

```php
'google' => [
    'clientId' => 'YOUR_CLIENT_ID.apps.googleusercontent.com',
    'clientSecret' => 'YOUR_CLIENT_SECRET',
],
```

The current private deployment reads the `web.client_id` and `web.client_secret` fields from ignored `storage/google-client.json` inside `config.local.php`; do not commit that download or include it in the generic release ZIP.

Preserve the existing database password and stable `storage/vapid.json`. These remain outside `public_html`. `origin` must be exactly `https://ladut.wheino.com` without a trailing slash. The PHP worker needs private write access to `storage/oauth-sessions/`; the app creates it with mode 700 for short-lived OAuth state/nonce/PKCE and initial preference storage. PHP session cleanup removes expired files; the application rejects pending logins after ten minutes regardless of file cleanup. Password and private push-key files use mode 600, and the private backend directory uses 700 on the verified Hostinger PHP account.

## 3. Package and deploy

```sh
composer install --working-dir=server --no-dev --no-interaction --prefer-dist
npm run package:hostinger
```

The ZIP includes the Google auth/RSA and Web Push dependencies, migrations, frontend, and `/api/auth.php`. It excludes private configuration, credentials, VAPID material and runtime storage. Preserve `config.local.php` and `storage/` on every update. Do not replace these with the package's empty storage folder.

Apply the migration, install the new backend/dependencies/public API files and frontend, then enable the Google configuration. Until Google configuration and push keys are present, `/api/device.php` reports `ready: false, signedIn: false`; the public trail-report endpoint remains independent, while the app prompts for sign-in. A missing migration fails closed with a generic unavailable response rather than creating an anonymous account.

## 4. Test on iPhone

1. Open the installed Ladut app from the Home Screen. Avoid signing in in a different Safari context. Retain the existing installation and local choices.
2. Under **Oma tili ja ilmoitukset**, tap **Kirjaudu Googlella**. Complete Google's account selection and return to the app. A new Ladut account is created automatically.
3. Verify that the correct email and favourite trails appear. On a second device, sign in with the same Google account and verify the saved trails return. Separately test a different Google account to check isolation. iPhone standalone redirect/cookie behaviour requires an actual device test; desktop tests alone do not establish it.
4. Tap **Ota ilmoitukset käyttöön**, accept the native permission prompt yourself, then tap **Lähetä testi-ilmoitus**. Verify the actual notification appears and opens the app when tapped. Push-provider acceptance is not proof of display.
5. Wait at least a minute before another test. Test background delivery with the app out of the foreground. Focus modes, permissions and connectivity affect delivery.
6. Test logout: that phone loses authenticated access and no longer has a server subscription, while account preferences survive signing in again.

No passwords or Google refresh/access tokens are persisted by the app. Google ID tokens are verified server-side for signature, audience, issuer, expiration, verified email and the login nonce. The authorization flow uses browser-bound, single-use state, a ten-minute deadline, and S256 PKCE. The app session cookie is Secure/HttpOnly/SameSite=Lax so it can arrive on Google's top-level callback; all API writes still require the exact Origin and JSON content type. Cookies and backend device authentication expire after a year. OAuth state is transient and never stored in localStorage. Logs omit identity claims, tokens, authorization codes and credential-bearing exceptions.

## Verification

```sh
npm test
npm run check:php
npm run test:php
npm run test:auth
npm run test:devices
npm run build
npm run format:check
```

The auth tests exercise the real Google verifier with locally signed RSA JWTs and mocked Google token/certificate HTTP responses. They do not simulate a successful Google account login in production. Device tests exercise SQLite and CI's isolated MySQL database: account isolation, shared preferences, separate phone subscriptions, switching, logout, session expiry, write protection and push cleanup.
