<?php

declare(strict_types=1);

namespace AntinLadut;

use PDO;
use Throwable;

final class DeviceStore
{
    public function __construct(private PDO $pdo)
    {
        $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
        $pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
    }

    public function issueCode(int $now): string
    {
        $code = DeviceInput::newPairingCode();
        $this->pdo->prepare('DELETE FROM pairing_codes WHERE expires_at < ?')->execute([$now]);
        $this->pdo->prepare('INSERT INTO pairing_codes (code_hash, expires_at) VALUES (?, ?)')->execute([hash('sha256', $code), $now + 900]);
        return implode('-', str_split($code, 4));
    }

    public function attempt(string $address, int $now): void
    {
        $bucket = hash('sha256', $address);
        $driver = $this->pdo->getAttribute(PDO::ATTR_DRIVER_NAME);
        $insert = $driver === 'sqlite' ? 'INSERT OR IGNORE' : 'INSERT IGNORE';
        $this->pdo->prepare("$insert INTO pairing_limits (bucket, window_start, attempts) VALUES (?, ?, 0)")->execute([$bucket, $now]);
        // One atomic statement, including window rollover; no lost increments under concurrency.
        $this->pdo->prepare('UPDATE pairing_limits SET attempts = CASE WHEN window_start <= ? THEN 1 ELSE attempts + 1 END, window_start = CASE WHEN window_start <= ? THEN ? ELSE window_start END WHERE bucket = ?')->execute([$now - 60, $now - 60, $now, $bucket]);
        $query = $this->pdo->prepare('SELECT attempts FROM pairing_limits WHERE bucket = ?');
        $query->execute([$bucket]);
        if ((int) $query->fetchColumn() > 8) {
            throw new ApiError(429, 'Liian monta yritystä. Odota minuutti.');
        }
        $this->pdo->prepare('DELETE FROM pairing_limits WHERE window_start < ?')->execute([$now - 3600]);
    }

    public function pair(string $code, array $preferences, int $now): array
    {
        $this->pdo->beginTransaction();
        try {
            $consume = $this->pdo->prepare('DELETE FROM pairing_codes WHERE code_hash = ? AND expires_at > ?');
            $consume->execute([hash('sha256', $code), $now]);
            if ($consume->rowCount() !== 1) {
                throw new ApiError(403, 'Koodi on virheellinen, käytetty tai vanhentunut.');
            }
            $id = bin2hex(random_bytes(16));
            $token = bin2hex(random_bytes(32));
            $this->pdo->prepare('INSERT INTO devices (id, token_hash, preferences, created_at) VALUES (?, ?, ?, ?)')->execute([$id, hash('sha256', $token), json_encode($preferences, JSON_THROW_ON_ERROR), $now]);
            $this->pdo->commit();
            return ['id' => $id, 'token' => $token];
        } catch (Throwable $error) {
            $this->pdo->rollBack();
            throw $error;
        }
    }

    public function authenticate(?string $token, ?int $now = null): ?array
    {
        if (!is_string($token) || !preg_match('/^[a-f0-9]{64}$/D', $token)) {
            return null;
        }
        $query = $this->pdo->prepare('SELECT * FROM devices WHERE token_hash = ? AND created_at > ?');
        $query->execute([hash('sha256', $token), ($now ?? time()) - 365 * 86400]);
        return $query->fetch() ?: null;
    }

    public function savePreferences(string $id, array $preferences): void
    {
        $this->pdo->prepare('UPDATE devices SET preferences = ? WHERE id = ?')->execute([json_encode($preferences, JSON_THROW_ON_ERROR), $id]);
    }

    public function saveSubscription(string $id, ?array $subscription): void
    {
        $json = $subscription === null ? null : json_encode($subscription, JSON_THROW_ON_ERROR);
        $this->pdo->prepare('UPDATE devices SET subscription = ? WHERE id = ?')->execute([$json, $id]);
    }

    public function removeExpiredSubscription(string $id, string $previous): void
    {
        $this->pdo->prepare('UPDATE devices SET subscription = NULL WHERE id = ? AND subscription = ?')->execute([$id, $previous]);
    }

    public function reserveTest(string $id, int $now): void
    {
        $query = $this->pdo->prepare('UPDATE devices SET test_after = ? WHERE id = ? AND test_after <= ?');
        $query->execute([$now + 60, $id, $now]);
        if ($query->rowCount() !== 1) {
            throw new ApiError(429, 'Odota minuutti ennen seuraavaa testi-ilmoitusta.');
        }
    }

    public function revoke(string $id): void
    {
        $this->pdo->prepare('DELETE FROM devices WHERE id = ?')->execute([$id]);
    }
}
