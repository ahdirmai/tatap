<?php

namespace App\Http\Controllers;

use App\Services\WhatsAppGatewayService;
use App\Support\ApiError;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Inbound WhatsApp webhook receiver for WAHA and Meta Cloud API (03 §4.1/§4.2, F-31).
 *
 * Verifies raw-body HMAC signature BEFORE JSON parsing or DB writes, deduplicates
 * idempotently via `webhook_events (provider, event_id)`, and updates matching
 * `notifications_outbox.provider_status` (`DELIVERED`, `READ`, `FAILED`).
 */
class WhatsAppWebhookController extends Controller
{
    public function handle(Request $request): JsonResponse
    {
        $rawBody = (string) $request->getContent();
        $provider = $this->detectProvider($request);

        if (! $this->verifySignature($request, $rawBody, $provider)) {
            return ApiError::response(
                'WEBHOOK_SIGNATURE_INVALID',
                'Tanda tangan webhook WhatsApp tidak valid.',
                401,
            );
        }

        $payload = json_decode($rawBody, true);
        if (! is_array($payload)) {
            return ApiError::response('INVALID_PAYLOAD', 'Payload JSON webhook tidak valid.', 400);
        }

        $eventId = $this->extractEventId($payload, $rawBody, $provider);
        $eventType = $this->extractEventType($payload, $provider);
        $now = now();

        $inserted = DB::selectOne(<<<'SQL'
            INSERT INTO webhook_events (id, provider, event_id, event_type, payload, status, received_at)
            VALUES (?, ?, ?, ?, ?::jsonb, 'RECEIVED', ?)
            ON CONFLICT (provider, event_id) DO NOTHING
            RETURNING id
        SQL, [
            (string) Str::uuid(),
            $provider,
            mb_substr($eventId, 0, 128),
            mb_substr($eventType, 0, 50),
            json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
            $now,
        ]);

        if ($inserted === null) {
            return response()->json([
                'data' => [
                    'status' => 'IGNORED',
                    'duplicate' => true,
                    'provider' => $provider,
                    'event_id' => $eventId,
                ],
            ])->header('Cache-Control', 'no-store');
        }

        $statusUpdates = $this->extractStatusUpdates($payload, $provider);
        $updatedOutboxIds = [];

        foreach ($statusUpdates as $update) {
            $matched = DB::table('notifications_outbox')
                ->where('provider_message_id', $update['provider_message_id'])
                ->select('id')
                ->get();

            if ($matched->isNotEmpty()) {
                DB::table('notifications_outbox')
                    ->where('provider_message_id', $update['provider_message_id'])
                    ->update(['provider_status' => $update['provider_status']]);

                foreach ($matched as $row) {
                    $updatedOutboxIds[] = $row->id;
                }
            }
        }

        DB::table('webhook_events')
            ->where('id', $inserted->id)
            ->update([
                'status' => 'PROCESSED',
                'processed_at' => now(),
            ]);

        return response()->json([
            'data' => [
                'status' => 'PROCESSED',
                'duplicate' => false,
                'provider' => $provider,
                'event_id' => $eventId,
                'updated_outbox_ids' => $updatedOutboxIds,
            ],
        ])->header('Cache-Control', 'no-store');
    }

    private function detectProvider(Request $request): string
    {
        $explicit = strtoupper((string) $request->query('provider', ''));
        if (in_array($explicit, [WhatsAppGatewayService::PROVIDER_WAHA, WhatsAppGatewayService::PROVIDER_CLOUD_API], true)) {
            return $explicit;
        }

        if ($request->headers->has('X-Hub-Signature-256') && ! $request->headers->has('X-Webhook-Hmac')) {
            return WhatsAppGatewayService::PROVIDER_CLOUD_API;
        }

        return WhatsAppGatewayService::PROVIDER_WAHA;
    }

