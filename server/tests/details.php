<?php

declare(strict_types=1);

require dirname(__DIR__) . '/bootstrap.php';

use Ladut\JsonSourceCache;
use Ladut\TrailDetails;
use Ladut\WeatherMapper;

$failures = 0;
$tests = 0;
function check(bool $value, string $message = 'Assertion failed'): void { if (!$value) { throw new RuntimeException($message); } }
function throws(Closure $run): void {
    try { $run(); } catch (Throwable) { return; }
    throw new RuntimeException('Expected an exception');
}
function test(string $name, Closure $run): void {
    global $failures, $tests;
    ++$tests;
    try { $run(); echo "PASS $name\n"; } catch (Throwable $error) { ++$failures; fwrite(STDERR, "FAIL $name: {$error->getMessage()}\n{$error->getTraceAsString()}\n"); }
}
function withStorage(Closure $run): void {
    $directory = sys_get_temp_dir() . '/ladut-details-' . bin2hex(random_bytes(8));
    mkdir($directory, 0700);
    try { $run($directory); } finally {
        $files = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($directory, FilesystemIterator::SKIP_DOTS), RecursiveIteratorIterator::CHILD_FIRST);
        foreach ($files as $file) { $file->isDir() ? rmdir($file->getPathname()) : unlink($file->getPathname()); }
        rmdir($directory);
    }
}
$unit = json_decode(file_get_contents(__DIR__ . '/fixtures/trail-unit.json'), true, 64, JSON_THROW_ON_ERROR);
$info = json_decode(file_get_contents(__DIR__ . '/fixtures/trail-info.json'), true, 64, JSON_THROW_ON_ERROR);
$weather = json_decode(file_get_contents(__DIR__ . '/fixtures/trail-weather.json'), true, 64, JSON_THROW_ON_ERROR);
$now = new DateTimeImmutable('2026-12-04T20:00:00Z');

