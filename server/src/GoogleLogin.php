<?php

declare(strict_types=1);

namespace AntinLadut;

use Google\Auth\AccessToken;
use Google\Auth\HttpHandler\HttpHandlerFactory;
use Google\Auth\OAuth2;
use GuzzleHttp\Client;

/** Server-side authorization-code flow: no Google tokens enter browser storage. */
final class GoogleLogin
{
    public static function configured(array $config): bool
    {
        $google = $config['google'] ?? null;
        return is_array($google)
            && is_string($google['clientId'] ?? null)
            && preg_match('/^[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/D', $google['clientId']) === 1
            && is_string($google['clientSecret'] ?? null) && $google['clientSecret'] !== '';
    }

    public static function begin(array $config, array $preferences, int $now): array
    {
        if (!self::configured($config)) { throw new ApiError(503, 'Google-kirjautumista valmistellaan.'); }
        $pending = [
            'state' => bin2hex(random_bytes(32)),
            'nonce' => bin2hex(random_bytes(32)),
            'verifier' => bin2hex(random_bytes(32)),
            'expires' => $now + 600,
            'preferences' => $preferences,
        ];
        $query = [
            'client_id' => $config['google']['clientId'],
            'redirect_uri' => $config['origin'] . '/api/auth.php',
            'response_type' => 'code',
            'scope' => 'openid email',
            'state' => $pending['state'],
            'nonce' => $pending['nonce'],
            'code_challenge' => rtrim(strtr(base64_encode(hash('sha256', $pending['verifier'], true)), '+/', '-_'), '='),
            'code_challenge_method' => 'S256',
            'prompt' => 'select_account',
        ];
        return ['pending' => $pending, 'url' => 'https://accounts.google.com/o/oauth2/v2/auth?' . http_build_query($query, '', '&', PHP_QUERY_RFC3986)];
    }

    public static function assertCallback(?array $pending, mixed $state, int $now): void
    {
        if ($pending === null || !is_string($state) || !is_string($pending['state'] ?? null)
            || !hash_equals($pending['state'], $state) || ($pending['expires'] ?? 0) <= $now) {
            throw new ApiError(403, 'Kirjautuminen vanheni. Aloita uudelleen.');
        }
    }

    /** Called only after Google's library has verified the JWT signature. */
    public static function identity(array $claims, string $clientId, string $nonce, int $now): array
    {
        if (($claims['aud'] ?? null) !== $clientId
            || !in_array($claims['iss'] ?? '', ['https://accounts.google.com', 'accounts.google.com'], true)
            || !is_int($claims['exp'] ?? null) || $claims['exp'] <= $now
            || !is_string($claims['nonce'] ?? null) || !hash_equals($nonce, $claims['nonce'])
            || !is_string($claims['sub'] ?? null) || $claims['sub'] === '' || strlen($claims['sub']) > 255
            || ($claims['email_verified'] ?? false) !== true
            || !is_string($claims['email'] ?? null) || strlen($claims['email']) > 320
            || !filter_var($claims['email'], FILTER_VALIDATE_EMAIL)
            || (isset($claims['azp']) && $claims['azp'] !== $clientId)) {
            throw new ApiError(403, 'Google-tiliä ei voitu varmistaa.');
        }
        return ['sub' => $claims['sub'], 'email' => $claims['email']];
    }

    public static function exchange(array $config, array $pending, string $code, ?Client $http = null): array
    {
        $http ??= new Client(['timeout' => 10, 'connect_timeout' => 3, 'allow_redirects' => false]);
        $handler = HttpHandlerFactory::build($http);
        $oauth = new OAuth2([
            'clientId' => $config['google']['clientId'],
            'clientSecret' => $config['google']['clientSecret'],
            'redirectUri' => $config['origin'] . '/api/auth.php',
            'tokenCredentialUri' => 'https://oauth2.googleapis.com/token',
            'codeVerifier' => $pending['verifier'],
        ]);
        $oauth->setCode($code);
        $tokens = $oauth->fetchAuthToken($handler);
        if (!is_string($tokens['id_token'] ?? null)) { throw new ApiError(403, 'Google-kirjautuminen epäonnistui.'); }
        $claims = (new AccessToken($handler))->verify($tokens['id_token'], ['audience' => $config['google']['clientId']]);
        if (!is_array($claims)) { throw new ApiError(403, 'Google-tiliä ei voitu varmistaa.'); }
        return self::identity($claims, $config['google']['clientId'], $pending['nonce'], time());
    }
}
