<?php

declare(strict_types=1);

require dirname(__DIR__) . '/bootstrap.php';
require dirname(__DIR__) . '/vendor/autoload.php';

use AntinLadut\DeviceRuntime;
use AntinLadut\DeviceInput;
use Minishlink\WebPush\VAPID;

$root = dirname(__DIR__);
$command = $argv[1] ?? '';
try {
    if ($command === 'init-keys') {
        $path = $root . '/storage/vapid.json';
        if (!is_dir(dirname($path))) { mkdir(dirname($path), 0700, true); }
        $handle = fopen($path, 'x');
        if ($handle === false) { throw new RuntimeException('Push keys already exist; do not rotate them during a release.'); }
        try {
            chmod($path, 0600);
            fwrite($handle, json_encode(VAPID::createVapidKeys(), JSON_THROW_ON_ERROR));
        } finally { fclose($handle); }
        echo "Push keys saved privately. No key material is printed.\n";
    } elseif ($command === 'pairing-sql') {
        $code = DeviceInput::newPairingCode();
        $hash = hash('sha256', $code);
        $expires = time() + 900;
        $path = $root . '/storage/pairing-code.sql';
        file_put_contents($path, "INSERT INTO pairing_codes (code_hash, expires_at) VALUES ('$hash', $expires);\n", LOCK_EX);
        chmod($path, 0600);
        echo "Import storage/pairing-code.sql into your app database within 15 minutes.\nOne-use device code:\n" . implode('-', str_split($code, 4)) . "\n";
    } elseif ($command === 'pair-code') {
        $config = DeviceRuntime::config($root) ?? throw new RuntimeException('Create private config.local.php first.');
        $store = DeviceRuntime::store($config);
        echo "One-use device code (expires in 15 minutes):\n" . $store->issueCode(time()) . "\n";
    } else {
        fwrite(STDERR, "Usage: php bin/setup.php init-keys|pair-code|pairing-sql\nImport migrations/001_devices.sql into your empty MySQL database first.\n");
        exit(1);
    }
} catch (Throwable $error) {
    // Do not dump SQL exceptions or database credentials into terminal output.
    fwrite(STDERR, "Setup failed (" . get_class($error) . "). Check the private configuration, database tables and file permissions.\n");
    exit(1);
}
