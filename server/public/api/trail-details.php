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

$serverDirectory = getenv('ANTIN_LADUT_SERVER_DIR') ?: dirname(__DIR__, 2);

try {
    require $serverDirectory . '/bootstrap.php';
    $id = $_GET['id'] ?? null;
    // Use current application data locally; release packaging copies it to the private backend.
    $localCatalogue = dirname($serverDirectory) . '/src/features/trails/data/catalogue.json';
    $catalogue = json_decode((string) file_get_contents(is_file($localCatalogue) ? $localCatalogue : $serverDirectory . '/catalogue.json'), true, 32, JSON_THROW_ON_ERROR);
    if (!is_string($id) || !preg_match('/^[1-9]\d{0,8}$/D', $id) || !in_array($id, array_column($catalogue['trails'], 'id'), true)) {
        http_response_code(404);
        echo json_encode(['error' => 'Latua ei löydy.'], JSON_UNESCAPED_UNICODE);
        exit;
    }
    $details = new Ladut\TrailDetails($serverDirectory . '/storage/details', Ladut\TrailDetails::fetchJson(...));
    echo json_encode($details->get($id, new DateTimeImmutable('now', new DateTimeZone('UTC'))), JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
} catch (Throwable $error) {
    error_log('Ladut: trail details unavailable (' . get_class($error) . ')');
    http_response_code(503);
    header('Retry-After: 60');
    echo json_encode(['error' => 'Ladun lisätietoja ei juuri nyt saada.'], JSON_UNESCAPED_UNICODE);
}
