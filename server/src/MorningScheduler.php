<?php

declare(strict_types=1);

namespace Ladut;

use Closure;
use DateTimeImmutable;
use Throwable;

final class MorningScheduler
{
    public function __construct(private MorningStore $store, private array $catalogue, private Closure $reports, private Closure $send)
    {
    }

    public function run(DateTimeImmutable $now, ?float $deadline = null): array
    {
        $deadline ??= microtime(true) + 40;
        $at = $now->getTimestamp();
        $known = array_fill_keys(array_keys($this->catalogue), true);
        $counts = ['sent' => 0, 'retry' => 0, 'cancelled' => 0, 'failed' => 0];
        $this->store->cleanup($at);
        foreach ($this->store->devices($at) as $device) {
            try {
                $preferences = DeviceInput::preferences(json_decode($device['preferences'], true, 32, JSON_THROW_ON_ERROR), $known);
                $date = MorningSummary::local($now, $preferences)->format('Y-m-d');
                $this->store->expire($device['id'], $date, $preferences['timeZone'], $at);
                if (MorningSummary::due($preferences, $now)) $this->store->enqueue($device, $date, $at, MorningSummary::dayBounds($now, $preferences), $preferences['timeZone']);
            } catch (Throwable) { /* A corrupt preference record must not block other phones. */ }
        }
        $snapshot = null; $loaded = false;
        // Bound runtime below the next one-minute cron tick; remaining jobs wait safely.
        $started = microtime(true);
        for ($processed = 0; $processed < 100 && microtime(true) < $deadline; ++$processed) {
            $job = $this->store->claim(null, $at);
            if ($job === null) break;
            try {
                $device = $this->store->device($job['device_id'], $at);
                if ($device === null || $device['subscription'] === null || $device['account_id'] !== $job['account_id']) {
                    $this->store->finish($job, 'cancelled', $at); ++$counts['cancelled']; continue;
                }
                $preferences = DeviceInput::preferences(json_decode($device['preferences'], true, 32, JSON_THROW_ON_ERROR), $known);
                $date = MorningSummary::local($now, $preferences)->format('Y-m-d');
                if ($job['local_date'] !== $date || $job['time_zone'] !== $preferences['timeZone']) {
                    $this->store->finish($job, 'failed', $at); ++$counts['failed']; continue;
                }
                if (MorningSummary::selected($preferences) === []) {
                    $this->store->finish($job, 'cancelled', $at); ++$counts['cancelled']; continue;
                }
                if (!MorningSummary::due($preferences, $now)) { $this->store->defer($job, $at); continue; }
                if (!$loaded) {
                    try { $snapshot = ($this->reports)($now); } catch (Throwable) { $snapshot = null; }
                    $loaded = true;
                }
                // Recheck after a potentially slow source fetch so logout/opt-out wins.
                $current = $this->store->device($job['device_id'], $at);
                if ($current === null || $current['subscription'] === null) {
                    $this->store->finish($job, 'cancelled', $at); ++$counts['cancelled']; continue;
                }
                if ($current['preferences'] !== $device['preferences'] || $current['subscription'] !== $device['subscription']) {
                    $this->store->defer($job, $at); continue;
                }
                $summary = MorningSummary::build($preferences, $this->catalogue, $snapshot, $now);
                $this->store->summary($job, $summary);
                $subscription = DeviceInput::subscription(json_decode($device['subscription'], true, 16, JSON_THROW_ON_ERROR));
                $sendingAt = $now->modify('+' . (int) (microtime(true) - $started) . ' seconds');
                if (MorningSummary::local($sendingAt, $preferences)->format('Y-m-d') !== $date) {
                    $this->store->finish($job, 'failed', $at); ++$counts['failed']; continue;
                }
                $midnight = MorningSummary::local($sendingAt, $preferences)->modify('tomorrow')->setTime(0, 0)->getTimestamp();
                $result = ($this->send)($subscription, MorningSummary::payload($summary), min(3600, $midnight - $sendingAt->getTimestamp()));
                if ($result['success']) {
                    $this->store->finish($job, 'sent', $at); ++$counts['sent'];
                } elseif ($result['expired']) {
                    $this->store->removeExpiredSubscription($device['id'], $device['subscription']);
                    $this->store->finish($job, 'cancelled', $at); ++$counts['cancelled'];
                } else {
                    $this->retry($job, $at, $counts);
                }
            } catch (Throwable) {
                $this->retry($job, $at, $counts);
            }
        }
        return $counts;
    }

    private function retry(array $job, int $now, array &$counts): void
    {
        $failed = $job['attempts'] >= 5;
        $delay = [60, 300, 900, 3600, 3600][$job['attempts'] - 1];
        $this->store->finish($job, $failed ? 'failed' : 'pending', $now, $now + $delay);
        ++$counts[$failed ? 'failed' : 'retry'];
    }
}
