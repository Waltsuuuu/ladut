<?php

declare(strict_types=1);

namespace AntinLadut;

use Throwable;

final class AuthRuntime
{
    public static function serve(string $directory): void
    {
        $method = $_SERVER['REQUEST_METHOD'] ?? '';
        try {
            $config = DeviceRuntime::config($directory);
            if ($config === null || !GoogleLogin::configured($config)) {
                throw new ApiError(503, 'Google-kirjautumista valmistellaan.');
            }
            require_once $directory . '/vendor/autoload.php';
            $store = DeviceRuntime::store($config);
            $store->attempt($_SERVER['REMOTE_ADDR'] ?? 'unknown', time());
            if ($method === 'POST') {
                DeviceApi::assertOrigin($_SERVER['HTTP_ORIGIN'] ?? null, $config['origin'], $_SERVER['CONTENT_TYPE'] ?? '');
                $raw = file_get_contents('php://input', false, null, 0, 65537);
                if ($raw === false || strlen($raw) > 65536) { throw new ApiError(413, 'Pyyntö on liian suuri.'); }
                $body = json_decode($raw, true, 32, JSON_THROW_ON_ERROR);
                $catalogue = json_decode(file_get_contents($directory . '/catalogue.json'), true, 32, JSON_THROW_ON_ERROR);
                $preferences = DeviceInput::preferences(is_array($body) ? ($body['preferences'] ?? null) : null, array_fill_keys(array_column($catalogue['trails'], 'id'), true));
                self::session($directory, $config['origin']);
                session_regenerate_id(true);
                $login = GoogleLogin::begin($config, $preferences, time());
                $_SESSION['google_login'] = $login['pending'];
                session_write_close();
                header('Content-Type: application/json; charset=utf-8');
                echo json_encode(['url' => $login['url']], JSON_THROW_ON_ERROR);
                return;
            }
            if ($method !== 'GET') { throw new ApiError(405, 'Pyyntötapaa ei tueta.'); }
            self::session($directory, $config['origin']);
            $pending = $_SESSION['google_login'] ?? null;
            // Consume before exchanging tokens, including cancellation/error callbacks.
            unset($_SESSION['google_login']);
            session_write_close();
            GoogleLogin::assertCallback(is_array($pending) ? $pending : null, $_GET['state'] ?? null, time());
            if (isset($_GET['error'])) { throw new ApiError(403, 'Kirjautuminen peruutettiin.'); }
            $code = $_GET['code'] ?? null;
            if (!is_string($code) || $code === '' || strlen($code) > 4096) { throw new ApiError(400, 'Virheellinen kirjautumisvastaus.'); }
            $identity = GoogleLogin::exchange($config, $pending, $code);
            $cookie = DeviceRuntime::cookieName($config['origin']);
            $created = $store->signIn($identity, $pending['preferences'], time(), $_COOKIE[$cookie] ?? null);
            DeviceRuntime::cookie($config['origin'], $created['token']);
            header('Location: /?login=success', true, 303);
        } catch (Throwable $error) {
            // Do not log Google codes/tokens, identity claims, database errors or secrets.
            error_log('Antin ladut: Google sign-in failed (' . get_class($error) . ')');
            if ($method === 'GET') {
                header('Location: /?login=failed', true, 303);
            } else {
                http_response_code($error instanceof ApiError ? $error->status : ($error instanceof \JsonException ? 400 : 503));
                if ($error instanceof ApiError && $error->status === 429) { header('Retry-After: 60'); }
                header('Content-Type: application/json; charset=utf-8');
                echo json_encode(['error' => $error instanceof ApiError ? $error->getMessage() : 'Kirjautuminen ei juuri nyt onnistu. Yritä uudelleen.'], JSON_UNESCAPED_UNICODE);
            }
        }
    }

    private static function session(string $directory, string $origin): void
    {
        $path = $directory . '/storage/oauth-sessions';
        if (!is_dir($path) && !mkdir($path, 0700, true) && !is_dir($path)) { throw new \RuntimeException('Cannot initialize sign-in session storage'); }
        $secure = str_starts_with($origin, 'https://');
        session_save_path($path);
        session_name($secure ? '__Host-antin_oauth' : 'antin_oauth_local');
        ini_set('session.use_strict_mode', '1');
        ini_set('session.use_only_cookies', '1');
        ini_set('session.gc_maxlifetime', '600');
        session_set_cookie_params(['lifetime' => 600, 'path' => '/', 'secure' => $secure, 'httponly' => true, 'samesite' => 'Lax']);
        if (!session_start()) { throw new \RuntimeException('Cannot start sign-in session'); }
    }
}
