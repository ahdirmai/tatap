<?php

namespace App\Http\Controllers;

use App\Jobs\SendOutboxNotificationJob;
use App\Services\AuditLogger;
use App\Services\NotificationOutboxService;
use App\Services\WhatsAppGatewayService;
use App\Support\ApiError;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;

/**
 * WhatsApp template registry, notification outbox monitoring/retry,
 * test message dispatch, and gateway health status (F-31, 03 §4.2).
 */
class NotificationController extends Controller
{
    public function __construct(
        private readonly NotificationOutboxService $outbox,
        private readonly WhatsAppGatewayService $gateway,
    ) {}

    public function indexTemplates(): JsonResponse
    {
        $rows = DB::table('wa_templates')
            ->orderBy('code')
            ->get()
            ->map(fn (object $row): array => $this->formatTemplate($row))
            ->all();

        return response()->json([
            'data' => $rows,
            'meta' => ['total' => count($rows)],
        ])->header('Cache-Control', 'no-store');
    }

    public function storeTemplate(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'code' => ['required', 'string', 'max:50', 'regex:/^[A-Za-z0-9_]+$/'],
            'name' => ['required', 'string', 'max:100'],
            'language' => ['sometimes', 'string', 'max:10'],
            'category' => ['sometimes', 'string', 'in:UTILITY,AUTHENTICATION'],
            'body' => ['required', 'string', 'max:4096'],
            'variables' => ['sometimes', 'array'],
            'variables.*' => ['string', 'max:50'],
            'provider_template_id' => ['sometimes', 'nullable', 'string', 'max:100'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $code = strtoupper(trim($validated['code']));
        if (DB::table('wa_templates')->where('code', $code)->exists()) {
            return ApiError::response('TEMPLATE_CODE_EXISTS', 'Kode template WhatsApp sudah terdaftar.', 422);
        }

        $id = (string) Str::uuid();
        $now = now();
        $variables = array_values($validated['variables'] ?? []);

        DB::table('wa_templates')->insert([
            'id' => $id,
            'code' => $code,
            'name' => trim($validated['name']),
            'language' => $validated['language'] ?? 'id',
            'category' => $validated['category'] ?? 'UTILITY',
            'body' => $validated['body'],
            'variables' => json_encode($variables, JSON_UNESCAPED_UNICODE),
            'provider_template_id' => $validated['provider_template_id'] ?? null,
            'is_active' => (bool) ($validated['is_active'] ?? true),
            'created_at' => $now,
        ]);

        $created = $this->formatTemplate(DB::table('wa_templates')->where('id', $id)->first());

        AuditLogger::record(
            actorId: $request->user()?->id,
            action: 'wa_template.created',
            entityType: 'wa_template',
            entityId: $id,
            before: null,
            after: $created,
            request: $request,
        );

        return response()->json(['data' => $created], 201)
            ->header('Cache-Control', 'no-store');
    }

    public function updateTemplate(Request $request, string $id): JsonResponse
    {
        if (! Str::isUuid($id)) {
            return ApiError::response('TEMPLATE_NOT_FOUND', 'Template WhatsApp tidak ditemukan.', 404);
        }

        $existing = DB::table('wa_templates')->where('id', $id)->first();
        if ($existing === null) {
            return ApiError::response('TEMPLATE_NOT_FOUND', 'Template WhatsApp tidak ditemukan.', 404);
        }

        $validated = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:100'],
            'language' => ['sometimes', 'required', 'string', 'max:10'],
            'category' => ['sometimes', 'required', 'string', 'in:UTILITY,AUTHENTICATION'],
            'body' => ['sometimes', 'required', 'string', 'max:4096'],
            'variables' => ['sometimes', 'array'],
            'variables.*' => ['string', 'max:50'],
            'provider_template_id' => ['sometimes', 'nullable', 'string', 'max:100'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $updates = [];
        foreach (['name', 'language', 'category', 'body', 'provider_template_id', 'is_active'] as $field) {
            if (array_key_exists($field, $validated)) {
                $updates[$field] = $validated[$field];
            }
        }
        if (array_key_exists('variables', $validated)) {
            $updates['variables'] = json_encode(array_values($validated['variables']), JSON_UNESCAPED_UNICODE);
        }

        if ($updates !== []) {
            DB::table('wa_templates')->where('id', $id)->update($updates);
        }

        $updated = $this->formatTemplate(DB::table('wa_templates')->where('id', $id)->first());

        AuditLogger::record(
            actorId: $request->user()?->id,
            action: 'wa_template.updated',
            entityType: 'wa_template',
            entityId: $id,
            before: $this->formatTemplate($existing),
            after: $updated,
            request: $request,
        );

        return response()->json(['data' => $updated])
            ->header('Cache-Control', 'no-store');
    }

    public function indexOutbox(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'status' => ['sometimes', 'nullable', 'string', 'in:PENDING,SENT,FAILED'],
            'template' => ['sometimes', 'nullable', 'string', 'max:50'],
            'page' => ['sometimes', 'integer', 'min:1'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
        ]);

        $query = DB::table('notifications_outbox');

        if (! empty($validated['status'])) {
            $query->where('status', $validated['status']);
        }
        if (! empty($validated['template'])) {
            $query->where('template', $validated['template']);
        }

        $page = (int) ($validated['page'] ?? 1);
        $perPage = (int) ($validated['per_page'] ?? 25);
        $total = (clone $query)->count();

        $rows = $query
            ->orderByDesc('created_at')
            ->offset(($page - 1) * $perPage)
            ->limit($perPage)
            ->get()
            ->map(fn (object $row): array => $this->formatOutbox($row))
            ->all();

        $stats = $this->outboxStats();

        return response()->json([
            'data' => $rows,
            'stats' => $stats,
            'meta' => [
                'page' => $page,
                'per_page' => $perPage,
                'total' => $total,
                'last_page' => max(1, (int) ceil($total / $perPage)),
                'stats' => $stats,
            ],
        ])->header('Cache-Control', 'no-store');
    }

    public function retryOutbox(Request $request, string $id): JsonResponse
    {
        if (! Str::isUuid($id)) {
            return ApiError::response('OUTBOX_NOT_FOUND', 'Entri outbox tidak ditemukan.', 404);
        }

        $row = DB::table('notifications_outbox')->where('id', $id)->first();
        if ($row === null) {
            return ApiError::response('OUTBOX_NOT_FOUND', 'Entri outbox tidak ditemukan.', 404);
        }

        if ($row->status !== 'FAILED') {
            return ApiError::response('OUTBOX_NOT_RETRYABLE', 'Hanya notifikasi berstatus FAILED yang dapat diulang.', 422);
        }

        DB::table('notifications_outbox')
            ->where('id', $id)
            ->update([
                'status' => 'PENDING',
                'attempts' => 0,
                'last_error' => null,
                'provider_status' => null,
                'scheduled_at' => now(),
            ]);

        AuditLogger::record(
            actorId: $request->user()?->id,
            action: 'outbox.retried',
            entityType: 'notifications_outbox',
            entityId: $id,
            before: ['status' => $row->status, 'attempts' => (int) $row->attempts],
            after: ['status' => 'PENDING', 'attempts' => 0],
            request: $request,
        );

        SendOutboxNotificationJob::dispatch($id);

        $updated = DB::table('notifications_outbox')->where('id', $id)->first();

        return response()->json(['data' => $this->formatOutbox($updated)])
            ->header('Cache-Control', 'no-store');
    }

    public function sendTest(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'recipient' => ['required_without:phone_wa', 'nullable', 'string', 'max:30'],
            'phone_wa' => ['required_without:recipient', 'nullable', 'string', 'max:30'],
            'message' => ['sometimes', 'nullable', 'string', 'max:1000'],
            'template' => ['sometimes', 'nullable', 'string', 'max:50'],
            'variables' => ['sometimes', 'array'],
        ]);

