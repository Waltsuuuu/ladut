<?php

declare(strict_types=1);

namespace Ladut;

use PDO;

final class MorningStore
{
    public function __construct(private PDO $pdo)
    {
        $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
        $pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
    }

    public function devices(int $now): array
    {
        $query = $this->pdo->prepare('SELECT d.id, d.account_id, d.subscription, a.preferences FROM devices d INNER JOIN accounts a ON a.id = d.account_id WHERE d.subscription IS NOT NULL AND d.created_at > ?');
        $query->execute([$now - 365 * 86400]);
        return $query->fetchAll();
    }

    public function enqueue(array $device, string $date, int $now, ?array $dayBounds = null, string $timeZone = 'Europe/Helsinki'): void
    {
        if ($dayBounds !== null) {
            // A timezone edit must not resend a summary already sent during this local day.
            $sent = $this->pdo->prepare("SELECT id FROM morning_deliveries WHERE device_id = ? AND status = 'sent' AND sent_at >= ? AND sent_at < ? LIMIT 1");
            $sent->execute([$device['id'], ...$dayBounds]);
            if ($sent->fetchColumn() !== false) return;
        }
        $insert = $this->pdo->getAttribute(PDO::ATTR_DRIVER_NAME) === 'sqlite' ? 'INSERT OR IGNORE' : 'INSERT IGNORE';
        $this->pdo->prepare("$insert INTO morning_deliveries (id, device_id, account_id, local_date, time_zone, status, next_attempt, created_at) VALUES (?, ?, ?, ?, ?, 'pending', ?, ?)")->execute([bin2hex(random_bytes(16)), $device['id'], $device['account_id'], $date, $timeZone, $now, $now]);
    }

    public function claim(?string $date, int $now): ?array
    {
        $dateFilter = $date === null ? '' : 'local_date = ? AND ';
        $query = $this->pdo->prepare("SELECT * FROM morning_deliveries WHERE {$dateFilter}attempts < 5 AND ((status = 'pending' AND next_attempt <= ?) OR (status = 'sending' AND lease_until <= ?)) ORDER BY next_attempt, id LIMIT 1");
        $query->execute($date === null ? [$now, $now] : [$date, $now, $now]);
        $job = $query->fetch();
        if (!$job) return null;
        $claim = $this->pdo->prepare("UPDATE morning_deliveries SET status = 'sending', attempts = attempts + 1, lease_until = ? WHERE id = ? AND attempts = ? AND ((status = 'pending' AND next_attempt <= ?) OR (status = 'sending' AND lease_until <= ?))");
        $claim->execute([$now + 120, $job['id'], $job['attempts'], $now, $now]);
        if ($claim->rowCount() !== 1) return null;
        $job['attempts'] = (int) $job['attempts'] + 1;
        $job['lease_until'] = $now + 120;
        return $job;
    }

    public function device(string $id, int $now): ?array
    {
        $query = $this->pdo->prepare('SELECT d.id, d.account_id, d.subscription, a.preferences FROM devices d INNER JOIN accounts a ON a.id = d.account_id WHERE d.id = ? AND d.created_at > ?');
        $query->execute([$id, $now - 365 * 86400]);
        return $query->fetch() ?: null;
    }

    public function summary(array $job, array $summary): void
    {
        $this->pdo->prepare('UPDATE morning_deliveries SET summary = ? WHERE id = ? AND status = ? AND attempts = ?')->execute([json_encode($summary, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR), $job['id'], 'sending', $job['attempts']]);
    }

    public function finish(array $job, string $status, int $now, int $nextAttempt = 0): void
    {
        $this->pdo->prepare('UPDATE morning_deliveries SET status = ?, next_attempt = ?, lease_until = 0, sent_at = ? WHERE id = ? AND status = ? AND attempts = ?')->execute([$status, $nextAttempt, $status === 'sent' ? $now : null, $job['id'], 'sending', $job['attempts']]);
    }

    public function defer(array $job, int $now): void
    {
        // A time moved into the future is not a failed delivery attempt.
        $this->pdo->prepare("UPDATE morning_deliveries SET status = 'pending', attempts = attempts - 1, next_attempt = ?, lease_until = 0 WHERE id = ? AND status = 'sending' AND attempts = ?")->execute([$now + 60, $job['id'], $job['attempts']]);
    }

    public function expire(string $deviceId, string $date, string $timeZone, int $now): void
    {
        $this->pdo->prepare("UPDATE morning_deliveries SET status = 'failed', lease_until = 0 WHERE device_id = ? AND status IN ('pending', 'sending') AND (local_date <> ? OR time_zone <> ? OR (attempts >= 5 AND lease_until <= ?))")->execute([$deviceId, $date, $timeZone, $now]);
    }

    public function cleanup(int $now): void
    {
        $this->pdo->prepare('DELETE FROM morning_deliveries WHERE created_at < ?')->execute([$now - 31 * 86400]);
    }

    public function removeExpiredSubscription(string $id, string $previous): void
    {
        $this->pdo->prepare('UPDATE devices SET subscription = NULL WHERE id = ? AND subscription = ?')->execute([$id, $previous]);
    }
}
