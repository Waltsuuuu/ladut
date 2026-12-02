<?php

declare(strict_types=1);

namespace AntinLadut;

use DateTimeImmutable;
use DateTimeZone;
use RuntimeException;

final class ReportMapper
{
    public static function date(mixed $value): ?string
    {
        if ($value === null) {
            return null;
        }
        if (!is_string($value) || !preg_match('/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:?\d{2})$/D', $value)) {
            throw new RuntimeException('Invalid source timestamp');
        }
        $date = new DateTimeImmutable($value);
        $errors = DateTimeImmutable::getLastErrors();
        if ($errors !== false && ($errors['warning_count'] || $errors['error_count'])) {
            throw new RuntimeException('Invalid source date');
        }
        return $date->setTimezone(new DateTimeZone('UTC'))->format('Y-m-d\TH:i:s.uP');
    }

    /** Keep source values and timestamps separate; never infer grooming from condition. */
    public static function map(array $page): array
    {
        if (!isset($page['results'], $page['count']) || !is_array($page['results']) || !array_is_list($page['results'])
            || $page['results'] === [] || $page['count'] !== count($page['results']) || !array_key_exists('next', $page) || $page['next'] !== null) {
            throw new RuntimeException('Incomplete source response');
        }
        $reports = [];
        $seen = [];
        foreach ($page['results'] as $unit) {
            if (!is_array($unit) || !isset($unit['id']) || !is_int($unit['id']) || $unit['id'] <= 0
                || isset($seen[$unit['id']]) || !isset($unit['observations']) || !is_array($unit['observations']) || !array_is_list($unit['observations'])) {
                throw new RuntimeException('Invalid source unit');
            }
            $seen[$unit['id']] = true;
            $latest = [];
            foreach ($unit['observations'] as $observation) {
                if (!is_array($observation) || !isset($observation['property']) || !is_string($observation['property'])) {
                    throw new RuntimeException('Invalid observation');
                }
                $property = $observation['property'];
                if (!in_array($property, ['ski_trail_condition', 'ski_trail_maintenance', 'notice'], true)) {
                    continue;
                }
                $reportedAt = self::date($observation['time'] ?? null);
                if ($reportedAt === null) {
                    throw new RuntimeException('Missing report timestamp');
                }
                $entry = [
                    'reportedAt' => $reportedAt,
                    'expiresAt' => self::date($observation['expiration_time'] ?? null),
                ];
                if ($property === 'notice') {
                    $text = $observation['value']['fi'] ?? null;
                    if (!is_string($text)) {
                        throw new RuntimeException('Invalid notice');
                    }
                    $entry['text'] = mb_substr($text, 0, 2000);
                } else {
                    $label = $observation['name']['fi'] ?? null;
                    $value = $observation['value'] ?? null;
                    if (!is_string($label) || !is_string($value)) {
                        throw new RuntimeException('Invalid report value');
                    }
                    $entry['label'] = mb_substr($label, 0, 200);
                    $entry['value'] = mb_substr($value, 0, 200);
                    $entry['quality'] = in_array($observation['quality'] ?? null, ['good', 'satisfactory', 'unusable', 'unknown'], true)
                        ? $observation['quality'] : 'unknown';
                }
                // The API is not assumed to be ordered. Compare normalized UTC times.
                if (!isset($latest[$property]) || $reportedAt > $latest[$property]['reportedAt']) {
                    $latest[$property] = $entry;
                }
            }
            $reports[] = [
                'id' => (string) $unit['id'],
                'condition' => $latest['ski_trail_condition'] ?? null,
                'maintenance' => $latest['ski_trail_maintenance'] ?? null,
                'notice' => $latest['notice'] ?? null,
            ];
        }
        return $reports;
    }
}
