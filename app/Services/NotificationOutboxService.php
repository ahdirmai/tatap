<?php

namespace App\Services;

use App\Jobs\SendOutboxNotificationJob;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Transactional outbox writer and worker processor for WhatsApp notifications (03 §2, §4.1, F-31).
 *
 * Enforces dedupe_key uniqueness, template rendering, exponential retry backoff,
 * and terminal FAILED status after exactly 3 attempts (never DEAD).
 */
class NotificationOutboxService
{
    public function __construct(
        private readonly WhatsAppGatewayService $gateway,
    ) {}

    /**
     * Substitute `{{var}}` placeholders in a WA template body.
     *
     * @param  array<string, scalar|null>  $variables
     */
    public function renderTemplate(string $body, array $variables): string
    {
        return (string) preg_replace_callback(
            '/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/',
            static function (array $matches) use ($variables): string {
                $key = $matches[1];

                if (! array_key_exists($key, $variables) || $variables[$key] === null) {
                    return $matches[0];
                }

                return (string) $variables[$key];
            },
            $body,
        );
    }

    /**
     * Enqueue a notification row in `notifications_outbox` and dispatch the delivery job.
     *
     * @param  array<string, scalar|null>  $variables
     */
    public function enqueue(
        string $recipient,
        string $templateCode,
        array $variables = [],
        ?string $dedupeKey = null,
        ?string $provider = null,
        ?string $customMessage = null,
        bool $dispatchJob = true,
    ): object {
        if ($dedupeKey !== null && $dedupeKey !== '') {
            $existing = DB::table('notifications_outbox')
                ->where('dedupe_key', $dedupeKey)
                ->first();

            if ($existing !== null) {
                return $existing;
            }
        }

        $normalizedRecipient = WhatsAppGatewayService::normalizePhone($recipient);
        if ($normalizedRecipient === '') {
            $normalizedRecipient = trim($recipient);
        }

        $template = DB::table('wa_templates')
            ->where('code', $templateCode)
            ->where('is_active', true)
            ->first();

        if ($customMessage !== null && trim($customMessage) !== '') {
            $renderedMessage = $this->renderTemplate($customMessage, $variables);
        } elseif ($template !== null) {
            $renderedMessage = $this->renderTemplate((string) $template->body, $variables);
        } else {
            $renderedMessage = isset($variables['message']) && is_string($variables['message'])
                ? $variables['message']
                : "[TATAP] Notifikasi {$templateCode}";
        }

        $resolvedProvider = strtoupper($provider ?? (string) config('tatap.whatsapp.provider', WhatsAppGatewayService::PROVIDER_WAHA));
        if (! in_array($resolvedProvider, [WhatsAppGatewayService::PROVIDER_WAHA, WhatsAppGatewayService::PROVIDER_CLOUD_API], true)) {
            $resolvedProvider = WhatsAppGatewayService::PROVIDER_WAHA;
        }

        $templateVarNames = [];
        if ($template !== null && is_string($template->variables)) {
            $decodedVars = json_decode($template->variables, true);
            if (is_array($decodedVars)) {
                $templateVarNames = array_values(array_filter($decodedVars, 'is_string'));
            }
        }

        $orderedParams = [];
        foreach ($templateVarNames as $varName) {
            $orderedParams[] = (string) ($variables[$varName] ?? '');
        }

        $payload = [
            'message' => $renderedMessage,
            'variables' => $variables,
            'provider_template_id' => $template?->provider_template_id,
            'template_params' => $orderedParams,
            'language' => $template?->language ?? 'id',
        ];

        $id = (string) Str::uuid();
        $now = now();

        // FREE plan: weekly quota is enforced before dispatch, never silently dropped.
        $weeklyLimit = $this->gateway->weeklyLimit();
        $weeklyUsage = $weeklyLimit === null ? 0 : $this->gateway->weeklyUsage();
        $limitReached = $weeklyLimit !== null && $weeklyUsage >= $weeklyLimit;

        try {
            DB::table('notifications_outbox')->insert([
                'id' => $id,
                'channel' => 'WA',
                'provider' => $resolvedProvider,
                'recipient' => mb_substr($normalizedRecipient, 0, 120),
                'template' => mb_substr($templateCode, 0, 50),
                'template_id' => $template?->id,
                'payload' => json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
                'status' => $limitReached ? 'FAILED' : 'PENDING',
                'attempts' => $limitReached ? 3 : 0,
                'last_error' => $limitReached
                    ? "WEEKLY_LIMIT_REACHED: paket FREE dibatasi {$weeklyLimit} pesan per minggu."
                    : null,
                'dedupe_key' => $dedupeKey !== null && $dedupeKey !== '' ? mb_substr($dedupeKey, 0, 120) : null,
                'provider_message_id' => null,
                'provider_status' => null,
                'scheduled_at' => $now,
                'sent_at' => null,
                'created_at' => $now,
            ]);
        } catch (QueryException $e) {
            if ($dedupeKey !== null && $dedupeKey !== '' && $e->getCode() === '23505') {
                $existing = DB::table('notifications_outbox')
                    ->where('dedupe_key', $dedupeKey)
                    ->first();

                if ($existing !== null) {
                    return $existing;
                }
            }

            throw $e;
        }

        if ($dispatchJob && ! $limitReached) {
            SendOutboxNotificationJob::dispatch($id);
        }

        return DB::table('notifications_outbox')->where('id', $id)->first();
    }

