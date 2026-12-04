<?php

namespace App\Services;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Throwable;

/**
 * WhatsApp gateway dispatcher with WAHA as primary self-hosted engine
 * and optional explicit fallback to Meta WhatsApp Cloud API (03 §4.1, F-31).
 *
 * API keys and access tokens are never logged or returned in API payloads.
 */
class WhatsAppGatewayService
{
    public const PROVIDER_WAHA = 'WAHA';

    public const PROVIDER_CLOUD_API = 'CLOUD_API';

    /**
     * Normalize Indonesian / E.164 phone numbers to digits-only format (e.g., 628123456789).
     */
    public static function normalizePhone(string $phone): string
    {
        $digits = preg_replace('/\D+/', '', trim($phone)) ?? '';

        if (str_starts_with($digits, '0')) {
            $digits = '62'.substr($digits, 1);
        } elseif (str_starts_with($digits, '8')) {
            $digits = '62'.$digits;
        }

        return $digits;
    }

    /**
     * Dispatch a WhatsApp message via primary provider, falling back to Cloud API
     * when WAHA fails with a fallback-eligible outage error and Cloud API is configured.
     *
     * @param  array{
     *     provider?: string,
     *     image_url?: ?string,
     *     provider_template_id?: ?string,
     *     template_params?: list<string>,
     *     language?: string,
     *     allow_fallback?: bool
     * }  $options
     * @return array{
     *     ok: bool,
     *     provider: string,
     *     primary_provider: string,
     *     provider_message_id: ?string,
     *     fallback_used: bool,
     *     fallback_reason: ?string,
     *     error_code: ?string,
     *     error: ?string,
     *     http_status: ?int
     * }
     */
    public function send(string $recipient, string $message, array $options = []): array
    {
        $primary = strtoupper((string) ($options['provider'] ?? config('tatap.whatsapp.provider', self::PROVIDER_WAHA)));
        $allowFallback = (bool) ($options['allow_fallback'] ?? true);

        if ($primary === self::PROVIDER_CLOUD_API) {
            $result = $this->sendViaCloudApi(
                $recipient,
                $message,
                $options['provider_template_id'] ?? null,
                $options['template_params'] ?? [],
                $options['language'] ?? 'id',
            );

            return [
                'ok' => $result['ok'],
                'provider' => self::PROVIDER_CLOUD_API,
                'primary_provider' => self::PROVIDER_CLOUD_API,
                'provider_message_id' => $result['provider_message_id'],
                'fallback_used' => false,
                'fallback_reason' => null,
                'error_code' => $result['error_code'],
                'error' => $result['error'],
                'http_status' => $result['http_status'],
            ];
        }

        $wahaResult = $this->sendViaWaha($recipient, $message, $options['image_url'] ?? null);

        if ($wahaResult['ok']) {
            return [
                'ok' => true,
                'provider' => self::PROVIDER_WAHA,
                'primary_provider' => self::PROVIDER_WAHA,
                'provider_message_id' => $wahaResult['provider_message_id'],
                'fallback_used' => false,
                'fallback_reason' => null,
                'error_code' => null,
                'error' => null,
                'http_status' => $wahaResult['http_status'],
            ];
        }

        $fallbackProvider = strtoupper((string) config('tatap.whatsapp.fallback_provider', self::PROVIDER_CLOUD_API));

        if ($allowFallback
            && $wahaResult['fallback_eligible']
            && $fallbackProvider === self::PROVIDER_CLOUD_API
            && $this->isCloudApiConfigured()) {
            $fallbackReason = $wahaResult['error_code'].': '.($wahaResult['error'] ?? 'WAHA unavailable');

            $cloudResult = $this->sendViaCloudApi(
                $recipient,
                $message,
                $options['provider_template_id'] ?? null,
                $options['template_params'] ?? [],
                $options['language'] ?? 'id',
            );

            return [
                'ok' => $cloudResult['ok'],
                'provider' => self::PROVIDER_CLOUD_API,
                'primary_provider' => self::PROVIDER_WAHA,
                'provider_message_id' => $cloudResult['provider_message_id'],
                'fallback_used' => true,
                'fallback_reason' => $fallbackReason,
                'error_code' => $cloudResult['error_code'],
                'error' => $cloudResult['ok'] ? null : ($fallbackReason.' | Cloud API: '.$cloudResult['error']),
                'http_status' => $cloudResult['http_status'],
            ];
        }

        return [
            'ok' => false,
            'provider' => self::PROVIDER_WAHA,
            'primary_provider' => self::PROVIDER_WAHA,
            'provider_message_id' => null,
            'fallback_used' => false,
            'fallback_reason' => null,
            'error_code' => $wahaResult['error_code'],
            'error' => $wahaResult['error'],
            'http_status' => $wahaResult['http_status'],
        ];
    }

