# Scheduled morning summaries

Deployed and activated on 2026-12-03. Hostinger runs the private CLI every minute. The first daily summary was accepted by the push service at **02:54:02 Europe/Helsinki** on the first attempt, and the owner confirmed it appeared on iPhone. A later cron run completed with zero new sends, confirming daily duplicate suppression. A test push remains separate from the daily scheduler.

Migration 003 is installed and the pre-migration database backup is saved in ignored private storage. The actual command is `/usr/bin/php /home/u715470332/domains/ladut.wheino.com/antin-ladut-backend/bin/schedule.php` with `* * * * *`. The successful cron heartbeat reports PHP **8.2.36** (the website PHP is 8.3). The private script and heartbeat return 404 from public website URLs, and live trail reports still return HTTP 200.

## Delivery behaviour

- A private PHP CLI job runs from Hostinger cron every minute. No VPS, browser timer, or public send endpoint is used.
- Due time is interpreted in `Europe/Helsinki`. Delivery starts on the first cron run at/after the chosen local time; provider/device delays are possible.
- Only signed-in, unexpired phone sessions with a stored push subscription and at least one trail with both `enabled` and `morning` selected are eligible.
- A unique database key on phone ID + local calendar date prevents a second scheduled summary that day, even after changing the time or rerunning cron. Reports do not need to change for tomorrow's summary to send. Test notifications are separate.
- A newly enabled phone can receive today's summary if the selected time has already passed. Downtime catches up only the current day; older pending jobs expire instead of backfilling past days.
- Helsinki's skipped spring time becomes due at the first later wall-clock time. Autumn's repeated hour still has the same daily delivery key.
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
4. In Hostinger → Advanced → Cron Jobs, choose PHP and enter the script path relative to the shown `/home/u715470332/` prefix:

   `domains/ladut.wheino.com/antin-ladut-backend/bin/schedule.php`

   The domain's physical directory `/home/u715470332/domains/ladut.wheino.com` was verified in the FTP Accounts dashboard. The cron command prefix displayed by Hostinger is `/usr/bin/php /home/u715470332/`. Set minute/hour/day/month/weekday to `*` (every minute). This job evaluates Helsinki time itself, independently of the cron host timezone.

5. Wait for a real scheduled execution and inspect Hostinger's output. A successful run atomically writes private `storage/scheduler-status.json`. The account API reports `scheduledDelivery: true` only with the enabled flag and a successful run within the last ten minutes. Do not mark the scheduler active by manually writing a heartbeat.
6. Confirm the full cron command, runtime PHP version, recent heartbeat and delivery status, then verify actual notification display on iPhone. If today's summary was already accepted, use a test push or test the next day; changing the time will not produce another daily summary today.

To pause unattended delivery, disable the private config flag or pause the cron job. The app then reports the timer inactive. No credentials belong in the command, public URLs, logs or Git.

## Verification

`npm run test:morning` runs scheduler scenarios on SQLite; CI repeats them on its isolated MySQL database. Tests cover daily uniqueness, unchanged next-day summaries, shared-account/multiple-phone delivery, pause/subscription settings, retries/backoff/limits, lease recovery, opt-out during fetch, expired endpoint replacement, unavailable/stale/fallback data, local midnight and both Helsinki DST transitions. A real private CLI integration verifies overlap locking and heartbeat activation without contacting any provider.
