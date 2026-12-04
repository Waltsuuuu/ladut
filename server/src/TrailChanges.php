<?php

declare(strict_types=1);

namespace Ladut;

use DateTimeImmutable;
use DateTimeZone;

final class TrailChanges
{
    public static function selected(array $preferences): array
    {
        $selected = [];
        foreach ($preferences['trails'] as $trail) {
            if (!$trail['notifications']['enabled']) continue;
            foreach (['condition', 'maintenance'] as $kind) {
                if ($trail['notifications'][$kind]) $selected[$trail['trailId']][$kind] = true;
            }
        }
        return $selected;
    }

    public static function time(array $report): string
    {
        return ReportMapper::date($report['reportedAt']);
    }

    public static function value(array $report): string
    {
        return hash('sha256', json_encode([$report['value'], $report['quality']], JSON_THROW_ON_ERROR));
    }

    public static function fingerprint(array $report): string
    {
        return hash('sha256', self::time($report) . ':' . self::value($report));
    }

    public static function fresh(array $report, DateTimeImmutable $now): bool
    {
        $at = (new DateTimeImmutable($report['reportedAt']))->getTimestamp();
        return $at <= $now->getTimestamp() + 300 && $at >= $now->getTimestamp() - 48 * 3600
            && ($report['expiresAt'] === null || new DateTimeImmutable($report['expiresAt']) > $now);
    }

    public static function nextAllowed(DateTimeImmutable $now, array $preferences = []): int
    {
        $at = $now->getTimestamp();
        foreach (self::quietIntervals($now, $preferences) as [$start, $end]) {
            if ($at >= $start && $at < $end) return $end;
        }
        return $at;
    }

    /** Keep an undelivered push from waiting in the provider queue into quiet hours. */
    public static function deliveryTtl(DateTimeImmutable $now, array $preferences = []): int
    {
        $at = $now->getTimestamp();
        if (self::nextAllowed($now, $preferences) > $at) return 0;
        $ttl = 3600;
        foreach (self::quietIntervals($now, $preferences) as [$start, $end]) {
            if ($start > $at) $ttl = min($ttl, $start - $at);
        }
        return $ttl;
    }

    private static function quietIntervals(DateTimeImmutable $now, array $preferences): array
    {
        $start = $preferences['quietStart'] ?? '22:00';
        $end = $preferences['quietEnd'] ?? '07:00';
        if ($start === $end) return []; // Equal times disable quiet hours.
        $today = new DateTimeImmutable(MorningSummary::local($now, $preferences)->format('Y-m-d'), new DateTimeZone('UTC'));
        $intervals = [];
        foreach ([-1, 0, 1] as $days) {
            $date = $today->modify("$days days");
            $endDate = $start > $end ? $date->modify('+1 day') : $date;
            $intervals[] = [self::boundary($date->format('Y-m-d'), $start, false, $preferences['timeZone'] ?? 'Europe/Helsinki'), self::boundary($endDate->format('Y-m-d'), $end, true, $preferences['timeZone'] ?? 'Europe/Helsinki')];
        }
        return $intervals;
    }

    /** A repeated hour uses the earliest start and latest end; a skipped boundary moves to the clock jump. */
    private static function boundary(string $date, string $time, bool $isEnd, string $timeZone): int
    {
        $zone = new DateTimeZone($timeZone);
        $wall = (new DateTimeImmutable("$date $time", new DateTimeZone('UTC')))->getTimestamp();
        $transitions = $zone->getTransitions($wall - 86400, $wall + 86400);
        $matches = [];
        foreach (array_unique(array_column($transitions, 'offset')) as $offset) {
            $candidate = $wall - $offset;
            if ((new DateTimeImmutable('@' . $candidate))->setTimezone($zone)->format('Y-m-d H:i') === "$date $time") $matches[] = $candidate;
        }
        if ($matches !== []) return $isEnd ? max($matches) : min($matches);
        for ($i = 1; $i < count($transitions); ++$i) {
            $before = $transitions[$i]['ts'] + $transitions[$i - 1]['offset'];
            $after = $transitions[$i]['ts'] + $transitions[$i]['offset'];
            if ($wall >= $before && $wall < $after) return $transitions[$i]['ts'];
        }
        throw new \RuntimeException('Quiet-hour boundary could not be resolved');
    }

    public static function payload(string $name, string $trailId, array $jobs): array
    {
        $lines = [mb_substr($name, 0, 100)]; $keys = []; $kinds = [];
        foreach ($jobs as $job) {
            $report = json_decode($job['report'], true, 16, JSON_THROW_ON_ERROR);
            $kinds[$job['kind']] = $report; $keys[] = $job['fingerprint'];
            $lines[] = ($job['kind'] === 'condition' ? 'Kunto: ' : 'Huolto: ') . mb_substr($report['label'], 0, 100)
                . ' · ' . MorningSummary::local(new DateTimeImmutable($report['reportedAt']))->format('j.n.Y H:i');
        }
        sort($keys);
        $title = count($kinds) > 1 ? 'Latutilanne muuttui' : (isset($kinds['condition']) ? 'Kunto muuttui'
            : (($kinds['maintenance']['value'] ?? '') === 'maintenance_finished' ? 'Latu huollettu' : 'Huoltotieto päivitetty'));
        return ['title' => 'Ladut · ' . $title, 'body' => implode("\n", $lines), 'url' => '/?trail=' . rawurlencode($trailId),
            'tag' => 'change-' . $trailId . '-' . substr(hash('sha256', implode(':', $keys)), 0, 20)];
    }
}
