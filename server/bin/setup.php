<?php

declare(strict_types=1);

require dirname(__DIR__) . '/bootstrap.php';
require dirname(__DIR__) . '/vendor/autoload.php';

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
    } else {
        fwrite(STDERR, "Usage: php bin/setup.php init-keys\nApply the database migrations separately.\n");
        exit(1);
    }
} catch (Throwable $error) {
    // Do not dump SQL exceptions or database credentials into terminal output.
    fwrite(STDERR, "Setup failed (" . get_class($error) . "). Check the private configuration, database tables and file permissions.\n");
    exit(1);
}
