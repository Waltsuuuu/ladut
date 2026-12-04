<?php

declare(strict_types=1);

namespace Ladut;

use Closure;
use DateTimeImmutable;
use RuntimeException;
use Throwable;

final class TrailDetails
{
    public function __construct(private string $storage, private Closure $get)
    {
    }

    public static function fetchJson(string $url): array
    {
        $curl = curl_init($url);
        if ($curl === false) {
            throw new RuntimeException('Detail client unavailable');
        }
        $body = '';
        curl_setopt_array($curl, [
            CURLOPT_CONNECTTIMEOUT => 2,
            CURLOPT_TIMEOUT => 6,
            CURLOPT_FOLLOWLOCATION => false,
            CURLOPT_PROTOCOLS => CURLPROTO_HTTPS,
            CURLOPT_HTTPHEADER => ['Accept: application/json'],
            CURLOPT_USERAGENT => 'Ladut/0.1 (public ski trail details)',
            CURLOPT_WRITEFUNCTION => static function ($handle, string $chunk) use (&$body): int {
                if (strlen($body) + strlen($chunk) > 2_000_000) {
                    return 0;
                }
                $body .= $chunk;
                return strlen($chunk);
            },
        ]);
        try {
            if (curl_exec($curl) === false || curl_getinfo($curl, CURLINFO_RESPONSE_CODE) !== 200) {
                throw new RuntimeException('Detail source unavailable');
            }
            $json = json_decode($body, true, 64, JSON_THROW_ON_ERROR);
            if (!is_array($json)) {
                throw new RuntimeException('Invalid detail source');
            }
            return $json;
        } finally {
            curl_close($curl);
        }
    }

    public static function unit(array $unit, string $id): array
    {
        if ((string) ($unit['id'] ?? '') !== $id || ($unit['location']['type'] ?? null) !== 'Point') {
            throw new RuntimeException('Wrong trail location');
        }
        $point = $unit['location']['coordinates'] ?? [];
        if (!is_array($point) || count($point) < 2 || !is_numeric($point[0]) || !is_numeric($point[1])
            || $point[0] < 19 || $point[0] > 33 || $point[1] < 59 || $point[1] > 71) {
            throw new RuntimeException('Invalid trail coordinates');
        }
        $lipasId = null;
        foreach ($unit['identifiers'] ?? [] as $identifier) {
            if (($identifier['namespace'] ?? null) === 'lipas' && preg_match('/^[1-9]\d{0,8}$/D', (string) ($identifier['value'] ?? ''))) {
                $lipasId = (int) $identifier['value'];
                break;
            }
        }
        return ['latitude' => (float) $point[1], 'longitude' => (float) $point[0], 'lipasId' => $lipasId];
    }

    public static function info(array $site, int $id): array
    {
        if (($site['lipas-id'] ?? null) !== $id || ($site['type']['type-code'] ?? null) !== 4402
            || !in_array($site['status'] ?? null, ['active', 'out-of-service-temporarily'], true)) {
            throw new RuntimeException('Wrong LIPAS ski trail');
        }
        $props = $site['properties'] ?? [];
        $length = static function (mixed $value, bool $allowZero = false): ?float {
            return (is_int($value) || is_float($value)) && is_finite((float) $value)
                && $value >= ($allowZero ? 0 : 0.001) && $value <= 1000 ? (float) $value : null;
        };
        $routeLength = $length($props['route-length-km'] ?? null);
        $litLength = $length($props['lit-route-length-km'] ?? null, true);
        // Conflicting lengths are unknown, not evidence that the whole route is lit.
        if ($routeLength !== null && $litLength !== null && $litLength > $routeLength) {
            $litLength = null;
        }
        return [
            'classic' => is_bool($props['ski-track-traditional?'] ?? null) ? $props['ski-track-traditional?'] : null,
            'skating' => is_bool($props['ski-track-freestyle?'] ?? null) ? $props['ski-track-freestyle?'] : null,
            'lengthKm' => $routeLength,
            'litLengthKm' => $litLength,
            'sourceUpdatedAt' => ReportMapper::date(isset($site['event-date']) && is_string($site['event-date']) ? preg_replace('/(\.\d{6})\d+(?=Z|[+-]\d{2}:?\d{2}$)/', '$1', $site['event-date']) : null),
            'lipasId' => $id,
        ];
    }

    public function get(string $id, DateTimeImmutable $now): array
    {
        if (!preg_match('/^[1-9]\d{0,8}$/D', $id)) {
            throw new RuntimeException('Invalid trail ID');
        }
        $unitCache = new JsonSourceCache($this->storage . '/unit-' . $id, 86400, 604800);
        $unit = $unitCache->get(fn () => self::unit(($this->get)('https://api.hel.fi/servicemap/v2/unit/' . $id . '/'), $id), $now);
        $location = $unit['data'];
        $info = null;
        if ($location['lipasId'] !== null) {
            try {
                $infoCache = new JsonSourceCache($this->storage . '/lipas-' . $location['lipasId'], 86400, 604800);
                $info = $infoCache->get(fn () => self::info(($this->get)('https://api.lipas.fi/v2/sports-sites/' . $location['lipasId']), $location['lipasId']), $now);
                $info['isFallback'] = $info['isFallback'] || $unit['isFallback'];
            } catch (Throwable) {
                // Missing metadata must not prevent weather from loading.
            }
        }
        $weather = null;
        try {
            // Approximate trail-area weather, shared by trails within the same 0.01° cell.
            $lat = number_format($location['latitude'], 2, '.', '');
            $lon = number_format($location['longitude'], 2, '.', '');
            $weatherCache = new JsonSourceCache($this->storage . '/weather-' . $lat . '-' . $lon, 900, 3600);
            $weather = $weatherCache->get(fn () => WeatherMapper::map(($this->get)(
                'https://api.open-meteo.com/v1/forecast?' . http_build_query([
                    'latitude' => $lat, 'longitude' => $lon,
                    'current' => 'temperature_2m,weather_code,is_day',
                    'hourly' => 'temperature_2m,weather_code,is_day',
                    'forecast_days' => 2, 'timeformat' => 'unixtime', 'timezone' => 'Europe/Helsinki',
                ])
            )), $now);
        } catch (Throwable) {
            // A weather outage must not hide verified trail metadata.
        }
        return ['id' => $id, 'info' => $info, 'weather' => $weather];
    }
}
