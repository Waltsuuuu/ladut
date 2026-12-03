<?php

declare(strict_types=1);

namespace AntinLadut;

use PDO;
use RuntimeException;
use Throwable;

final class DeviceRuntime
{
    public static function config(string $directory): ?array
    {
        $file = getenv('ANTIN_LADUT_CONFIG_FILE') ?: $directory . '/config.local.php';
        if (!is_file($file)) {
            return null;
        }
        $config = require $file;
        if (!is_array($config) || !is_string($config['origin'] ?? null) || !is_array($config['database'] ?? null)) {
            throw new RuntimeException('Invalid private configuration');
        }
        $origin = parse_url($config['origin']);
        $local = in_array($origin['host'] ?? '', ['localhost', '127.0.0.1'], true);
        if (!$origin || !in_array($origin['scheme'] ?? '', $local ? ['http', 'https'] : ['https'], true)
            || isset($origin['user']) || isset($origin['query']) || isset($origin['fragment']) || isset($origin['path'])) {
            throw new RuntimeException('Origin must be an exact HTTPS origin');
        }
        return $config;
    }

    public static function store(array $config): DeviceStore
    {
        $db = $config['database'];
        if (!is_string($db['dsn'] ?? null) || !preg_match('/^(mysql|sqlite):/', $db['dsn'])) {
            throw new RuntimeException('Unsupported database configuration');
        }
        return new DeviceStore(new PDO($db['dsn'], $db['user'] ?? null, $db['password'] ?? null));
    }

    public static function serve(string $resource, string $directory): void
    {
        $method = $_SERVER['REQUEST_METHOD'] ?? '';
        try {
            $config = self::config($directory);
            if ($config === null || !GoogleLogin::configured($config) || !is_file($directory . '/storage/vapid.json')) {
                if ($resource === 'device' && $method === 'GET') {
                    self::json(['ready' => false, 'signedIn' => false]);
                    return;
                }
                throw new ApiError(503, 'Google-kirjautumista ei ole vielä otettu käyttöön.');
            }
            require_once $directory . '/vendor/autoload.php';
            $keys = json_decode(file_get_contents($directory . '/storage/vapid.json'), true, 16, JSON_THROW_ON_ERROR);
            $catalogue = json_decode(file_get_contents($directory . '/catalogue.json'), true, 32, JSON_THROW_ON_ERROR);
            $knownIds = array_fill_keys(array_column($catalogue['trails'], 'id'), true);
            $sender = new PushSender($keys, $config['vapidSubject'] ?? $config['origin']);
            $api = new DeviceApi(self::store($config), $knownIds, $config['origin'], $keys['publicKey'], $sender->send(...), self::schedulerActive($directory, $config), self::schedulerActive($directory, $config, 'changes'));
            $raw = file_get_contents('php://input', false, null, 0, 65537);
            if ($raw === false || strlen($raw) > 65536) {
                throw new ApiError(413, 'Pyyntö on liian suuri.');
            }
            if ($method !== 'GET') {
                DeviceApi::assertOrigin($_SERVER['HTTP_ORIGIN'] ?? null, $config['origin'], $_SERVER['CONTENT_TYPE'] ?? '');
            }
            $body = $raw === '' ? [] : json_decode($raw, true, 32, JSON_THROW_ON_ERROR);
            if (!is_array($body)) {
                throw new ApiError(400, 'Virheellinen pyyntö.');
            }
            $cookieName = self::cookieName($config['origin']);
            $result = $api->handle($resource, $method, $_SERVER['HTTP_ORIGIN'] ?? null, $_SERVER['CONTENT_TYPE'] ?? '', $body, $_COOKIE[$cookieName] ?? null, $_SERVER['REMOTE_ADDR'] ?? 'unknown', time());
            if (array_key_exists('cookie', $result)) {
                self::cookie($config['origin'], $result['cookie']);
            }
            self::json($result['body']);
        } catch (ApiError $error) {
            http_response_code($error->status);
            if ($error->status === 429) {
                header('Retry-After: 60');
            }
            self::json(['error' => $error->getMessage()]);
        } catch (\JsonException) {
            http_response_code(400);
            self::json(['error' => 'Virheellinen JSON-pyyntö.']);
        } catch (Throwable $error) {
            error_log('Antin ladut: device request failed (' . get_class($error) . ')');
            http_response_code(503);
            self::json(['error' => 'Laitepalvelu ei ole juuri nyt käytettävissä. Valinnat säilyvät tässä selaimessa.']);
        }
    }

    public static function schedulerActive(string $directory, array $config, string $kind = 'morning'): bool
    {
        if (($config[$kind === 'changes' ? 'changeDeliveryEnabled' : 'morningDeliveryEnabled'] ?? false) !== true) return false;
        $file = $directory . '/storage/scheduler-status.json';
        if (!is_file($file)) return false;
        try {
            $status = json_decode(file_get_contents($file), true, 8, JSON_THROW_ON_ERROR);
            $last = $status['lastRunAt'] ?? null;
            return is_int($last) && $last <= time() + 60 && time() - $last <= 600
                && ($kind !== 'changes' || isset($status['counts']['changes']));
        } catch (Throwable) { return false; }
    }

    public static function cookieName(string $origin): string
    {
        return str_starts_with($origin, 'https://') ? '__Host-antin_device' : 'antin_device_local';
    }

    public static function cookie(string $origin, string $token): void
    {
        setcookie(self::cookieName($origin), $token, [
            'expires' => $token === '' ? 1 : time() + 365 * 86400,
            'path' => '/', 'secure' => str_starts_with($origin, 'https://'), 'httponly' => true, 'samesite' => 'Lax',
        ]);
    }

    private static function json(array $data): void
    {
        echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
    }
}
