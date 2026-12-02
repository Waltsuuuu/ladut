<?php

declare(strict_types=1);

ini_set('display_errors', '0');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: no-referrer');
$serverDirectory = getenv('ANTIN_LADUT_SERVER_DIR') ?: dirname(__DIR__, 2);
require $serverDirectory . '/bootstrap.php';
AntinLadut\AuthRuntime::serve($serverDirectory);