    public function plan(): string
    {
        return strtoupper((string) config('tatap.whatsapp.plan', 'FREE')) === 'PAID' ? 'PAID' : 'FREE';
    }

    public function weeklyLimit(): ?int
    {
        if ($this->plan() === 'PAID') {
            return null;
        }

        return max(1, (int) config('tatap.whatsapp.free_weekly_limit', 100));
    }

    public function weeklyUsage(): int
    {
        $timezone = (string) (DB::table('school_settings')->where('id', 1)->value('timezone') ?: 'Asia/Jakarta');
        $weekStart = now($timezone)->startOfWeek();

        return (int) DB::table('notifications_outbox')
            ->whereIn('status', ['PENDING', 'SENT'])
            ->where('created_at', '>=', $weekStart->copy()->utc())
            ->count();
    }

    /**
     * @return array{base_url: string, api_key: string, session: string}
     */
    public function connection(): array
    {
        if ($this->plan() === 'FREE') {
            return [
                'base_url' => rtrim((string) config('tatap.whatsapp.shared.base_url', 'http://waha:3000'), '/'),
                'api_key' => (string) config('tatap.whatsapp.shared.api_key', ''),
                'session' => (string) config('tatap.whatsapp.shared.session', 'default'),
            ];
        }

        return [
            'base_url' => rtrim((string) config('tatap.whatsapp.waha.base_url', 'http://waha:3000'), '/'),
            'api_key' => (string) config('tatap.whatsapp.waha.api_key', ''),
            'session' => (string) config('tatap.whatsapp.waha.session', 'default'),
        ];
    }

