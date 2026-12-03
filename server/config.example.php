<?php

declare(strict_types=1);

// Copy to config.local.php (ignored by Git). Upload outside public_html only.
return [
    'origin' => 'https://ladut.wheino.com',
    'database' => [
        'dsn' => 'mysql:host=localhost;dbname=YOUR_DATABASE;charset=utf8mb4',
        'user' => 'YOUR_DATABASE_USER',
        'password' => 'YOUR_DATABASE_PASSWORD',
    ],
    'google' => [
        'clientId' => 'YOUR_CLIENT_ID.apps.googleusercontent.com',
        'clientSecret' => 'YOUR_CLIENT_SECRET',
    ],
    'morningDeliveryEnabled' => false, // Enable only after migration 003 and cron setup.
    'changeDeliveryEnabled' => false, // Enable after migration 004; uses the same cron job.
    'vapidSubject' => 'https://ladut.wheino.com',
];
