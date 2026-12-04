# Grooming and condition-change notifications

Change alerts run in the same private Hostinger cron job as the morning summary. Migration `004_change_alerts.sql` and the private `changeDeliveryEnabled` flag enable the worker. The frontend has independent **Uusi huoltotieto** and **Kunto muuttuu** switches under each trail’s gear. The master switch pauses all notifications for that trail.

## Behaviour

- The first successful scan establishes each subscribed phone’s baseline without sending historical reports. New subscriptions, newly enabled kinds and re-added trails also start with a baseline.
- A new condition value or quality triggers an alert. A newer timestamp with the same condition does not. New maintenance timestamps trigger an alert even when the maintenance value remains the same. Source labels and timestamps are preserved; grooming is never inferred from condition.
- Only fresh, non-fallback source data is used for detection. Reports older than 48 hours, explicitly expired or over five minutes in the future do not trigger alerts. Older source observations do not roll the baseline backwards. Source failures leave the last baseline intact.
- Each account chooses its quiet-hour start/end in settings, interpreted in **Europe/Helsinki**, with **22:00–07:00** as the default. Start is inclusive and end is exclusive; daytime and overnight ranges are supported. Equal times disable quiet hours. Change alerts wait until the range ends, while morning summaries retain their independently chosen delivery time. During the autumn repeated hour, quiet time begins at the first occurrence of its start and ends at the last occurrence of its end. A spring boundary in the skipped hour moves to the clock jump (04:00). Newer pending reports supersede older ones for the same trail and kind. Condition and maintenance events ready together are combined into one notification per phone/trail.
- The morning worker runs first. Morning summaries record exact source fingerprints. A change already covered by that phone’s successful morning summary does not produce a second alert. Other phones have independent delivery state.
- A durable outbox and unique phone/trail/kind/fingerprint key suppress repeat sends. Pending jobs retry up to five times with 1, 5, 15 and 60 minute delays. Retries recheck the current saved quiet hours immediately before sending. Quiet deferrals do not consume a push attempt and are rechecked every minute so shortening or extending the saved range affects pending work. A 120-second lease recovers interrupted work; a shared private file lock prevents cron overlap.
- Phone session, subscription, trail membership and per-kind opt-out are checked again before sending. Expired push endpoints are removed only if they have not been replaced. Pending jobs expire after 24 hours; history is retained for 31 days.
- A pending alert requires the current source report to still agree with its event. Source outages defer pending alerts without consuming a push attempt. Removed or superseded reports are cancelled.
- Push-provider acceptance is recorded as sent, not proof of display on iPhone. A crash after provider acceptance can cause a retry; stable notification tags reduce duplicate display but cannot guarantee exactly-once presentation. Push TTL is capped at an hour, the job expiry, and the account's next quiet-hour start.

The CLI shares a 45-second work budget between morning and change delivery. Source polling shares the existing five-minute report cache. The worker does not need a browser, public send endpoint, Node server or VPS. This is designed for modest shared-hosting traffic; throughput at large scale has not been measured.

## Activation

1. Save a private database backup.
2. Apply migration 004 once, after 001–003.
3. Deploy updated `src/`, `bootstrap.php`, `bin/schedule.php` and the frontend. Preserve private credentials, VAPID keys and runtime data.
4. Add `'changeDeliveryEnabled' => true` to private `config.local.php`. The existing one-minute cron command remains unchanged. Morning and change delivery can be enabled independently.
5. Verify the cron heartbeat includes `counts.changes`. The signed-in device API reports `changeDelivery: true` only while the enabled change worker has a recent successful heartbeat.
6. Confirm the first pass seeds baselines without sending old reports. A real city report change is needed for an end-to-end live change-alert check; never fabricate a live condition change to force one.

## Updating an existing installation for configurable quiet hours

Deploy the frontend and updated private PHP source together. No new SQL migration, cron command or configuration flag is required. `quietStart` and `quietEnd` are validated `HH:mm` fields in the existing account preference JSON (version 1). Missing fields retain the previous 22:00–07:00 policy; malformed values are rejected. Saving settings persists the fields for all devices on that account. Test notifications remain user-triggered and are not delayed by quiet hours.

The local implementation passes preference validation/round-trip and account isolation tests, custom overnight/daytime scheduling, disabled quiet hours, edits during pending work and source fetch, retry attempt preservation, TTL bounds, default/custom DST boundaries, and morning-summary independence. The compatible backend/frontend release was deployed on 4 December 2026, with a successful real heartbeat from both workers and existing preferences preserved. Actual phone delivery under custom hours remains unverified. See the [deployment record](deployment.md#espoo-and-interface-update-deployed-4-december-2026).

## Tests

`npm run test:changes` exercises baseline seeding, exact changes, grooming timestamps, combined alerts, opt-outs, repeat suppression, shared-account phones, source failures/fallback, report freshness, out-of-order data, quiet hours/DST, morning suppression, retries, expired subscriptions and lease recovery. CI repeats these scenarios on isolated MySQL. The morning suite also runs the actual private CLI with both workers enabled in a temporary SQLite installation.

## Production verification

Deployed on 3 December 2026 after a private database backup and migration 004. The existing cron produced a successful heartbeat at 16:41 Helsinki time with `counts.changes` and no worker failures. The database contained six initial tracking baselines and no change deliveries, confirming that activation did not enqueue historical reports. The deployed frontend assets matched the local build, the public trail API returned 154 reports, and private configuration and heartbeat paths returned 404 over the public website. The runtime config was restricted to mode 600.

The first naturally occurring source change has not yet been verified end to end on iPhone. Earlier test pushes and morning summaries were confirmed on the device; they do not establish that a real change-triggered notification has been displayed.

## Account-local schedules

The settings update saves a named account timezone when a user edits a schedule. Quiet intervals, DST boundaries, pending retries and provider TTL use that zone; morning-summary suppression uses the same local-day bounds. Older preferences retain `Europe/Helsinki` until edited. See [account timezone scheduling](morning-notifications.md#account-timezone-scheduling) for migration 005, settings behaviour and verification. Deployed on 5 December 2026; see the [release verification](deployment.md#weather-and-local-time-settings-deployed-5-december-2026).
