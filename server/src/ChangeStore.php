<?php

declare(strict_types=1);

namespace Ladut;

use DateTimeImmutable;
use PDO;
use Throwable;

final class ChangeStore
{
    public function __construct(private PDO $pdo)
    {
        $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
        $pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
    }

    public function observe(array $device, string $trailId, string $kind, ?array $report, DateTimeImmutable $now): string
    {
        $at = $now->getTimestamp();
        if ($report !== null && (new DateTimeImmutable($report['reportedAt']))->getTimestamp() > $at + 300) return 'ignored';
        $time = $report === null ? '' : TrailChanges::time($report);
        $value = $report === null ? '' : TrailChanges::value($report);
        $this->pdo->beginTransaction();
        try {
            $query = $this->pdo->prepare('SELECT report_time, value_key FROM trail_change_state WHERE device_id = ? AND trail_id = ? AND kind = ?');
            $query->execute([$device['id'], $trailId, $kind]); $old = $query->fetch();
            if (!$old) {
                $this->pdo->prepare('INSERT INTO trail_change_state (device_id, trail_id, kind, report_time, value_key, updated_at) VALUES (?, ?, ?, ?, ?, ?)')->execute([$device['id'], $trailId, $kind, $time, $value, $at]);
                $this->pdo->commit(); return 'seeded';
            }
            if ($report === null || $time < $old['report_time'] || ($time === $old['report_time'] && $value === $old['value_key'])) {
                $this->pdo->commit(); return 'unchanged';
            }
            $this->pdo->prepare('UPDATE trail_change_state SET report_time = ?, value_key = ?, updated_at = ? WHERE device_id = ? AND trail_id = ? AND kind = ?')->execute([$time, $value, $at, $device['id'], $trailId, $kind]);
            // Repeated condition values keep a previously queued meaningful change.
            if ($kind === 'condition' && $value === $old['value_key']) { $this->pdo->commit(); return 'unchanged'; }
            // Cancel older queued reports even if a corrected event was sent previously.
            $this->pdo->prepare("UPDATE change_deliveries SET status = 'superseded', lease_until = 0 WHERE device_id = ? AND trail_id = ? AND kind = ? AND status IN ('pending', 'sending')")->execute([$device['id'], $trailId, $kind]);
            $changed = $kind === 'maintenance' || $value !== $old['value_key'];
            $fingerprint = TrailChanges::fingerprint($report);
            if (!$changed || !TrailChanges::fresh($report, $now) || $this->covered($device['id'], $trailId, $kind, $fingerprint, $now, json_decode($device['preferences'], true, 32, JSON_THROW_ON_ERROR))) {
                $this->pdo->commit(); return 'unchanged';
            }
            $insert = $this->pdo->getAttribute(PDO::ATTR_DRIVER_NAME) === 'sqlite' ? 'INSERT OR IGNORE' : 'INSERT IGNORE';
            $query = $this->pdo->prepare("$insert INTO change_deliveries (id, device_id, account_id, trail_id, kind, fingerprint, report, status, next_attempt, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?)");
            $query->execute([bin2hex(random_bytes(16)), $device['id'], $device['account_id'], $trailId, $kind, $fingerprint, json_encode($report, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR), $at, $at, $at + 86400]);
            $queued = $query->rowCount() === 1;
            $this->pdo->commit(); return $queued ? 'queued' : 'unchanged';
        } catch (Throwable $error) { if ($this->pdo->inTransaction()) $this->pdo->rollBack(); throw $error; }
    }

    public function prune(string $deviceId, array $selected): void
    {
        $query = $this->pdo->prepare('SELECT trail_id, kind FROM trail_change_state WHERE device_id = ?'); $query->execute([$deviceId]);
        foreach ($query->fetchAll() as $row) {
            if (isset($selected[$row['trail_id']][$row['kind']])) continue;
            $this->pdo->prepare('DELETE FROM trail_change_state WHERE device_id = ? AND trail_id = ? AND kind = ?')->execute([$deviceId, $row['trail_id'], $row['kind']]);
            $this->pdo->prepare("UPDATE change_deliveries SET status = 'cancelled', lease_until = 0 WHERE device_id = ? AND trail_id = ? AND kind = ? AND status IN ('pending', 'sending')")->execute([$deviceId, $row['trail_id'], $row['kind']]);
        }
    }

    public function covered(string $deviceId, string $trailId, string $kind, string $fingerprint, DateTimeImmutable $now, array $preferences = []): bool
    {
        $query = $this->pdo->prepare("SELECT summary FROM morning_deliveries WHERE device_id = ? AND sent_at >= ? AND sent_at < ? AND status = 'sent'");
        $query->execute([$deviceId, ...MorningSummary::dayBounds($now, $preferences)]);
        foreach ($query->fetchAll(PDO::FETCH_COLUMN) as $summary) {
            if (!is_string($summary)) continue;
            foreach (json_decode($summary, true, 32, JSON_THROW_ON_ERROR)['rows'] ?? [] as $row) {
                if ($row['trailId'] === $trailId && ($row['reportKeys'][$kind] ?? null) === $fingerprint) return true;
            }
        }
        return false;
    }

    public function claim(int $now): array
    {
        $where = "attempts < 5 AND expires_at > ? AND ((status = 'pending' AND next_attempt <= ?) OR (status = 'sending' AND lease_until <= ?))";
        $query = $this->pdo->prepare("SELECT device_id, trail_id FROM change_deliveries WHERE $where ORDER BY next_attempt, id LIMIT 1");
        $query->execute([$now, $now, $now]); $first = $query->fetch();
        if (!$first) return [];
        $query = $this->pdo->prepare("SELECT * FROM change_deliveries WHERE device_id = ? AND trail_id = ? AND $where ORDER BY kind LIMIT 2");
        $query->execute([$first['device_id'], $first['trail_id'], $now, $now, $now]); $jobs = [];
        foreach ($query->fetchAll() as $job) {
            $claim = $this->pdo->prepare("UPDATE change_deliveries SET status = 'sending', attempts = attempts + 1, lease_until = ? WHERE id = ? AND attempts = ? AND ((status = 'pending' AND next_attempt <= ?) OR (status = 'sending' AND lease_until <= ?))");
            $claim->execute([$now + 120, $job['id'], $job['attempts'], $now, $now]);
            if ($claim->rowCount() !== 1) continue;
            $job['attempts'] = (int) $job['attempts'] + 1; $jobs[] = $job;
        }
        return $jobs;
    }

    public function finish(array $job, string $status, int $now, ?int $next = null, bool $defer = false): void
    {
        $this->pdo->prepare('UPDATE change_deliveries SET status = ?, next_attempt = ?, lease_until = 0, sent_at = ?, attempts = attempts - ? WHERE id = ? AND status = ? AND attempts = ?')->execute([$status, $next ?? 0, $status === 'sent' ? $now : null, $defer ? 1 : 0, $job['id'], 'sending', $job['attempts']]);
    }

    public function cleanup(int $now): void
    {
        $this->pdo->prepare("UPDATE change_deliveries SET status = 'failed', lease_until = 0 WHERE status IN ('pending', 'sending') AND (expires_at <= ? OR (attempts >= 5 AND lease_until <= ?))")->execute([$now, $now]);
        $this->pdo->prepare('DELETE FROM trail_change_state WHERE device_id NOT IN (SELECT id FROM devices WHERE subscription IS NOT NULL AND account_id IS NOT NULL AND created_at > ?)')->execute([$now - 365 * 86400]);
        $this->pdo->prepare('DELETE FROM change_deliveries WHERE created_at < ?')->execute([$now - 31 * 86400]);
    }
}
