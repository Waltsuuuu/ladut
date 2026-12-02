<?php

declare(strict_types=1);

namespace AntinLadut;

use RuntimeException;

final class SourceClient
{
    public const URL = 'https://api.hel.fi/servicemap/v2/unit/?service=191&municipality=helsinki,vantaa&only=id,name,municipality&include=observations&page_size=1000';

    public function fetch(): array
    {
        $curl = curl_init(self::URL);
        if ($curl === false) {
            throw new RuntimeException('Source client could not start');
        }
        $body = '';
        curl_setopt_array($curl, [
            CURLOPT_CONNECTTIMEOUT => 3,
            CURLOPT_TIMEOUT => 8,
            CURLOPT_FOLLOWLOCATION => false,
            CURLOPT_PROTOCOLS => CURLPROTO_HTTPS,
            CURLOPT_HTTPHEADER => ['Accept: application/json'],
            CURLOPT_USERAGENT => 'AntinLadut/0.1 (personal trail conditions)',
            CURLOPT_WRITEFUNCTION => static function ($handle, string $chunk) use (&$body): int {
                if (strlen($body) + strlen($chunk) > 2_000_000) {
                    return 0;
                }
                $body .= $chunk;
                return strlen($chunk);
            },
        ]);
        try {
            $ok = curl_exec($curl);
            if ($ok === false || curl_getinfo($curl, CURLINFO_RESPONSE_CODE) !== 200) {
                throw new RuntimeException('Source request failed');
            }
            $data = json_decode($body, true, 64, JSON_THROW_ON_ERROR);
            if (!is_array($data)) {
                throw new RuntimeException('Invalid source JSON');
            }
            return ReportMapper::map($data);
        } finally {
            curl_close($curl);
        }
    }
}