test('verified city coordinates and linked LIPAS IDs stay attached to the expected trail', function () use ($unit): void {
    $mapped = TrailDetails::unit($unit, '81088');
    check($mapped['latitude'] === 60.24039 && $mapped['longitude'] === 24.664904);
    check($mapped['lipasId'] === 621764);
    throws(fn () => TrailDetails::unit($unit, '54009'));
    throws(fn () => TrailDetails::unit([...$unit, 'location' => ['type' => 'Point', 'coordinates' => [0, 0]]], '81088'));
    check(TrailDetails::unit([...$unit, 'identifiers' => []], '81088')['lipasId'] === null);
});
test('real LIPAS fields map styles, length, lighting and nanosecond source timestamps', function () use ($info): void {
    $mapped = TrailDetails::info($info, 527319);
    check($mapped['classic'] === true && $mapped['skating'] === true);
    check($mapped['lengthKm'] === 3.0 && $mapped['litLengthKm'] === 3.0);
    check($mapped['sourceUpdatedAt'] === '2026-12-02T10:53:29.819949+00:00');
    throws(fn () => TrailDetails::info($info, 1));
    throws(fn () => TrailDetails::info([...$info, 'status' => 'out-of-service-permanently'], 527319));
});
test('missing, negative, conflicting and string-valued metadata never become positive facts', function () use ($info): void {
    $empty = TrailDetails::info([...$info, 'properties' => []], 527319);
    check($empty['classic'] === null && $empty['skating'] === null && $empty['litLengthKm'] === null && $empty['lengthKm'] === null);
    $mapped = TrailDetails::info([...$info, 'properties' => ['route-length-km' => 3, 'lit-route-length-km' => 4, 'ski-track-traditional?' => 'true', 'ski-track-freestyle?' => false]], 527319);
    check($mapped['litLengthKm'] === null && $mapped['classic'] === null && $mapped['skating'] === false);
    check(TrailDetails::info([...$info, 'properties' => ['lit-route-length-km' => 0]], 527319)['litLengthKm'] === 0.0);
    check(TrailDetails::info([...$info, 'properties' => ['route-length-km' => -2]], 527319)['lengthKm'] === null);
});
test('real Open-Meteo data maps UTC instants independently from fetch times', function () use ($weather): void {
    $mapped = WeatherMapper::map($weather);
    check(count($mapped['hours']) === count($weather['hourly']['time']));
    check($mapped['current']['time'] === gmdate('Y-m-d\TH:i:s\Z', $weather['current']['time']));
    check($mapped['current']['temperature'] === $weather['current']['temperature_2m']);
    check($mapped['current']['isDay'] === false);
    $weather['current']['temperature_2m'] = null;
    check(WeatherMapper::map($weather)['current']['temperature'] === null);
});
test('wrong units, duplicate hours, partial arrays and invalid temperatures are rejected', function () use ($weather): void {
    $bad = $weather; $bad['current_units']['temperature_2m'] = '°F'; throws(fn () => WeatherMapper::map($bad));
    $bad = $weather; $bad['hourly']['time'][1] = $bad['hourly']['time'][0]; throws(fn () => WeatherMapper::map($bad));
    $bad = $weather; array_pop($bad['hourly']['weather_code']); throws(fn () => WeatherMapper::map($bad));
    $bad = $weather; $bad['current']['temperature_2m'] = 999; throws(fn () => WeatherMapper::map($bad));
});
test('shared cache suppresses duplicate requests and backs off failures without retimestamping', function () use ($now): void {
    withStorage(function ($directory) use ($now): void {
        $calls = 0;
        $fetch = function () use (&$calls): array { ++$calls; return ['temperature' => -4]; };
        $cache = new JsonSourceCache($directory, 900, 3600);
        $first = $cache->get($fetch, $now);
        $cache->get($fetch, $now->modify('+5 minutes'));
        check($calls === 1);
        $failed = function () use (&$calls): array { ++$calls; throw new RuntimeException('offline'); };
        $fallback = $cache->get($failed, $now->modify('+16 minutes'));
        check($calls === 2 && $fallback['isFallback'] && $fallback['fetchedAt'] === $first['fetchedAt']);
        $cache->get($failed, $now->modify('+16 minutes 10 seconds'));
        check($calls === 2);
        throws(fn () => $cache->get($failed, $now->modify('+2 hours')));
        $fresh = $cache->get($fetch, $now->modify('+2 hours 2 minutes'));
        check(!$fresh['isFallback'] && $fresh['fetchedAt'] !== $first['fetchedAt']);
    });
});
test('locked refreshes do not overlap and future/corrupt caches are discarded', function () use ($now): void {
    withStorage(function ($directory) use ($now): void {
        $cache = new JsonSourceCache($directory, 900, 3600);
        $cache->get(fn () => ['value' => 1], $now);
        $lock = fopen($directory . '/refresh.lock', 'c'); flock($lock, LOCK_EX);
        $fallback = $cache->get(fn () => throw new RuntimeException('must not fetch'), $now->modify('+16 minutes'));
        check($fallback['isFallback']);
        flock($lock, LOCK_UN); fclose($lock);
        file_put_contents($directory . '/data.json', '{broken');
        check($cache->get(fn () => ['value' => 2], $now)['data']['value'] === 2);
        check($cache->get(fn () => ['value' => 3], $now->modify('-1 hour'))['data']['value'] === 3);
    });
});
test('metadata failure leaves weather available and weather failure leaves metadata available', function () use ($unit, $info, $weather, $now): void {
    foreach (['metadata', 'weather'] as $offline) {
        withStorage(function ($directory) use ($unit, $info, $weather, $now, $offline): void {
            $unit['identifiers'] = [['namespace' => 'lipas', 'value' => '527319']];
            $get = function ($url) use ($unit, $info, $weather, $offline): array {
                if (str_starts_with($url, 'https://api.hel.fi/')) { return $unit; }
                if (str_starts_with($url, 'https://api.lipas.fi/')) { return $offline === 'metadata' ? throw new RuntimeException('offline') : $info; }
                check(str_contains($url, 'timeformat=unixtime') && str_contains($url, 'latitude=60.24'));
                return $offline === 'weather' ? throw new RuntimeException('offline') : $weather;
            };
            $result = (new TrailDetails($directory, $get))->get('81088', $now);
            check(($result['info'] === null) === ($offline === 'metadata'));
            check(($result['weather'] === null) === ($offline === 'weather'));
        });
    }
});
test('invalid trail identifiers cannot become paths or external URLs', function () use ($now): void {
    withStorage(function ($directory) use ($now): void {
        $service = new TrailDetails($directory, fn () => throw new RuntimeException('must not fetch'));
        foreach (['../1', 'https://example.com', '0', '1&foo=2'] as $id) { throws(fn () => $service->get($id, $now)); }
    });
});

echo "$tests tests, $failures failures\n";
exit($failures === 0 ? 0 : 1);