    private function verifySignature(Request $request, string $rawBody, string $provider): bool
    {
        if ($provider === WhatsAppGatewayService::PROVIDER_CLOUD_API) {
            $secret = trim((string) config('tatap.whatsapp.cloud_api.app_secret', ''));
            if ($secret === '') {
                return true;
            }

            $header = $request->header('X-Hub-Signature-256');
            if (! is_string($header) || trim($header) === '') {
                return false;
            }

            $provided = strtolower(trim($header));
            if (str_starts_with($provided, 'sha256=')) {
                $provided = substr($provided, 7);
            }

            return hash_equals(hash_hmac('sha256', $rawBody, $secret), $provided);
        }

        $secret = trim((string) config('tatap.whatsapp.waha.webhook_secret', ''));
        if ($secret === '') {
            return true;
        }

        $header = $request->header('X-Webhook-Hmac')
            ?? $request->header('X-Webhook-HMAC')
            ?? $request->header('X-Hub-Signature-256');

        if (! is_string($header) || trim($header) === '') {
            return false;
        }

        $provided = strtolower(trim($header));
        $algoHeader = strtolower(trim((string) $request->header('X-Webhook-Hmac-Algorithm', '')));

        if (str_starts_with($provided, 'sha512=')) {
            $provided = substr($provided, 7);
            $algo = 'sha512';
        } elseif (str_starts_with($provided, 'sha256=')) {
            $provided = substr($provided, 7);
            $algo = 'sha256';
        } elseif ($algoHeader === 'sha512') {
            $algo = 'sha512';
        } else {
            $algo = 'sha256';
        }

        return hash_equals(hash_hmac($algo, $rawBody, $secret), $provided);
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    private function extractEventId(array $payload, string $rawBody, string $provider): string
    {
        if (isset($payload['event_id']) && is_string($payload['event_id']) && trim($payload['event_id']) !== '') {
            return trim($payload['event_id']);
        }

        if (isset($payload['id']) && (is_string($payload['id']) || is_int($payload['id'])) && (string) $payload['id'] !== '') {
            return (string) $payload['id'];
        }

        if ($provider === WhatsAppGatewayService::PROVIDER_CLOUD_API) {
            $status = $payload['entry'][0]['changes'][0]['value']['statuses'][0] ?? null;
            if (is_array($status) && ! empty($status['id'])) {
                $st = (string) ($status['status'] ?? 'update');
                $ts = (string) ($status['timestamp'] ?? '');

                return "{$status['id']}:{$st}:{$ts}";
            }
        }

        if (isset($payload['payload']['id']) && is_string($payload['payload']['id']) && $payload['payload']['id'] !== '') {
            $ack = (string) ($payload['payload']['ack'] ?? $payload['payload']['status'] ?? '');

            return $ack !== '' ? "{$payload['payload']['id']}:{$ack}" : $payload['payload']['id'];
        }

        return 'hash:'.hash('sha256', $rawBody);
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    private function extractEventType(array $payload, string $provider): string
    {
        if (isset($payload['event']) && is_string($payload['event']) && trim($payload['event']) !== '') {
            return trim($payload['event']);
        }

        if (isset($payload['event_type']) && is_string($payload['event_type']) && trim($payload['event_type']) !== '') {
            return trim($payload['event_type']);
        }

        return $provider === WhatsAppGatewayService::PROVIDER_CLOUD_API ? 'cloud_api.status' : 'message.ack';
    }

    /**
     * @param  array<string, mixed>  $payload
     * @return list<array{provider_message_id: string, provider_status: string}>
     */
    private function extractStatusUpdates(array $payload, string $provider): array
    {
        $updates = [];

        if ($provider === WhatsAppGatewayService::PROVIDER_CLOUD_API && isset($payload['entry']) && is_array($payload['entry'])) {
            foreach ($payload['entry'] as $entry) {
                foreach (($entry['changes'] ?? []) as $change) {
                    foreach (($change['value']['statuses'] ?? []) as $st) {
                        if (! is_array($st) || empty($st['id']) || ! is_string($st['id'])) {
                            continue;
                        }
                        $normalized = $this->normalizeStatus($st['status'] ?? null, null);
                        if ($normalized !== null) {
                            $updates[] = [
                                'provider_message_id' => $st['id'],
                                'provider_status' => $normalized,
                            ];
                        }
                    }
                }
            }

            if ($updates !== []) {
                return $updates;
            }
        }

        // WAHA message.ack or direct status payload
        $inner = is_array($payload['payload'] ?? null) ? $payload['payload'] : $payload;
        $msgId = $inner['provider_message_id']
            ?? $inner['message_id']
            ?? $inner['id']
            ?? $payload['provider_message_id']
            ?? $payload['message_id']
            ?? null;

        if (is_string($msgId) && trim($msgId) !== '') {
            $status = $this->normalizeStatus(
                $inner['status'] ?? $inner['ackName'] ?? $payload['status'] ?? null,
                isset($inner['ack']) && is_numeric($inner['ack']) ? (int) $inner['ack'] : null,
            );

            if ($status !== null) {
                $updates[] = [
                    'provider_message_id' => trim($msgId),
                    'provider_status' => $status,
                ];
            }
        }

        return $updates;
    }

    private function normalizeStatus(mixed $statusText, ?int $ackCode): ?string
    {
        if (is_string($statusText) && trim($statusText) !== '') {
            $upper = strtoupper(trim($statusText));

            return match ($upper) {
                'DELIVERED', 'DEVICE' => 'DELIVERED',
                'READ', 'PLAYED', 'SEEN' => 'READ',
                'FAILED', 'ERROR', 'UNDELIVERED' => 'FAILED',
                'SENT', 'SERVER' => 'SENT',
                default => null,
            };
        }

        if ($ackCode !== null) {
            return match ($ackCode) {
                1 => 'SENT',
                2 => 'DELIVERED',
                3, 4 => 'READ',
                -1 => 'FAILED',
                default => null,
            };
        }

        return null;
    }
}
