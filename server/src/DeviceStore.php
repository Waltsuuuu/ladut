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

    public function attempt(string $address, int $now): void
    {
        $bucket = hash('sha256', $address);
        $driver = $this->pdo->getAttribute(PDO::ATTR_DRIVER_NAME);
        $insert = $driver === 'sqlite' ? 'INSERT OR IGNORE' : 'INSERT IGNORE';
        $this->pdo->prepare("$insert INTO auth_limits (bucket, window_start, attempts) VALUES (?, ?, 0)")->execute([$bucket, $now]);
        // One atomic statement, including window rollover; no lost increments under concurrency.
        $this->pdo->prepare('UPDATE auth_limits SET attempts = CASE WHEN window_start <= ? THEN 1 ELSE attempts + 1 END, window_start = CASE WHEN window_start <= ? THEN ? ELSE window_start END WHERE bucket = ?')->execute([$now - 60, $now - 60, $now, $bucket]);
        $query = $this->pdo->prepare('SELECT attempts FROM auth_limits WHERE bucket = ?');
        $query->execute([$bucket]);
        if ((int) $query->fetchColumn() > 8) {
            throw new ApiError(429, 'Liian monta yritystä. Odota minuutti.');
        }
        $this->pdo->prepare('DELETE FROM auth_limits WHERE window_start < ?')->execute([$now - 3600]);
    }

    /** Identity must come exclusively from verified Google claims. */
    public function signIn(array $identity, array $initialPreferences, int $now, ?string $previousToken = null): array
    {
        $this->pdo->beginTransaction();
        try {
            $driver = $this->pdo->getAttribute(PDO::ATTR_DRIVER_NAME);
            $insert = $driver === 'sqlite' ? 'INSERT OR IGNORE' : 'INSERT IGNORE';
            // Concurrent first sign-ins share one account; existing choices always win.
            $this->pdo->prepare("$insert INTO accounts (id, google_sub, email, preferences, created_at) VALUES (?, ?, ?, ?, ?)")->execute([
                bin2hex(random_bytes(16)), $identity['sub'], $identity['email'], json_encode($initialPreferences, JSON_THROW_ON_ERROR), $now,
            ]);
            $query = $this->pdo->prepare('SELECT id, preferences FROM accounts WHERE google_sub = ?');
            $query->execute([$identity['sub']]);
            $account = $query->fetch();
            if (!$account) { throw new \RuntimeException('Account creation failed'); }
            $this->pdo->prepare('UPDATE accounts SET email = ? WHERE id = ?')->execute([$identity['email'], $account['id']]);
            // Remove this browser's previous session/subscription on account switching.
            if (is_string($previousToken) && preg_match('/^[a-f0-9]{64}$/D', $previousToken)) {
                $this->pdo->prepare('DELETE FROM devices WHERE token_hash = ?')->execute([hash('sha256', $previousToken)]);
            }
            $id = bin2hex(random_bytes(16));
            $token = bin2hex(random_bytes(32));
            $this->pdo->prepare('INSERT INTO devices (id, token_hash, preferences, account_id, created_at) VALUES (?, ?, ?, ?, ?)')->execute([
                $id, hash('sha256', $token), $account['preferences'], $account['id'], $now,
            ]);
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
        $query = $this->pdo->prepare('SELECT d.*, a.preferences AS account_preferences, a.email FROM devices d INNER JOIN accounts a ON a.id = d.account_id WHERE d.token_hash = ? AND d.created_at > ?');
        $query->execute([hash('sha256', $token), ($now ?? time()) - 365 * 86400]);
        return $query->fetch() ?: null;
    }

    public function savePreferences(string $id, array $preferences): void
    {
        $this->pdo->prepare('UPDATE accounts SET preferences = ? WHERE id = (SELECT account_id FROM devices WHERE id = ?)')->execute([json_encode($preferences, JSON_THROW_ON_ERROR), $id]);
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

    public function latestMorning(string $accountId): ?array
    {
        $query = $this->pdo->prepare("SELECT summary FROM morning_deliveries WHERE account_id = ? AND status = 'sent' AND summary IS NOT NULL ORDER BY local_date DESC, sent_at DESC LIMIT 1");
        $query->execute([$accountId]);
        $summary = $query->fetchColumn();
        return $summary === false ? null : json_decode($summary, true, 64, JSON_THROW_ON_ERROR);
    }

    public function revoke(string $id): void
    {
        $this->pdo->prepare('DELETE FROM devices WHERE id = ?')->execute([$id]);
    }
}
