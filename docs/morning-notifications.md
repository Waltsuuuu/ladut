# Scheduled morning summaries

Deployed and activated on 2026-12-03. Hostinger runs the private CLI every minute. The first daily summary was accepted by the push service at **02:54:02 Europe/Helsinki** on the first attempt, and its display on iPhone was confirmed. A later cron run completed with zero new sends, confirming daily duplicate suppression. A test push remains separate from the daily scheduler.

Migration 003 is installed and the pre-migration database backup is saved in ignored private storage. The cron command invokes `bin/schedule.php` inside the installation’s private backend directory, with `* * * * *`. The successful cron heartbeat reports PHP **8.2.36** (the website PHP is 8.3). The private script and heartbeat return 404 from public website URLs, and live trail reports still return HTTP 200.

## Delivery behaviour

- A private PHP CLI job runs from Hostinger cron every minute. No VPS, browser timer, or public send endpoint is used.
- Morning summaries keep the selected delivery time even during the account’s change-alert quiet hours.
- Due time is interpreted in the account’s saved IANA timezone; legacy preferences default to `Europe/Helsinki`. Delivery starts on the first cron run at/after the chosen local time; provider/device delays are possible.
- Only signed-in, unexpired phone sessions with a stored push subscription and at least one trail with both `enabled` and `morning` selected are eligible.
- A unique database key on phone ID + local calendar date + timezone, together with a sent-in-local-day check, prevents duplicate daily summaries after clock/timezone edits or repeated cron runs. Reports do not need to change for tomorrow's summary to send. Test notifications are separate.
- A newly enabled phone can receive today's summary if the selected time has already passed. Downtime catches up only the current day; older pending jobs expire instead of backfilling past days.
- A skipped spring time in the saved timezone becomes due at the first later wall-clock time. Autumn's repeated hour still has the same daily delivery key.
- At most five delivery attempts use delays of 1, 5, 15 and 60 minutes. A 120-second database lease recovers interrupted work. An exclusive private file lock prevents cron overlap. Runtime and per-run work are bounded.
- Provider acceptance is recorded as sent; it is not proof of display on a phone. An interrupted worker after acceptance may retry, so exactly-once visible delivery cannot be guaranteed. A stable per-day notification tag reduces duplicate displays. The push TTL is at most an hour and never extends past the local day's end.
- Queued work rechecks current preferences, session, subscription and opt-out before sending, including after a slow source request. Disabling morning choices, unsubscribing or logging out cancels pending delivery. Moving the time later defers it without consuming an attempt.
- An expired subscription is removed only if it still matches the failed endpoint, so a newer subscription is retained.

## Content and privacy

The shared report cache/source is fetched only when there is pending eligible work. Selected trails retain source timestamps; data older than 48 hours, explicitly expired or over five minutes in the future is labelled old. Source-fetch fallback is labelled as cached. Complete source failure still produces an honest unavailable summary, rather than a false condition or silently skipping the day.

The app name is **Ladut** and the morning push title is **Ladut · Päivän latutilanne**. The push body shows up to four selected trails, fitting complete preview rows within a byte budget. An accurate +N footer counts every omitted trail, including rows omitted for length. iOS may further collapse or truncate its lock-screen display. The entire summary is stored privately in the delivery row and retained in the delivery API. The minimal UI redesign removes the duplicate **Viimeisin aamukooste** view; current conditions are shown in the home cards. Stored summaries are retained for 31 days. Session/device and account IDs scope all reads. Cron output and health metadata contain counters/times only, never email addresses, subscriptions, SQL errors or secrets.

Condition and maintenance alerts use the separate worker described in [change notifications](change-notifications.md). The morning summary stores source fingerprints so a covered report can be suppressed by that worker.

## Hostinger activation

1. Save a private database backup, then apply `server/migrations/003_morning_delivery.sql` once after 001 and 002.
2. Deploy updated `src/`, `bin/schedule.php`, bootstrap, public API entries and the React build. Preserve private configuration, Google credentials, VAPID keys and all existing runtime storage. Composer dependencies are unchanged.
3. Set `'morningDeliveryEnabled' => true` in the private configuration.
4. In Hostinger → Advanced → Cron Jobs, invoke `bin/schedule.php` using the absolute path to the existing private backend directory. Set minute/hour/day/month/weekday to `*` (every minute). Keep the existing backend path when updating an installation. The job evaluates each account’s saved timezone itself, independently of the cron host timezone.

