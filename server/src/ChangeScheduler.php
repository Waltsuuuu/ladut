<?php

declare(strict_types=1);

namespace AntinLadut;

use Closure;
use DateTimeImmutable;
use Throwable;

final class ChangeScheduler
{
    public function __construct(private ChangeStore $store, private MorningStore $phones, private array $catalogue, private Closure $reports, private Closure $send)
    {
    }

    public function run(DateTimeImmutable $now, ?float $deadline = null): array
    {
        $deadline ??= microtime(true) + 40;
        $started = microtime(true); $at = $now->getTimestamp();
        $counts = ['seeded' => 0, 'queued' => 0, 'sent' => 0, 'retry' => 0, 'cancelled' => 0, 'failed' => 0, 'sourceUnavailable' => 0];
        $known = array_fill_keys(array_keys($this->catalogue), true);
        $this->store->cleanup($at);
        $devices = []; $selections = [];
        foreach ($this->phones->devices($at) as $device) {
            try {
                $prefs = DeviceInput::preferences(json_decode($device['preferences'], true, 32, JSON_THROW_ON_ERROR), $known);
                $selected = TrailChanges::selected($prefs);
                $this->store->prune($device['id'], $selected);
                if ($selected !== []) { $devices[] = $device; $selections[$device['id']] = $selected; }
            } catch (Throwable) { /* One invalid phone must not block other phones. */ }
        }
        $snapshot = null;
        if ($devices !== [] && microtime(true) < $deadline) {
            try {
                $candidate = ($this->reports)($now);
                if (!($candidate['isFallback'] ?? true)) $snapshot = $candidate;
            } catch (Throwable) { /* No event detection from unavailable source data. */ }
            if ($snapshot === null) ++$counts['sourceUnavailable'];
        }
        $reports = array_column($snapshot['reports'] ?? [], null, 'id');
        if ($snapshot !== null) {
            foreach ($devices as $device) {
                if (microtime(true) >= $deadline) break;
                foreach ($selections[$device['id']] as $trailId => $kinds) {
                    foreach ($kinds as $kind => $_) {
                        $result = $this->store->observe($device, (string) $trailId, $kind, $reports[$trailId][$kind] ?? null, $now);
                        if (isset($counts[$result])) ++$counts[$result];
                    }
                }
            }
        }
        for ($processed = 0; $processed < 100 && microtime(true) < $deadline; ++$processed) {
            $jobs = $this->store->claim($at);
            if ($jobs === []) break;
            $active = [];
            try {
                $device = $this->phones->device($jobs[0]['device_id'], $at);
                $prefs = $device ? DeviceInput::preferences(json_decode($device['preferences'], true, 32, JSON_THROW_ON_ERROR), $known) : null;
                $selected = $prefs ? TrailChanges::selected($prefs) : [];
                foreach ($jobs as $job) {
                    if ($device === null || $device['subscription'] === null || $device['account_id'] !== $job['account_id'] || !isset($selected[$job['trail_id']][$job['kind']])) {
                        $this->store->finish($job, 'cancelled', $at); ++$counts['cancelled']; continue;
                    }
                    if ($snapshot === null) {
                        $this->store->finish($job, 'pending', $at, $at + 60, true); continue;
                    }
                    $current = $reports[$job['trail_id']][$job['kind']] ?? null;
                    $previous = json_decode($job['report'], true, 16, JSON_THROW_ON_ERROR);
                    $matches = $current !== null && ($job['kind'] === 'maintenance'
                        ? TrailChanges::fingerprint($current) === $job['fingerprint']
                        : TrailChanges::value($current) === TrailChanges::value($previous) && TrailChanges::time($current) >= TrailChanges::time($previous));
                    if (!$matches || !TrailChanges::fresh($current, $now) || !TrailChanges::fresh($previous, $now)
                        || $this->store->covered($device['id'], $job['trail_id'], $job['kind'], TrailChanges::fingerprint($current), $now)) {
                        $this->store->finish($job, 'cancelled', $at); ++$counts['cancelled']; continue;
                    }
                    $active[] = $job;
                }
                if ($active === []) continue;
                // Recheck immediately before sending, after any source/database work.
                $latest = $this->phones->device($device['id'], $at);
                if ($latest === null || $latest['account_id'] !== $device['account_id'] || $latest['subscription'] !== $device['subscription'] || $latest['preferences'] !== $device['preferences']) {
                    foreach ($active as $job) $this->store->finish($job, 'pending', $at, $at + 60, true);
                    continue;
                }
                $sendingAt = $now->modify('+' . (int) (microtime(true) - $started) . ' seconds');
                $allowed = TrailChanges::nextAllowed($sendingAt);
                if ($allowed > $sendingAt->getTimestamp()) {
                    foreach ($active as $job) $this->store->finish($job, 'pending', $at, $allowed, true);
                    continue;
                }
                $end = MorningSummary::local($sendingAt)->setTime(22, 0)->getTimestamp();
                $ttl = min(3600, $end - $sendingAt->getTimestamp(), min(array_column($active, 'expires_at')) - $sendingAt->getTimestamp());
                if ($ttl <= 0) {
                    foreach ($active as $job) $this->store->finish($job, 'failed', $at);
                    ++$counts['failed']; continue;
                }
                $subscription = DeviceInput::subscription(json_decode($device['subscription'], true, 16, JSON_THROW_ON_ERROR));
                $trailId = $active[0]['trail_id'];
                $result = ($this->send)($subscription, TrailChanges::payload($this->catalogue[$trailId]['name'], $trailId, $active), $ttl);
                if ($result['success']) {
                    foreach ($active as $job) $this->store->finish($job, 'sent', $at);
                    ++$counts['sent'];
                } elseif ($result['expired']) {
                    $this->phones->removeExpiredSubscription($device['id'], $device['subscription']);
                    foreach ($active as $job) $this->store->finish($job, 'cancelled', $at);
                    ++$counts['cancelled'];
                } else $this->retry($active, $at, $counts);
            } catch (Throwable) { $this->retry($active ?: $jobs, $at, $counts); }
        }
        return $counts;
    }

    private function retry(array $jobs, int $at, array &$counts): void
    {
        foreach ($jobs as $job) {
            $failed = $job['attempts'] >= 5;
            $next = $at + [60, 300, 900, 3600, 3600][$job['attempts'] - 1];
            $next = TrailChanges::nextAllowed(new DateTimeImmutable('@' . $next));
            $this->store->finish($job, $failed ? 'failed' : 'pending', $at, $next);
            ++$counts[$failed ? 'failed' : 'retry'];
        }
    }
}
