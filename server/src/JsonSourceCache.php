<?php

declare(strict_types=1);

namespace Ladut;

use Closure;
use DateTimeImmutable;
use RuntimeException;
use Throwable;

/** Separate bounded caches for public trail metadata and weather; never reset source timestamps. */
final class JsonSourceCache
{
    public function __construct(private string $directory, private int $ttl, private int $maxAge)
    {
        if (!is_dir($directory) && !mkdir($directory, 0700, true) && !is_dir($directory)) {
            throw new RuntimeException('Source storage unavailable');
        }
    }

    public function get(Closure $fetch, DateTimeImmutable $now): array
    {
        $cached = $this->read();
        if ($this->age($cached, $now) < $this->ttl) {
            return [...$cached, 'isFallback' => false];
        }
        $lock = fopen($this->directory . '/refresh.lock', 'c');
        if ($lock === false) {
            throw new RuntimeException('Source lock unavailable');
        }
        $locked = false;
        try {
            $locked = flock($lock, LOCK_EX | LOCK_NB);
            if (!$locked) {
                return $this->fallback($cached, $now);
            }
            $cached = $this->read();
            if ($this->age($cached, $now) < $this->ttl) {
                return [...$cached, 'isFallback' => false];
            }
            $retry = $this->directory . '/retry-after';
            if (is_file($retry) && (int) file_get_contents($retry) > $now->getTimestamp()) {
                return $this->fallback($cached, $now);
            }
            try {
                $data = $fetch();
                if (!is_array($data)) {
                    throw new RuntimeException('Invalid source payload');
                }
                $snapshot = ['fetchedAt' => $now->format(DATE_ATOM), 'data' => $data];
                $temporary = tempnam($this->directory, 'source-');
                if ($temporary === false) {
                    throw new RuntimeException('Source cache unavailable');
                }
                try {
                    chmod($temporary, 0600);
                    if (file_put_contents($temporary, json_encode($snapshot, JSON_THROW_ON_ERROR)) === false
                        || !rename($temporary, $this->directory . '/data.json')) {
                        throw new RuntimeException('Cannot save source data');
                    }
                } finally {
                    if (is_file($temporary)) {
                        unlink($temporary);
                    }
                }
                if (is_file($retry)) {
                    unlink($retry);
                }
                return [...$snapshot, 'isFallback' => false];
            } catch (Throwable $error) {
                file_put_contents($retry, (string) ($now->getTimestamp() + 60), LOCK_EX);
                error_log('Ladut: detail source failed (' . get_class($error) . ')');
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
        try {
            $file = $this->directory . '/data.json';
            $data = is_file($file) ? json_decode((string) file_get_contents($file), true, 64, JSON_THROW_ON_ERROR) : null;
            if (!is_array($data) || !is_string($data['fetchedAt'] ?? null) || !is_array($data['data'] ?? null)) {
                return null;
            }
            ReportMapper::date($data['fetchedAt']);
            return $data;
        } catch (Throwable) {
            return null;
        }
    }

    private function age(?array $data, DateTimeImmutable $now): int
    {
        $age = $data === null ? -1 : $now->getTimestamp() - (new DateTimeImmutable($data['fetchedAt']))->getTimestamp();
        return $age < 0 ? PHP_INT_MAX : $age;
    }

    private function fallback(?array $data, DateTimeImmutable $now): array
    {
        if ($data === null || $this->age($data, $now) > $this->maxAge) {
            throw new RuntimeException('No recent source cache');
        }
        return [...$data, 'isFallback' => true];
    }
}
