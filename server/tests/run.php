<?php

declare(strict_types=1);

require dirname(__DIR__) . '/bootstrap.php';

use Ladut\ReportMapper;
use Ladut\ReportCache;

$failures = 0;
$tests = 0;
function check(bool $value, string $message = 'Assertion failed'): void
{
    if (!$value) {
        throw new RuntimeException($message);
    }
}
function throws(Closure $run): void
{
    try {
        $run();
    } catch (Throwable) {
        return;
    }
    throw new RuntimeException('Expected an exception');
}
function test(string $name, Closure $run): void
{
    global $failures, $tests;
    ++$tests;
    try {
        $run();
        echo "PASS $name\n";
    } catch (Throwable $error) {
        ++$failures;
        fwrite(STDERR, "FAIL $name: {$error->getMessage()}\n{$error->getTraceAsString()}\n");
    }
}
function withStorage(Closure $run): void
{
    $directory = sys_get_temp_dir() . '/ladut-test-' . bin2hex(random_bytes(8));
    mkdir($directory, 0700);
    try {
        $run($directory);
    } finally {
        foreach (glob($directory . '/*') as $path) {
            unlink($path);
        }
        rmdir($directory);
    }
}
$fixture = json_decode(file_get_contents(__DIR__ . '/fixtures/city-reports.json'), true, 64, JSON_THROW_ON_ERROR);

// Fixed clocks keep the source's old reports distinct from successful fetch times.
$now = new DateTimeImmutable('2026-12-03T06:00:00+00:00');

test('real source reports keep separate condition and maintenance dates', function () use ($fixture): void {
    $mapped = array_column(ReportMapper::map($fixture), null, 'id');
    check($mapped['54009']['condition']['label'] === 'Suljettu');
    check($mapped['54009']['condition']['reportedAt'] === '2026-03-09T10:42:11.747723+00:00');
    check($mapped['54009']['maintenance']['reportedAt'] === '2026-02-27T07:57:02.936647+00:00');
    check($mapped['61852']['notice']['text'] === '1,4km latua p/v');
});
test('Espoo observations use the same mapping and retain source timestamps', function (): void {
    $page = json_decode(file_get_contents(__DIR__ . '/fixtures/espoo-reports.json'), true, 64, JSON_THROW_ON_ERROR);
    $report = ReportMapper::map($page)[0];
    check($report['id'] === '81088');
    check($report['condition']['value'] === 'good');
    check($report['condition']['reportedAt'] === '2026-12-03T05:39:40.436271+00:00');
    check($report['maintenance']['value'] === 'maintenance_finished');
    check($report['maintenance']['reportedAt'] === '2026-12-03T05:39:40.436271+00:00');
    check($report['notice'] === null);
});
test('latest matching property wins without depending on array order', function () use ($fixture): void {
    $page = $fixture;
    $older = $page['results'][0]['observations'][0];
    $older['time'] = '2026-03-23T08:01:59.000001+0200';
    $older['name']['fi'] = 'Hyvä';
    $page['results'][0]['observations'][] = $older;
    check(ReportMapper::map($page)[0]['condition']['label'] === 'Suljettu');
});
test('no observations means unknown, not good or groomed', function () use ($fixture): void {
    $page = $fixture;
    $page['results'][0]['observations'] = [];
    $report = ReportMapper::map($page)[0];
    check($report['condition'] === null && $report['maintenance'] === null && $report['notice'] === null);
});
test('new or unsupported quality is kept neutral', function () use ($fixture): void {
    $page = $fixture;
    $page['results'][0]['observations'][0]['quality'] = 'brand-new-quality';
    check(ReportMapper::map($page)[0]['condition']['quality'] === 'unknown');
});
test('missing observations, duplicate IDs and incomplete pages are rejected', function () use ($fixture): void {
    $page = $fixture;
    unset($page['results'][0]['observations']);
    throws(fn () => ReportMapper::map($page));
    $page = $fixture;
    $page['results'][1]['id'] = $page['results'][0]['id'];
    throws(fn () => ReportMapper::map($page));
    throws(fn () => ReportMapper::map([...$fixture, 'next' => 'https://other.invalid/page']));
    throws(fn () => ReportMapper::map([...$fixture, 'count' => 999]));
});
test('timestamps require timezone and valid calendar dates', function (): void {
    check(ReportMapper::date('2026-12-03T08:00:00.123456+0200') === '2026-12-03T06:00:00.123456+00:00');
    check(ReportMapper::date(null) === null);
    foreach (['tomorrow', '2026-02-31T12:00:00Z', '2026-01-01T10:00:00', 0] as $invalid) {
        throws(fn () => ReportMapper::date($invalid));
    }
});
test('cache fetches once and does not change timestamps on cache hits', function () use ($now): void {
    withStorage(function ($directory) use ($now): void {
        $calls = 0;
        $cache = new ReportCache($directory, function () use (&$calls): array { ++$calls; return []; });
        $first = $cache->get($now);
        $second = $cache->get($now->modify('+299 seconds'));
        check($calls === 1 && $first['fetchedAt'] === $second['fetchedAt'] && !$second['isFallback']);
        check($first['servedAt'] !== $second['servedAt']);
    });
});
test('outage preserves last good snapshot and applies retry backoff', function () use ($now): void {
    withStorage(function ($directory) use ($now): void {
        $calls = 0;
        $cache = new ReportCache($directory, function () use (&$calls): array {
            ++$calls;
            if ($calls > 1) { throw new RuntimeException('Simulated outage'); }
            return [['id' => '54009']];
        });
        $first = $cache->get($now);
        $fallback = $cache->get($now->modify('+301 seconds'));
        $cache->get($now->modify('+302 seconds'));
        check($calls === 2 && $fallback['isFallback']);
        check($fallback['fetchedAt'] === $first['fetchedAt'] && $fallback['reports'] === $first['reports']);
        $cache->get($now->modify('+362 seconds'));
        check($calls === 3);
    });
});
test('cache fallback older than one day and a first-fetch failure are unavailable', function () use ($now): void {
    withStorage(function ($directory) use ($now): void {
        $cache = new ReportCache($directory, static fn (): array => []);
        $cache->get($now);
        $offline = new ReportCache($directory, static function (): array { throw new RuntimeException('Offline'); });
        throws(fn () => $offline->get($now->modify('+86401 seconds')));
    });
    withStorage(function ($directory) use ($now): void {
        $offline = new ReportCache($directory, static function (): array { throw new RuntimeException('Offline'); });
        throws(fn () => $offline->get($now));
    });
});
test('corrupt cache is recovered with a source fetch', function () use ($now): void {
    withStorage(function ($directory) use ($now): void {
        file_put_contents($directory . '/reports.json', '{broken');
        $cache = new ReportCache($directory, static fn (): array => []);
        check(!$cache->get($now)['isFallback']);
    });
});
test('overlapping refresh serves fallback without a second source fetch', function () use ($now): void {
    withStorage(function ($directory) use ($now): void {
        $calls = 0;
        $cache = new ReportCache($directory, function () use (&$calls): array { ++$calls; return []; });
        $cache->get($now);
        $lock = fopen($directory . '/refresh.lock', 'c');
        flock($lock, LOCK_EX);
        try {
            check($cache->get($now->modify('+301 seconds'))['isFallback']);
            check($calls === 1);
        } finally {
            flock($lock, LOCK_UN);
            fclose($lock);
        }
    });
});

echo "$tests tests, $failures failures\n";
exit($failures ? 1 : 0);
