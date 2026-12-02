<?php

declare(strict_types=1);

namespace AntinLadut;

use Closure;
use DateTimeImmutable;
use RuntimeException;
use Throwable;

final class ReportCache
{
    public const TTL_SECONDS = 300;
    public const MAX_FALLBACK_SECONDS = 86400;
    public const RETRY_SECONDS = 60;

    public function __construct(private string $directory, private Closure $fetch)
    {
        if (!is_dir($directory) && !mkdir($directory, 0700, true) && !is_dir($directory)) {
            throw new RuntimeException('Storage unavailable');
        }
    }

    public function get(DateTimeImmutable $now): array
    {
        $cached = $this->read();
        if ($this->age($cached, $now) < self::TTL_SECONDS) {
            return $this->response($cached, $now, false);
        }
        $lock = fopen($this->directory . '/refresh.lock', 'c');
        if ($lock === false) {
            throw new RuntimeException('Cache lock unavailable');
        }
        $locked = false;
        try {
            $locked = flock($lock, LOCK_EX | LOCK_NB);
            if (!$locked) {
                return $this->fallback($cached, $now);
            }
            // Another worker may have refreshed while this request was waiting.
            $cached = $this->read();
            if ($this->age($cached, $now) < self::TTL_SECONDS) {
                return $this->response($cached, $now, false);
            }
            $retryPath = $this->directory . '/retry-after';
            $retryAfter = is_file($retryPath) ? (int) file_get_contents($retryPath) : 0;
            if ($retryAfter > $now->getTimestamp()) {
                return $this->fallback($cached, $now);
            }
            try {
                $reports = ($this->fetch)();
                $snapshot = ['fetchedAt' => $now->format(DATE_ATOM), 'reports' => $reports];
                $this->write($snapshot);
                if (is_file($retryPath)) {
                    unlink($retryPath);
                }
                return $this->response($snapshot, $now, false);
            } catch (Throwable $error) {
                file_put_contents($retryPath, (string) ($now->getTimestamp() + self::RETRY_SECONDS), LOCK_EX);
                error_log('Antin ladut: trail source refresh failed (' . get_class($error) . ')');
                return $this->fallback($cached, $now);
            }
        } finally {
            if ($locked) {
                flock($lock, LOCK_UN);
            }
            fclose($lock);
        }
    }

    private function read(): ?array
    {
        $path = $this->directory . '/reports.json';
        if (!is_file($path)) {
            return null;
        }
        try {
            $data = json_decode((string) file_get_contents($path), true, 64, JSON_THROW_ON_ERROR);
            if (!is_array($data) || !isset($data['fetchedAt'], $data['reports']) || !is_array($data['reports']) || !array_is_list($data['reports'])) {
                return null;
            }
            ReportMapper::date($data['fetchedAt']);
            return $data;
        } catch (Throwable) {
            return null;
        }
    }

    private function age(?array $snapshot, DateTimeImmutable $now): int
    {
        if ($snapshot === null) {
            return PHP_INT_MAX;
        }
        $age = $now->getTimestamp() - (new DateTimeImmutable($snapshot['fetchedAt']))->getTimestamp();
        return $age < 0 ? PHP_INT_MAX : $age;
    }

    private function fallback(?array $snapshot, DateTimeImmutable $now): array
    {
        if ($snapshot === null || $this->age($snapshot, $now) > self::MAX_FALLBACK_SECONDS) {
            throw new RuntimeException('No recent cached reports');
        }
        return $this->response($snapshot, $now, true);
    }

    private function response(array $snapshot, DateTimeImmutable $now, bool $isFallback): array
    {
        return [...$snapshot, 'servedAt' => $now->format(DATE_ATOM), 'isFallback' => $isFallback];
    }

    private function write(array $snapshot): void
    {
        $temporary = tempnam($this->directory, 'reports-');
        if ($temporary === false) {
            throw new RuntimeException('Cannot write cache');
        }
        try {
            chmod($temporary, 0600);
            if (file_put_contents($temporary, json_encode($snapshot, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR)) === false
                || !rename($temporary, $this->directory . '/reports.json')) {
                throw new RuntimeException('Cannot save cache');
            }
        } finally {
            if (is_file($temporary)) {
                unlink($temporary);
            }
        }
    }
}