5. Wait for a real scheduled execution and inspect Hostinger's output. A successful run atomically writes private `storage/scheduler-status.json`. The account API reports `scheduledDelivery: true` only with the enabled flag and a successful run within the last ten minutes. Do not mark the scheduler active by manually writing a heartbeat.
6. Confirm the full cron command, runtime PHP version, recent heartbeat and delivery status, then verify actual notification display on iPhone. If today's summary was already accepted, use a test push or test the next day; changing the time will not produce another daily summary today.

To pause unattended delivery, disable the private config flag or pause the cron job. The app then reports the timer inactive. No credentials belong in the command, public URLs, logs or Git.

## Verification

`npm run test:morning` runs scheduler scenarios on SQLite; CI repeats them on its isolated MySQL database. Tests cover daily uniqueness, unchanged next-day summaries, shared-account/multiple-phone delivery, pause/subscription settings, retries/backoff/limits, lease recovery, opt-out during fetch, expired endpoint replacement, unavailable/stale/fallback data, local midnight and both Helsinki DST transitions. A real private CLI integration verifies overlap locking and heartbeat activation without contacting any provider.

## Account timezone scheduling

The settings update removes the redundant “Suomen aikaa” captions. The daily-message help now says that the user receives a daily message about chosen trails and chooses them in each trail’s settings. Quiet-hour copy retains only deferred change alerts, the independent daily message and equal-times disabling.

Version-1 account preferences now contain a validated IANA `timeZone`, shared across devices. New local preferences start in the device’s named timezone. Old records without the field still mean `Europe/Helsinki`; neither signing in nor changing a trail silently reschedules them. Editing a delivery/quiet-hour time saves the editing device’s timezone for all three wall-clock times. If the stored zone differs, a small **Käytä tämän laitteen aikaa** action adopts the current zone without requiring a changed clock value. Opening settings or merely travelling does not change the stored schedule. Numeric offsets and ambiguous timezone abbreviations are rejected; named zones retain DST rules.

Both schedulers evaluate the saved zone. Each phone’s current local date, midnight expiry and push TTL are evaluated independently, so accounts on opposite sides of UTC midnight do not expire one another’s jobs. Morning delivery uses a phone/date/timezone unique key plus a sent-in-current-local-day guard; changing zones does not immediately resend an already delivered message, and the next day can still send even if its date label was used earlier in another timezone. Pending work from the previous timezone expires; retries recheck current preferences after source fetches. Skipped local times become due at the first later wall time; repeated times still deliver once. Daily summaries remain independent of change-alert quiet hours. Morning fingerprints suppress covered change alerts using the account’s actual local-day bounds, including after a timezone edit. Source-report timestamps continue to use Finnish local time.

Apply `005_schedule_timezones.sql` once after the existing delivery migrations, with scheduled work paused and a private database backup. This replaces the morning-delivery table with a copy that adds `time_zone` and the matching uniqueness key, preserving every historical summary, attempt count, lease and delivery timestamp. Existing rows receive `Europe/Helsinki`. Deploy the matching backend, bootstrap and frontend together; restart scheduled work only after migration and code are in place. Preference JSON needs no separate migration. Keep the backup until the upgraded system is verified. Deployed on 5 December 2026; see the [release verification](deployment.md#weather-and-local-time-settings-deployed-5-december-2026).

Automated checks cover timezone validation and account/device round trips, legacy defaults, different local dates in one run, account-local midnight expiry, zone edits with pending/sent work, next-day delivery, American spring/autumn DST, fractional offsets and Lord Howe’s half-hour DST, provider TTL, morning/change duplicate suppression, and preservation of existing rows during migration. The existing suites also run unchanged Finnish-time scenarios; CI repeats database tests on isolated MySQL. Actual device delivery in another timezone remains a separate integration check.