        $phone = (string) ($validated['recipient'] ?? $validated['phone_wa'] ?? '');
        $normalized = WhatsAppGatewayService::normalizePhone($phone);
        if (strlen($normalized) < 8 || strlen($normalized) > 16) {
            return ApiError::response('VALIDATION_ERROR', 'Nomor WhatsApp tujuan tidak valid.', 422);
        }

        $schoolName = (string) (DB::table('school_settings')->where('id', 1)->value('school_name') ?: 'TATAP');
        $templateCode = ! empty($validated['template']) ? strtoupper((string) $validated['template']) : 'TEST_MESSAGE';
        $message = ! empty($validated['message'])
            ? (string) $validated['message']
            : "[{$schoolName}] Pesan uji koneksi WhatsApp TATAP berhasil dikirim pada ".now()->toIso8601String();

        $outboxRow = $this->outbox->enqueue(
            recipient: $normalized,
            templateCode: $templateCode,
            variables: is_array($validated['variables'] ?? null) ? $validated['variables'] : [],
            dedupeKey: null,
            provider: null,
            customMessage: $templateCode === 'TEST_MESSAGE' ? $message : ($validated['message'] ?? null),
            dispatchJob: true,
        );

        if ($outboxRow->status === 'FAILED' && str_starts_with((string) $outboxRow->last_error, 'WEEKLY_LIMIT_REACHED')) {
            return ApiError::response(
                'WEEKLY_LIMIT_REACHED',
                'Kuota pesan WhatsApp paket FREE untuk minggu ini sudah habis. Upgrade ke PAID untuk memakai WhatsApp sekolah sendiri.',
                429,
            );
        }

