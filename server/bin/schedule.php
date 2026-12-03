<?php

declare(strict_types=1);

// This is a private CLI job, never a public send-notification endpoint.
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require dirname(__DIR__) . '/bootstrap.php';
require dirname(__DIR__) . '/vendor/autoload.php';

use AntinLadut\DeviceRuntime;
use AntinLadut\ChangeStore;
use AntinLadut\ChangeScheduler;
use AntinLadut\MorningScheduler;
use AntinLadut\MorningStore;
use AntinLadut\PushSender;
use AntinLadut\ReportCache;
use AntinLadut\SourceClient;

$root = dirname(__DIR__);
$lock = null;
try {
    $config = DeviceRuntime::config($root) ?? throw new RuntimeException('Private config missing');
    if (($config['morningDeliveryEnabled'] ?? false) !== true && ($config['changeDeliveryEnabled'] ?? false) !== true) { echo "Morning delivery is disabled.\n"; exit(0); }
    $lock = fopen($root . '/storage/scheduler.lock', 'c');
    if ($lock === false) throw new RuntimeException('Lock unavailable');
    chmod($root . '/storage/scheduler.lock', 0600);
    if (!flock($lock, LOCK_EX | LOCK_NB)) { echo "Scheduler already running.\n"; exit(0); }
    $now = new DateTimeImmutable('now', new DateTimeZone('UTC'));
    $db = $config['database'];
    $pdo = new PDO($db['dsn'], $db['user'] ?? null, $db['password'] ?? null);
    $catalogue = json_decode(file_get_contents($root . '/catalogue.json'), true, 32, JSON_THROW_ON_ERROR);
    $keys = json_decode(file_get_contents($root . '/storage/vapid.json'), true, 16, JSON_THROW_ON_ERROR);
    $sender = new PushSender($keys, $config['vapidSubject'] ?? $config['origin']);
    $source = new SourceClient();
    $cache = new ReportCache($root . '/storage', $source->fetch(...));
    $scheduler = new MorningScheduler(new MorningStore($pdo), array_column($catalogue['trails'], null, 'id'), $cache->get(...), fn($subscription, $payload, $ttl) => $sender->send($subscription, $payload, $ttl));
    $deadline = microtime(true) + 45;
    $counts = ($config['morningDeliveryEnabled'] ?? false) ? $scheduler->run($now, $deadline) : ['sent' => 0];
    if (($config['changeDeliveryEnabled'] ?? false) === true) {
        $changes = new ChangeScheduler(new ChangeStore($pdo), new MorningStore($pdo), array_column($catalogue['trails'], null, 'id'), $cache->get(...), fn($subscription, $payload, $ttl) => $sender->send($subscription, $payload, $ttl));
        $counts['changes'] = $changes->run($now, $deadline);
    }
    // Safe health metadata only. Write atomically so API readers never see half JSON.
    $temporary = tempnam($root . '/storage', 'scheduler-status-');
    if ($temporary === false) throw new RuntimeException('Status storage unavailable');
    chmod($temporary, 0600);
    file_put_contents($temporary, json_encode(['lastRunAt' => $now->getTimestamp(), 'counts' => $counts, 'phpVersion' => PHP_VERSION], JSON_THROW_ON_ERROR));
    if (!rename($temporary, $root . '/storage/scheduler-status.json')) throw new RuntimeException('Status update failed');
    echo json_encode(['completedAt' => $now->format(DATE_ATOM), ...$counts], JSON_THROW_ON_ERROR) . "\n";
} catch (Throwable $error) {
    // No addresses, subscriptions, SQL errors or credentials in cron output.
    fwrite(STDERR, 'Morning scheduler failed (' . get_class($error) . ").\n");
    exit(1);
} finally {
    if (is_resource($lock)) { flock($lock, LOCK_UN); fclose($lock); }
}
