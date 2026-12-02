<?php

declare(strict_types=1);

ini_set('display_errors', '0');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    header('Allow: GET');
    http_response_code(405);
    echo json_encode(['error' => 'Vain GET-pyynnöt ovat sallittuja.']);
    exit;
}

// On Hostinger, set this environment variable or adjust this path to the private server directory.
$serverDirectory = getenv('ANTIN_LADUT_SERVER_DIR') ?: dirname(__DIR__, 2);

try {
    require $serverDirectory . '/bootstrap.php';
    $source = new AntinLadut\SourceClient();
    $cache = new AntinLadut\ReportCache($serverDirectory . '/storage', $source->fetch(...));
    $snapshot = $cache->get(new DateTimeImmutable('now', new DateTimeZone('UTC')));
    echo json_encode($snapshot, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
} catch (Throwable $error) {
    error_log('Antin ladut: reports unavailable (' . get_class($error) . ')');
    http_response_code(503);
    header('Retry-After: 60');
    echo json_encode(['error' => 'Latutietoja ei juuri nyt saada. Yritä hetken kuluttua uudelleen.'], JSON_UNESCAPED_UNICODE);
}
