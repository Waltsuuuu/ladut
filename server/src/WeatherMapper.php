<?php

declare(strict_types=1);

namespace Ladut;

use RuntimeException;

final class WeatherMapper
{
    public static function map(array $source): array
    {
        foreach (['current_units', 'hourly_units'] as $units) {
            if (($source[$units]['time'] ?? null) !== 'unixtime' || ($source[$units]['temperature_2m'] ?? null) !== '°C') {
                throw new RuntimeException('Invalid weather units');
            }
        }
        $current = $source['current'] ?? [];
        $hourly = $source['hourly'] ?? [];
        $times = $hourly['time'] ?? null;
        if (!is_array($times) || !array_is_list($times) || count($times) < 12 || count($times) > 72) {
            throw new RuntimeException('Invalid weather hours');
        }
        foreach (['temperature_2m', 'weather_code', 'is_day'] as $key) {
            if (!is_array($hourly[$key] ?? null) || !array_is_list($hourly[$key]) || count($hourly[$key]) !== count($times)) {
                throw new RuntimeException('Incomplete weather hours');
            }
        }
        $hours = [];
        $previous = 0;
        foreach ($times as $i => $time) {
            $point = self::point($time, $hourly['temperature_2m'][$i], $hourly['weather_code'][$i], $hourly['is_day'][$i]);
            if ($time <= $previous || ($previous !== 0 && $time - $previous !== 3600)) {
                throw new RuntimeException('Unordered weather hours');
            }
            $previous = $time;
            $hours[] = $point;
        }
        return [
            'current' => self::point($current['time'] ?? null, $current['temperature_2m'] ?? null, $current['weather_code'] ?? null, $current['is_day'] ?? null),
            'hours' => $hours,
        ];
    }

    private static function point(mixed $time, mixed $temperature, mixed $code, mixed $day): array
    {
        if (!is_int($time) || $time < 1577836800 || $time > 4102444800
            || ($temperature !== null && ((!is_int($temperature) && !is_float($temperature)) || !is_finite((float) $temperature) || $temperature < -100 || $temperature > 70))
            || ($code !== null && (!is_int($code) || $code < 0 || $code > 99))
            || ($day !== null && !in_array($day, [0, 1], true))) {
            throw new RuntimeException('Invalid weather point');
        }
        return ['time' => gmdate('Y-m-d\TH:i:s\Z', $time), 'temperature' => $temperature, 'code' => $code, 'isDay' => $day === null ? null : $day === 1];
    }
}
