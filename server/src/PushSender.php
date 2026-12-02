<?php

declare(strict_types=1);

namespace AntinLadut;

use Minishlink\WebPush\Subscription;
use Minishlink\WebPush\WebPush;

final class PushSender
{
    public function __construct(private array $keys, private string $subject)
    {
    }

    public function send(array $subscription, array $payload): array
    {
        $push = new WebPush(['VAPID' => [
            'subject' => $this->subject,
            'publicKey' => $this->keys['publicKey'],
            'privateKey' => $this->keys['privateKey'],
        ]], ['TTL' => 60, 'urgency' => 'normal'], 10, ['allow_redirects' => false, 'connect_timeout' => 3], new \Psr\Log\NullLogger());
        $report = $push->sendOneNotification(Subscription::create($subscription), json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR));
        // Never log endpoints, authentication keys or full provider error responses.
        return ['success' => $report->isSuccess(), 'expired' => $report->isSubscriptionExpired()];
    }
}
