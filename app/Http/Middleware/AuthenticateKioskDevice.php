<?php

namespace App\Http\Middleware;

use App\Support\ApiError;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Response;
use Throwable;

/**
 * Kiosk device authentication middleware (03 §4.1, 02 ADR-007).
 *
 * Verifies Authorization Bearer device token, active status, X-Timestamp (±60s),
 * and constant-time X-Signature HMAC-SHA256(timestamp + "." + raw_body, secret)
 * BEFORE body parsing or biometric inference.
 */
class AuthenticateKioskDevice
{
    public const TOKEN_PREFIX = 'tk1';

    public const REQUEST_ATTR_DEVICE = 'kiosk_device';

    public function handle(Request $request, Closure $next): Response
    {
        $bearer = $this->extractBearerToken($request);
        if ($bearer === null) {
            return ApiError::response('DEVICE_UNAUTHORIZED', 'Token perangkat kiosk diperlukan.', 401);
        }

        $parsedToken = $this->parseToken($bearer);
        if ($parsedToken === null) {
            return ApiError::response('DEVICE_UNAUTHORIZED', 'Format token perangkat tidak valid.', 401);
        }

        ['device_id' => $deviceId, 'nonce' => $nonce, 'mac' => $tokenMac] = $parsedToken;

        $headerDeviceId = $request->header('X-Device-Id');
        if (is_string($headerDeviceId) && trim($headerDeviceId) !== '' && ! hash_equals($deviceId, trim($headerDeviceId))) {
            return ApiError::response('DEVICE_UNAUTHORIZED', 'Identitas perangkat tidak cocok.', 401);
        }

        $timestampRaw = $request->header('X-Timestamp');
        if (! is_string($timestampRaw) || ! preg_match('/^\d{9,12}$/', trim($timestampRaw))) {
            return ApiError::response('DEVICE_TIMESTAMP_INVALID', 'Header X-Timestamp tidak valid.', 401);
        }
        $timestampRaw = trim($timestampRaw);
        $timestamp = (int) $timestampRaw;

        $window = max(1, (int) config('tatap.kiosk.hmac_window_seconds', 60));
        if (abs(now()->getTimestamp() - $timestamp) > $window) {
            return ApiError::response('DEVICE_TIMESTAMP_STALE', 'Waktu permintaan kiosk melewati toleransi.', 401);
        }

        $signatureRaw = $request->header('X-Signature');
        if (! is_string($signatureRaw) || trim($signatureRaw) === '') {
            return ApiError::response('DEVICE_SIGNATURE_INVALID', 'Header X-Signature diperlukan.', 401);
        }
        $signature = strtolower(trim($signatureRaw));
        if (str_starts_with($signature, 'sha256=')) {
            $signature = substr($signature, 7);
        }
        if (! preg_match('/^[0-9a-f]{64}$/', $signature)) {
            return ApiError::response('DEVICE_SIGNATURE_INVALID', 'Format tanda tangan HMAC tidak valid.', 401);
        }

        $device = DB::table('devices')
            ->where('id', $deviceId)
            ->first();

        if ($device === null || ! $device->is_active) {
            return ApiError::response('DEVICE_REVOKED', 'Perangkat kiosk tidak aktif atau telah dicabut.', 401);
        }

        try {
            $secret = Crypt::decryptString((string) $device->secret_encrypted);
        } catch (Throwable) {
            return ApiError::response('DEVICE_UNAUTHORIZED', 'Kredensial perangkat tidak valid.', 401);
        }

        if ($secret === '' || str_starts_with($secret, 'UNPAIRED:') || str_starts_with($secret, 'REVOKED:')) {
            return ApiError::response('DEVICE_UNAUTHORIZED', 'Perangkat belum dipasangkan atau telah dicabut.', 401);
        }

        $expectedTokenMac = self::computeTokenMac($deviceId, $nonce, $secret);
        if (! hash_equals($expectedTokenMac, $tokenMac)) {
            return ApiError::response('DEVICE_UNAUTHORIZED', 'Token perangkat sudah kedaluwarsa atau dirotasi.', 401);
        }

        $cachedTokenHash = Cache::get(self::tokenCacheKey($deviceId));
        if (is_string($cachedTokenHash) && $cachedTokenHash !== '' && ! hash_equals($cachedTokenHash, hash('sha256', $bearer))) {
            return ApiError::response('DEVICE_UNAUTHORIZED', 'Token perangkat telah dirotasi.', 401);
        }

        $rawBody = in_array($request->getMethod(), ['GET', 'HEAD'], true)
            ? ''
            : (string) $request->getContent();

        $expectedSignature = hash_hmac('sha256', $timestampRaw.'.'.$rawBody, $secret);
        if (! hash_equals($expectedSignature, $signature)) {
            return ApiError::response('DEVICE_SIGNATURE_INVALID', 'Verifikasi HMAC perangkat gagal.', 401);
        }

        $now = now();
        DB::table('devices')
            ->where('id', $deviceId)
            ->update(['last_seen_at' => $now]);

        // Attach safe device metadata (never secret_encrypted).
        $request->attributes->set(self::REQUEST_ATTR_DEVICE, (object) [
            'id' => $device->id,
            'code' => $device->code,
            'name' => $device->name,
            'location' => $device->location,
            'is_active' => (bool) $device->is_active,
            'last_seen_at' => $now->toIso8601String(),
        ]);

        return $next($request);
    }

    /**
     * Issue a signed bearer token bound cryptographically to device_id + current HMAC secret.
     * Rotating `devices.secret_encrypted` immediately invalidates every prior token.
     */
    public static function issueToken(string $deviceId, string $hmacSecret): string
    {
        $nonce = bin2hex(random_bytes(16));
        $mac = self::computeTokenMac($deviceId, $nonce, $hmacSecret);

        return self::TOKEN_PREFIX.".{$deviceId}.{$nonce}.{$mac}";
    }

    public static function tokenCacheKey(string $deviceId): string
    {
        return "tatap:device:token_hash:{$deviceId}";
    }

    public static function pairingCacheKey(string $pairingCode): string
    {
        return 'tatap:kiosk:pair:'.hash('sha256', strtoupper(trim($pairingCode)));
    }

    private static function computeTokenMac(string $deviceId, string $nonce, string $hmacSecret): string
    {
        return hash_hmac('sha256', "device-token:v1:{$deviceId}:{$nonce}", $hmacSecret);
    }

    private function extractBearerToken(Request $request): ?string
    {
        $header = $request->header('Authorization');
        if (! is_string($header) || ! str_starts_with($header, 'Bearer ')) {
            return null;
        }

        $token = trim(substr($header, 7));

        return $token !== '' ? $token : null;
    }

    /**
     * @return array{device_id: string, nonce: string, mac: string}|null
     */
    private function parseToken(string $token): ?array
    {
        $parts = explode('.', $token);
        if (count($parts) !== 4) {
            return null;
        }

        [$prefix, $deviceId, $nonce, $mac] = $parts;

        if ($prefix !== self::TOKEN_PREFIX
            || ! Str::isUuid($deviceId)
            || ! preg_match('/^[0-9a-f]{32}$/', $nonce)
            || ! preg_match('/^[0-9a-f]{64}$/', $mac)) {
            return null;
        }

        return [
            'device_id' => $deviceId,
            'nonce' => $nonce,
            'mac' => $mac,
        ];
    }
}
