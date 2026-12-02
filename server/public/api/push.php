<?php

declare(strict_types=1);

ini_set('display_errors', '0');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
$serverDirectory = getenv('ANTIN_LADUT_SERVER_DIR') ?: dirname(__DIR__, 2);
require $serverDirectory . '/bootstrap.php';
AntinLadut\DeviceRuntime::serve('subscription', $serverDirectory);