    /**
     * Send via WAHA (`POST /api/sendText` or `POST /api/sendImage`).
     *
     * @return array{
     *     ok: bool,
     *     provider_message_id: ?string,
     *     error_code: ?string,
     *     error: ?string,
     *     fallback_eligible: bool,
     *     http_status: ?int
     * }
     */
    public function sendViaWaha(string $recipient, string $message, ?string $imageUrl = null): array
    {
        ['base_url' => $baseUrl, 'api_key' => $apiKey, 'session' => $session] = $this->connection();
        $timeout = max(0.2, (float) config('tatap.whatsapp.waha.timeout', 5.0));

        $digits = self::normalizePhone($recipient);
        if ($digits === '') {
            return [
                'ok' => false,
                'provider_message_id' => null,
                'error_code' => 'INVALID_RECIPIENT',
                'error' => 'Nomor WhatsApp penerima tidak valid.',
                'fallback_eligible' => false,
                'http_status' => null,
            ];
        }

        $chatId = $digits.'@c.us';
        $endpoint = $imageUrl !== null && $imageUrl !== ''
            ? $baseUrl.'/api/sendImage'
            : $baseUrl.'/api/sendText';

        $body = $imageUrl !== null && $imageUrl !== ''
            ? [
                'session' => $session,
                'chatId' => $chatId,
                'file' => ['url' => $imageUrl],
                'caption' => $message,
            ]
            : [
                'session' => $session,
                'chatId' => $chatId,
                'text' => $message,
            ];

        try {
            $request = Http::connectTimeout($timeout)->timeout($timeout)->acceptJson();
            if ($apiKey !== '') {
                $request = $request->withHeaders(['X-Api-Key' => $apiKey]);
            }

            $response = $request->post($endpoint, $body);
        } catch (ConnectionException $e) {
            return [
                'ok' => false,
                'provider_message_id' => null,
                'error_code' => 'PROVIDER_UNAVAILABLE',
                'error' => 'WAHA tidak dapat dihubungi: '.$e->getMessage(),
                'fallback_eligible' => true,
                'http_status' => null,
            ];
        } catch (Throwable $e) {
            return [
                'ok' => false,
                'provider_message_id' => null,
                'error_code' => 'PROVIDER_UNAVAILABLE',
                'error' => 'Gagal mengirim ke WAHA: '.$e->getMessage(),
                'fallback_eligible' => true,
                'http_status' => null,
            ];
        }

        $status = $response->status();
        $json = $response->json();

        if ($response->successful()) {
            $msgId = is_array($json)
                ? ($json['id'] ?? $json['key']['id'] ?? $json['_data']['id']['_serialized'] ?? null)
                : null;

            return [
                'ok' => true,
                'provider_message_id' => is_string($msgId) ? mb_substr($msgId, 0, 128) : null,
                'error_code' => null,
                'error' => null,
                'fallback_eligible' => false,
                'http_status' => $status,
            ];
        }

        $errorText = is_array($json)
            ? (string) ($json['message'] ?? $json['error'] ?? ('HTTP '.$status))
            : ('HTTP '.$status);

        // 03 §4.1: fallback only for outage/session-down/401/5xx, never 400/404/422/429.
        $fallbackEligible = $status === 401 || $status >= 500;
        $errorCode = $status === 401
            ? 'WAHA_UNAUTHORIZED'
            : ($status >= 500 ? 'WAHA_SESSION_DOWN' : 'WAHA_REJECTED');

        return [
            'ok' => false,
            'provider_message_id' => null,
            'error_code' => $errorCode,
            'error' => $errorText,
            'fallback_eligible' => $fallbackEligible,
            'http_status' => $status,
        ];
    }

