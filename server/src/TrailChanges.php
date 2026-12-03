<?php

declare(strict_types=1);

namespace AntinLadut;

use DateTimeImmutable;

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

    public static function nextAllowed(DateTimeImmutable $now): int
    {
        $local = MorningSummary::local($now);
        if ($local->format('H:i') < '07:00') return $local->setTime(7, 0)->getTimestamp();
        if ($local->format('H:i') >= '22:00') return $local->modify('tomorrow')->setTime(7, 0)->getTimestamp();
        return $now->getTimestamp();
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
