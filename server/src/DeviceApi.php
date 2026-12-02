<?php

declare(strict_types=1);

namespace AntinLadut;

use Closure;

final class DeviceApi
{
    public function __construct(
        private DeviceStore $store,
        private array $knownIds,
        private string $origin,
        private string $publicKey,
        private Closure $sendPush,
    ) {
    }

    public function handle(string $resource, string $method, ?string $origin, string $contentType, array $body, ?string $token, string $address, int $now): array
    {
        $allowed = match ($resource) {
            'device' => ['GET', 'POST', 'PUT', 'DELETE'],
            'subscription' => ['POST', 'DELETE'],
            'test' => ['POST'],
            default => [],
        };
        if (!in_array($method, $allowed, true)) {
            throw new ApiError(405, 'Pyyntötapaa ei tueta.');
        }
        if ($method !== 'GET') {
            self::assertOrigin($origin, $this->origin, $contentType);
        }
        $device = $this->store->authenticate($token, $now);
        if ($resource === 'device' && $method === 'GET') {
            return ['body' => $this->status($device)];
        }
        if ($resource === 'device' && $method === 'POST') {
            if ($device !== null) {
                throw new ApiError(409, 'Tämä laite on jo yhdistetty.');
            }
            $this->store->attempt($address, $now);
            $code = DeviceInput::pairingCode($body['code'] ?? null);
            $preferences = DeviceInput::preferences($body['preferences'] ?? null, $this->knownIds);
            $created = $this->store->pair($code, $preferences, $now);
            return ['body' => $this->status($this->store->authenticate($created['token'], $now)), 'cookie' => $created['token']];
        }
        if ($device === null) {
            throw new ApiError(401, 'Yhdistä tämä laite ensin.');
        }
        if ($resource === 'device' && $method === 'PUT') {
            $preferences = DeviceInput::preferences($body['preferences'] ?? null, $this->knownIds);
            $this->store->savePreferences($device['id'], $preferences);
            return ['body' => ['ok' => true]];
        }
        if ($resource === 'device' && $method === 'DELETE') {
            $this->store->revoke($device['id']);
            return ['body' => ['ok' => true], 'cookie' => ''];
        }
        if ($resource === 'subscription') {
            $subscription = $method === 'DELETE' ? null : DeviceInput::subscription($body['subscription'] ?? null);
            $this->store->saveSubscription($device['id'], $subscription);
            return ['body' => ['ok' => true]];
        }
        if ($device['subscription'] === null) {
            throw new ApiError(409, 'Ota ilmoitukset ensin käyttöön.');
        }
        $this->store->reserveTest($device['id'], $now);
        // Revalidate stored destinations before making any outbound push request.
        $subscription = DeviceInput::subscription(json_decode($device['subscription'], true, 16, JSON_THROW_ON_ERROR));
        $result = ($this->sendPush)($subscription, [
            'title' => 'Antin ladut',
            'body' => 'Testi-ilmoitus saapui! Ladut ovat nyt yhden napautuksen päässä.',
            'url' => '/',
            'tag' => 'antin-ladut-test',
        ]);
        if ($result['expired']) {
            $this->store->removeExpiredSubscription($device['id'], $device['subscription']);
            throw new ApiError(410, 'Ilmoitustilaus on vanhentunut. Ota ilmoitukset uudelleen käyttöön.');
        }
        if (!$result['success']) {
            throw new ApiError(502, 'Ilmoituspalvelu ei hyväksynyt testiä. Yritä minuutin kuluttua uudelleen.');
        }
        return ['body' => ['ok' => true, 'message' => 'Testi lähetetty ilmoituspalveluun. Tarkista puhelimesi ilmoitukset.']];
    }

    public static function assertOrigin(?string $actual, string $expected, string $contentType): void
    {
        if ($actual !== $expected || strtolower(trim(explode(';', $contentType)[0])) !== 'application/json') {
            throw new ApiError(403, 'Pyyntö ei ole sallittu tästä osoitteesta.');
        }
    }

    private function status(?array $device): array
    {
        if ($device === null) {
            return ['ready' => true, 'paired' => false];
        }
        return [
            'ready' => true,
            'paired' => true,
            'deviceId' => $device['id'],
            'preferences' => json_decode($device['preferences'], true, 32, JSON_THROW_ON_ERROR),
            'publicKey' => $this->publicKey,
            'subscribed' => $device['subscription'] !== null,
            'scheduledDelivery' => false,
        ];
    }
}