    /**
     * Process a single PENDING outbox row: dispatch via WhatsAppGatewayService,
     * increment attempts, mark SENT on success or backoff / terminal FAILED at attempts >= 3.
     */
    public function processRow(string $outboxId): ?object
    {
        $row = DB::table('notifications_outbox')->where('id', $outboxId)->first();

        if ($row === null || $row->status !== 'PENDING') {
            return $row;
        }

        $maxAttempts = max(1, (int) config('tatap.whatsapp.max_attempts', 3));
        $payload = is_string($row->payload) ? (json_decode($row->payload, true) ?: []) : [];

        $message = is_string($payload['message'] ?? null)
            ? $payload['message']
            : "[TATAP] {$row->template}";

        $result = $this->gateway->send($row->recipient, $message, [
            'provider' => $row->provider,
            'image_url' => is_string($payload['image_url'] ?? null) ? $payload['image_url'] : null,
            'provider_template_id' => is_string($payload['provider_template_id'] ?? null) ? $payload['provider_template_id'] : null,
            'template_params' => is_array($payload['template_params'] ?? null) ? $payload['template_params'] : [],
            'language' => is_string($payload['language'] ?? null) ? $payload['language'] : 'id',
            'allow_fallback' => true,
        ]);

        $attempts = (int) $row->attempts + 1;
        $now = now();

        if ($result['ok']) {
            if ($result['fallback_used']) {
                $payload['fallback_used'] = true;
                $payload['fallback_provider'] = $result['provider'];
                $payload['fallback_reason'] = $result['fallback_reason'];
            }

            DB::table('notifications_outbox')
                ->where('id', $outboxId)
                ->update([
                    'status' => 'SENT',
                    'attempts' => $attempts,
                    'last_error' => null,
                    'provider_message_id' => $result['provider_message_id'],
                    'provider_status' => $result['fallback_used'] ? 'SENT_FALLBACK' : 'SENT',
                    'payload' => json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
                    'sent_at' => $now,
                ]);
        } else {
            $isTerminal = $attempts >= $maxAttempts;
            $backoffSeconds = match ($attempts) {
                1 => 30,
                2 => 120,
                default => 300,
            };

            if ($result['fallback_used']) {
                $payload['fallback_used'] = true;
                $payload['fallback_provider'] = $result['provider'];
                $payload['fallback_reason'] = $result['fallback_reason'];
            }

            DB::table('notifications_outbox')
                ->where('id', $outboxId)
                ->update([
                    'status' => $isTerminal ? 'FAILED' : 'PENDING',
                    'attempts' => $attempts,
                    'last_error' => mb_substr((string) ($result['error'] ?? 'Unknown gateway error'), 0, 1000),
                    'provider_status' => $isTerminal ? 'FAILED' : 'RETRYING',
                    'payload' => json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
                    'scheduled_at' => $isTerminal ? $row->scheduled_at : $now->copy()->addSeconds($backoffSeconds),
                ]);
        }

        return DB::table('notifications_outbox')->where('id', $outboxId)->first();
    }
}
