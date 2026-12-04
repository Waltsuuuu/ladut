<?php

declare(strict_types=1);

namespace Ladut;

use DateTimeImmutable;
use DateTimeZone;

final class MorningSummary
{
    public static function local(DateTimeImmutable $now, array $preferences = []): DateTimeImmutable
    {
        return $now->setTimezone(new DateTimeZone($preferences['timeZone'] ?? 'Europe/Helsinki'));
    }

    public static function dayBounds(DateTimeImmutable $now, array $preferences = []): array
    {
        $start = self::local($now, $preferences)->setTime(0, 0);
        return [$start->getTimestamp(), $start->modify('+1 day')->getTimestamp()];
    }

    public static function selected(array $preferences): array
    {
        return array_values(array_filter($preferences['trails'], static fn(array $trail): bool => $trail['notifications']['enabled'] && $trail['notifications']['morning']));
    }

    public static function due(array $preferences, DateTimeImmutable $now): bool
    {
        // Lexical local wall-clock comparison handles both occurrences in autumn,
        // and a skipped spring time becomes due at the first later wall-clock time.
        return self::local($now, $preferences)->format('H:i') >= $preferences['morningTime'] && self::selected($preferences) !== [];
    }

    public static function build(array $preferences, array $catalogue, ?array $snapshot, DateTimeImmutable $now): array
    {
        $reports = array_column($snapshot['reports'] ?? [], null, 'id');
        $rows = [];
        foreach (self::selected($preferences) as $trail) {
            $id = $trail['trailId'];
            $report = $reports[$id] ?? null;
            $condition = $report['condition'] ?? null;
            $label = 'Ei kuntotietoa saatavilla';
            $detail = $label;
            if ($condition !== null) {
                $reported = new DateTimeImmutable($condition['reportedAt']);
                $expires = isset($condition['expiresAt']) ? new DateTimeImmutable($condition['expiresAt']) : null;
                $stale = $now->getTimestamp() - $reported->getTimestamp() > 48 * 3600
                    || $reported->getTimestamp() > $now->getTimestamp() + 300 || ($expires !== null && $expires <= $now);
                $label = $condition['label'] . ($stale ? ' (vanha tieto)' : '');
                $detail = $label . ' · raportti ' . self::local($reported)->format('j.n.Y H:i');
            }
            $maintenance = $report['maintenance'] ?? null;
            if ($maintenance !== null) {
                $detail .= ' · viimeisin huoltotieto ' . self::local(new DateTimeImmutable($maintenance['reportedAt']))->format('j.n.Y H:i');
            }
            $rows[] = ['trailId' => $id, 'name' => $catalogue[$id]['name'], 'condition' => $label, 'detail' => $detail, 'reportKeys' => ['condition' => $condition ? TrailChanges::fingerprint($condition) : null, 'maintenance' => $maintenance ? TrailChanges::fingerprint($maintenance) : null]];
        }
        return [
            'date' => self::local($now, $preferences)->format('Y-m-d'),
            'timeZone' => $preferences['timeZone'] ?? 'Europe/Helsinki',
            'createdAt' => $now->format(DATE_ATOM),
            'isFallback' => $snapshot['isFallback'] ?? false,
            'unavailable' => $snapshot === null,
            'rows' => $rows,
        ];
    }

    public static function payload(array $summary): array
    {
        $prefix = $summary['unavailable'] ? 'Latutietojen haku ei onnistunut. ' : ($summary['isFallback'] ? 'Päivitys ei onnistunut; välimuistitiedot. ' : '');
        $lines = [];
        $used = strlen($prefix);
        foreach (array_slice($summary['rows'], 0, 4) as $row) {
            $line = mb_substr($row['name'], 0, 65) . ': ' . mb_substr($row['detail'], 0, 160);
            // Keep complete preview rows and reserve room for the omitted-trail count.
            if ($used + strlen($line) + 1 > 1100) break;
            $lines[] = $line;
            $used += strlen($line) + 1;
        }
        $remaining = count($summary['rows']) - count($lines);
        $extra = $remaining > 0 ? "\n+" . $remaining . ' muuta latua sovelluksessa.' : '';
        return [
            'title' => 'Ladut · Päivän latutilanne',
            'body' => $prefix . implode("\n", $lines) . $extra,
            'url' => '/?view=morning',
            'tag' => 'morning-' . $summary['date'],
        ];
    }
}
