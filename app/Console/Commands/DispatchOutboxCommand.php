<?php

namespace App\Console\Commands;

use App\Jobs\SendOutboxNotificationJob;
use App\Services\NotificationOutboxService;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

/**
 * Sweep due PENDING rows from `notifications_outbox` and dispatch or process them.
 */
class DispatchOutboxCommand extends Command
{
    protected $signature = 'tatap:dispatch-outbox
                            {--limit=50 : Maximum pending outbox rows to process}
                            {--sync : Process rows synchronously instead of queueing}';

    protected $description = 'Dispatch due PENDING WhatsApp notifications from notifications_outbox';

    /**
     * @var list<string>
     */
    protected $aliases = ['outbox:dispatch'];

    public function handle(NotificationOutboxService $outbox): int
    {
        $limit = max(1, min(500, (int) $this->option('limit')));
        $maxAttempts = max(1, (int) config('tatap.whatsapp.max_attempts', 3));
        $sync = (bool) $this->option('sync');

        $rows = DB::table('notifications_outbox')
            ->where('status', 'PENDING')
            ->where('attempts', '<', $maxAttempts)
            ->where('scheduled_at', '<=', now())
            ->orderBy('scheduled_at')
            ->limit($limit)
            ->pluck('id');

        $count = 0;

        foreach ($rows as $id) {
            if ($sync) {
                $outbox->processRow((string) $id);
            } else {
                SendOutboxNotificationJob::dispatch((string) $id);
            }
            $count++;
        }

        $this->info("Dispatched {$count} outbox notification(s).");

        return self::SUCCESS;
    }
}
