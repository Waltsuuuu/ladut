<?php

declare(strict_types=1);

namespace Ladut;

use RuntimeException;

final class DeviceInput
{
    public static function preferences(mixed $value, array $knownIds): array
    {
        if (!is_array($value) || ($value['version'] ?? null) !== 1 || !is_string($value['morningTime'] ?? null)
            || !preg_match('/^([01]\d|2[0-3]):[0-5]\d$/D', $value['morningTime'])
            || !is_array($value['trails'] ?? null) || !array_is_list($value['trails']) || count($value['trails']) > 200) {
            throw new ApiError(400, 'Virheelliset latuvalinnat.');
        }
        $zone = array_key_exists('timeZone', $value) ? $value['timeZone'] : 'Europe/Helsinki';
        if (!is_string($zone) || strlen($zone) > 64 || ($zone !== 'UTC' && !str_contains($zone, '/')) || !in_array($zone, \DateTimeZone::listIdentifiers(\DateTimeZone::ALL_WITH_BC), true)) {
            throw new ApiError(400, 'Virheellinen aikavyöhyke.');
        }
        $quiet = [];
        foreach (['quietStart' => '22:00', 'quietEnd' => '07:00'] as $key => $default) {
            $time = array_key_exists($key, $value) ? $value[$key] : $default;
            if (!is_string($time) || !preg_match('/^([01]\d|2[0-3]):[0-5]\d$/D', $time)) {
                throw new ApiError(400, 'Virheellinen hiljainen aika.');
            }
            $quiet[$key] = $time;
        }
        $trails = [];
        $seen = [];
        foreach ($value['trails'] as $trail) {
            if (!is_array($trail)) {
                throw new ApiError(400, 'Virheellinen latu.');
            }
            $id = $trail['trailId'] ?? null;
            $notifications = $trail['notifications'] ?? null;
            if (!is_string($id) || !isset($knownIds[$id]) || isset($seen[$id]) || !is_array($notifications)) {
                throw new ApiError(400, 'Virheellinen tai toistuva latu.');
            }
            $seen[$id] = true;
            $clean = [];
            foreach (['enabled', 'morning', 'maintenance', 'condition'] as $key) {
                if (!is_bool($notifications[$key] ?? null)) {
                    throw new ApiError(400, 'Virheelliset ilmoitusvalinnat.');
                }
                $clean[$key] = $notifications[$key];
            }
            $trails[] = ['trailId' => $id, 'notifications' => $clean];
        }
        return ['version' => 1, 'morningTime' => $value['morningTime'], 'timeZone' => $zone, ...$quiet, 'trails' => $trails];
    }

    public static function subscription(mixed $value): array
    {
        if (!is_array($value) || !is_string($value['endpoint'] ?? null) || strlen($value['endpoint']) > 4096
            || preg_match('/[\x00-\x20]/', $value['endpoint'])) {
            throw new ApiError(400, 'Virheellinen ilmoitustilaus.');
        }
        $url = parse_url($value['endpoint']);
        // Never let a browser-provided subscription turn the server into an HTTP proxy.
        if (!$url || ($url['scheme'] ?? '') !== 'https'
            || !in_array($url['host'] ?? '', ['web.push.apple.com', 'fcm.googleapis.com', 'updates.push.services.mozilla.com'], true)
            || isset($url['user']) || isset($url['pass']) || isset($url['fragment'])
            || (isset($url['port']) && $url['port'] !== 443) || empty($url['path'])) {
            throw new ApiError(400, 'Ilmoituspalvelua ei tueta.');
        }
        $keys = $value['keys'] ?? null;
        if (!is_array($keys)) {
            throw new ApiError(400, 'Virheelliset ilmoitusavaimet.');
        }
        foreach (['p256dh' => 65, 'auth' => 16] as $key => $length) {
            $encoded = $keys[$key] ?? null;
            if (!is_string($encoded) || strlen($encoded) > 100 || !preg_match('/^[A-Za-z0-9_-]+={0,2}$/D', $encoded)) {
                throw new ApiError(400, 'Virheelliset ilmoitusavaimet.');
            }
            $decoded = base64_decode(strtr($encoded, '-_', '+/'), true);
            if ($decoded === false || strlen($decoded) !== $length || ($key === 'p256dh' && ord($decoded[0]) !== 4)) {
                throw new ApiError(400, 'Virheelliset ilmoitusavaimet.');
            }
        }
        return ['endpoint' => $value['endpoint'], 'keys' => ['p256dh' => $keys['p256dh'], 'auth' => $keys['auth']], 'contentEncoding' => 'aes128gcm'];
    }
}

final class ApiError extends RuntimeException
{
    public function __construct(public readonly int $status, string $message)
    {
        parent::__construct($message);
    }
}
