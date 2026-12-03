<?php

namespace App\Jobs;

use App\Services\NotificationOutboxService;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;

/**
 * Queued worker job that delivers one row from `notifications_outbox`.
 *
 * Retry count and terminal `FAILED` state (max 3 attempts) are persisted
 * directly on `notifications_outbox` by NotificationOutboxService.
 */
class SendOutboxNotificationJob implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $tries = 1;

    public function __construct(
        public readonly string $outboxId,
    ) {}

    public function handle(NotificationOutboxService $outbox): void
    {
        $outbox->processRow($this->outboxId);
    }
}