        AuditLogger::record(
            actorId: $request->user()?->id,
            action: 'notification.test_sent',
            entityType: 'notifications_outbox',
            entityId: $outboxRow->id,
            before: null,
            after: [
                'recipient' => $outboxRow->recipient,
                'template' => $outboxRow->template,
                'status' => $outboxRow->status,
            ],
            request: $request,
        );

        return response()->json(['data' => $this->formatOutbox($outboxRow)], 201)
            ->header('Cache-Control', 'no-store');
    }

    public function platformStatus(Request $request): JsonResponse
    {
        if (! ($request->user()?->hasRole('super_admin') ?? false)) {
            return ApiError::response('FORBIDDEN', 'Hanya super admin yang dapat melihat koneksi WhatsApp TATAP.', 403);
        }

        return response()->json([
            'data' => $this->sharedGatewayStatus(),
        ])->header('Cache-Control', 'no-store');
    }

    public function platformQr(Request $request): JsonResponse
    {
        if (! ($request->user()?->hasRole('super_admin') ?? false)) {
            return ApiError::response('FORBIDDEN', 'Hanya super admin yang dapat memindai WhatsApp TATAP.', 403);
        }

        $baseUrl = rtrim((string) config('tatap.whatsapp.shared.base_url', 'http://waha:3000'), '/');
        $session = (string) config('tatap.whatsapp.shared.session', 'default');
        $apiKey = (string) config('tatap.whatsapp.shared.api_key', '');
        $timeout = max(0.2, (float) config('tatap.whatsapp.waha.timeout', 5.0));

        try {
            $request = Http::connectTimeout($timeout)->timeout($timeout)->acceptJson();
            if ($apiKey !== '') {
                $request = $request->withHeaders(['X-Api-Key' => $apiKey]);
            }
            $response = $request->get("{$baseUrl}/api/sessions/{$session}/qr");
        } catch (\Throwable) {
            return ApiError::response('WAHA_UNREACHABLE', 'Gateway WhatsApp TATAP tidak dapat dihubungi.', 503);
        }

        $payload = $response->json();
        if (! $response->successful() || ! is_array($payload)) {
            return ApiError::response('WAHA_QR_UNAVAILABLE', 'QR gateway TATAP belum tersedia.', 503);
        }

        return response()->json([
            'data' => [
                'session' => $session,
                'status' => isset($payload['status']) && is_string($payload['status']) ? $payload['status'] : null,
                'qr' => isset($payload['qr']) && is_string($payload['qr']) ? $payload['qr'] : null,
            ],
        ])->header('Cache-Control', 'no-store');
    }

    /**
     * @return array<string, mixed>
     */
    private function sharedGatewayStatus(): array
    {
        $baseUrl = rtrim((string) config('tatap.whatsapp.shared.base_url', 'http://waha:3000'), '/');
        $session = (string) config('tatap.whatsapp.shared.session', 'default');
        $apiKey = (string) config('tatap.whatsapp.shared.api_key', '');
        $timeout = max(0.2, (float) config('tatap.whatsapp.waha.timeout', 5.0));

        try {
            $request = Http::connectTimeout($timeout)->timeout($timeout)->acceptJson();
            if ($apiKey !== '') {
                $request = $request->withHeaders(['X-Api-Key' => $apiKey]);
            }
            $response = $request->get("{$baseUrl}/api/sessions/{$session}");
        } catch (\Throwable) {
            return ['reachable' => false, 'session' => $session, 'status' => 'UNREACHABLE', 'qr_required' => false, 'me' => null, 'plan' => $this->gateway->plan()];
        }

        $json = $response->json();
        $status = is_array($json) && isset($json['status']) && is_string($json['status'])
            ? strtoupper($json['status'])
            : ($response->successful() ? 'UNKNOWN' : 'ERROR');

        return [
            'reachable' => $response->successful(),
            'session' => $session,
            'status' => $status,
            'qr_required' => in_array($status, ['SCAN_QR_CODE', 'STARTING', 'STOPPED'], true),
            'me' => is_array($json) ? ($json['me'] ?? null) : null,
            'plan' => $this->gateway->plan(),
            'weekly_limit' => $this->gateway->weeklyLimit(),
        ];
    }

    public function qr(): JsonResponse
    {
        $baseUrl = rtrim((string) config('tatap.whatsapp.waha.base_url', 'http://waha:3000'), '/');
        $session = (string) config('tatap.whatsapp.waha.session', 'default');
        $apiKey = (string) config('tatap.whatsapp.waha.api_key', '');
        $timeout = max(0.2, (float) config('tatap.whatsapp.waha.timeout', 5.0));

        try {
            $request = Http::connectTimeout($timeout)->timeout($timeout)->acceptJson();
            if ($apiKey !== '') {
                $request = $request->withHeaders(['X-Api-Key' => $apiKey]);
            }

            $response = $request->get("{$baseUrl}/api/sessions/{$session}/qr");
        } catch (\Throwable) {
            return ApiError::response('WAHA_UNREACHABLE', 'Gateway WhatsApp tidak dapat dihubungi.', 503);
        }

        if (! $response->successful() || ! is_array($response->json())) {
            return ApiError::response('WAHA_QR_UNAVAILABLE', 'QR gateway belum tersedia.', 503);
        }

        $payload = $response->json();

        return response()->json([
            'data' => [
                'session' => $session,
                'status' => isset($payload['status']) && is_string($payload['status']) ? $payload['status'] : null,
                'qr' => isset($payload['qr']) && is_string($payload['qr']) ? $payload['qr'] : null,
            ],
        ])->header('Cache-Control', 'no-store');
    }

    public function status(): JsonResponse
    {
        $primary = strtoupper((string) config('tatap.whatsapp.provider', WhatsAppGatewayService::PROVIDER_WAHA));
        $fallback = strtoupper((string) config('tatap.whatsapp.fallback_provider', WhatsAppGatewayService::PROVIDER_CLOUD_API));
        $waha = $this->gateway->wahaSessionStatus();

        return response()->json([
            'data' => [
                'primary_provider' => $primary,
                'plan' => $this->gateway->plan(),
                'weekly_limit' => $this->gateway->weeklyLimit(),
                'weekly_usage' => $this->gateway->weeklyUsage(),
                'waha' => $waha,
                'cloud_api_fallback' => [
                    'enabled' => $fallback === WhatsAppGatewayService::PROVIDER_CLOUD_API,
                    'configured' => $this->gateway->isCloudApiConfigured(),
                    'phone_number_id_set' => trim((string) config('tatap.whatsapp.cloud_api.phone_number_id', '')) !== '',
                ],
                'outbox' => $this->outboxStats(),
            ],
        ])->header('Cache-Control', 'no-store');
    }

    /**
     * @return array{pending: int, sent: int, failed: int, total: int}
     */
    private function outboxStats(): array
    {
        $counts = DB::table('notifications_outbox')
            ->selectRaw('status, count(*)::int as cnt')
            ->groupBy('status')
            ->pluck('cnt', 'status');

        $pending = (int) ($counts['PENDING'] ?? 0);
        $sent = (int) ($counts['SENT'] ?? 0);
        $failed = (int) ($counts['FAILED'] ?? 0);

        return [
            'pending' => $pending,
            'sent' => $sent,
            'failed' => $failed,
            'total' => $pending + $sent + $failed,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function formatTemplate(object $row): array
    {
        return [
            'id' => $row->id,
            'code' => $row->code,
            'name' => $row->name,
            'language' => $row->language,
            'category' => $row->category,
            'body' => $row->body,
            'variables' => is_string($row->variables) ? (json_decode($row->variables, true) ?: []) : $row->variables,
            'provider_template_id' => $row->provider_template_id,
            'is_active' => (bool) $row->is_active,
            'created_at' => Carbon::parse($row->created_at)->toIso8601String(),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function formatOutbox(object $row): array
    {
        return [
            'id' => $row->id,
            'channel' => $row->channel,
            'provider' => $row->provider,
            'recipient' => $row->recipient,
            'template' => $row->template,
            'template_id' => $row->template_id,
            'payload' => is_string($row->payload) ? (json_decode($row->payload, true) ?: []) : $row->payload,
            'status' => $row->status,
            'attempts' => (int) $row->attempts,
            'last_error' => $row->last_error,
            'dedupe_key' => $row->dedupe_key,
            'provider_message_id' => $row->provider_message_id,
            'provider_status' => $row->provider_status,
            'scheduled_at' => Carbon::parse($row->scheduled_at)->toIso8601String(),
            'sent_at' => $row->sent_at !== null ? Carbon::parse($row->sent_at)->toIso8601String() : null,
            'created_at' => Carbon::parse($row->created_at)->toIso8601String(),
        ];
    }
}