    /**
     * Send via Meta WhatsApp Cloud API (`POST /{phone_number_id}/messages`).
     *
     * @param  list<string>  $templateParams
     * @return array{
     *     ok: bool,
     *     provider_message_id: ?string,
     *     error_code: ?string,
     *     error: ?string,
     *     http_status: ?int
     * }
     */
    public function sendViaCloudApi(
        string $recipient,
        string $message,
        ?string $providerTemplateId = null,
        array $templateParams = [],
        string $language = 'id',
    ): array {
        $baseUrl = rtrim((string) config('tatap.whatsapp.cloud_api.base_url', 'https://graph.facebook.com/v21.0'), '/');
        $phoneNumberId = trim((string) config('tatap.whatsapp.cloud_api.phone_number_id', ''));
        $accessToken = trim((string) config('tatap.whatsapp.cloud_api.access_token', ''));
        $timeout = max(0.2, (float) config('tatap.whatsapp.cloud_api.timeout', 5.0));

        if ($phoneNumberId === '' || $accessToken === '') {
            return [
                'ok' => false,
                'provider_message_id' => null,
                'error_code' => 'CLOUD_API_NOT_CONFIGURED',
                'error' => 'Kredensial WhatsApp Cloud API belum dikonfigurasi.',
                'http_status' => null,
            ];
        }

        $digits = self::normalizePhone($recipient);
        if ($digits === '') {
            return [
                'ok' => false,
                'provider_message_id' => null,
                'error_code' => 'INVALID_RECIPIENT',
                'error' => 'Nomor WhatsApp penerima tidak valid.',
                'http_status' => null,
            ];
        }

        if ($providerTemplateId !== null && trim($providerTemplateId) !== '') {
            $body = [
                'messaging_product' => 'whatsapp',
                'to' => $digits,
                'type' => 'template',
                'template' => [
                    'name' => trim($providerTemplateId),
                    'language' => ['code' => $language ?: 'id'],
                    'components' => $templateParams !== [] ? [[
                        'type' => 'body',
                        'parameters' => array_map(
                            static fn (string $value): array => ['type' => 'text', 'text' => $value],
                            array_values($templateParams),
                        ),
                    ]] : [],
                ],
            ];
        } else {
            $body = [
                'messaging_product' => 'whatsapp',
                'to' => $digits,
                'type' => 'text',
                'text' => [
                    'preview_url' => false,
                    'body' => $message,
                ],
            ];
        }

        try {
            $response = Http::connectTimeout($timeout)
                ->timeout($timeout)
                ->acceptJson()
                ->withToken($accessToken)
                ->post("{$baseUrl}/{$phoneNumberId}/messages", $body);
        } catch (Throwable $e) {
            return [
                'ok' => false,
                'provider_message_id' => null,
                'error_code' => 'CLOUD_API_UNAVAILABLE',
                'error' => 'Cloud API tidak dapat dihubungi: '.$e->getMessage(),
                'http_status' => null,
            ];
        }

        $status = $response->status();
        $json = $response->json();

        if ($response->successful()) {
            $msgId = is_array($json) ? ($json['messages'][0]['id'] ?? null) : null;

            return [
                'ok' => true,
                'provider_message_id' => is_string($msgId) ? mb_substr($msgId, 0, 128) : null,
                'error_code' => null,
                'error' => null,
                'http_status' => $status,
            ];
        }

        $errorText = is_array($json)
            ? (string) ($json['error']['message'] ?? $json['message'] ?? ('HTTP '.$status))
            : ('HTTP '.$status);

        return [
            'ok' => false,
            'provider_message_id' => null,
            'error_code' => 'CLOUD_API_ERROR',
            'error' => $errorText,
            'http_status' => $status,
        ];
    }

    /**
     * Check live WAHA session state (`GET /api/sessions/{session}`) for health & QR pairing UI.
     *
     * @return array{
     *     reachable: bool,
     *     session: string,
     *     status: string,
     *     qr_required: bool,
     *     me: mixed,
     *     http_status: ?int
     * }
     */
    public function wahaSessionStatus(): array
    {
        ['base_url' => $baseUrl, 'api_key' => $apiKey, 'session' => $session] = $this->connection();
        $timeout = max(0.2, (float) config('tatap.whatsapp.waha.timeout', 5.0));

        try {
            $request = Http::connectTimeout($timeout)->timeout($timeout)->acceptJson();
            if ($apiKey !== '') {
                $request = $request->withHeaders(['X-Api-Key' => $apiKey]);
            }

            $response = $request->get("{$baseUrl}/api/sessions/{$session}");
        } catch (Throwable) {
            return [
                'reachable' => false,
                'session' => $session,
                'status' => 'UNREACHABLE',
                'qr_required' => false,
                'me' => null,
                'http_status' => null,
            ];
        }

        $json = $response->json();
        $sessionStatus = is_array($json) && isset($json['status']) && is_string($json['status'])
            ? strtoupper($json['status'])
            : ($response->successful() ? 'UNKNOWN' : 'ERROR');

        return [
            'reachable' => $response->successful(),
            'session' => $session,
            'status' => $sessionStatus,
            'qr_required' => in_array($sessionStatus, ['SCAN_QR_CODE', 'STARTING', 'STOPPED'], true),
            'me' => is_array($json) ? ($json['me'] ?? null) : null,
            'http_status' => $response->status(),
        ];
    }

    public function isCloudApiConfigured(): bool
    {
        return trim((string) config('tatap.whatsapp.cloud_api.phone_number_id', '')) !== ''
            && trim((string) config('tatap.whatsapp.cloud_api.access_token', '')) !== '';
    }
}
