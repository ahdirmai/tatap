<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use RuntimeException;
use Throwable;

/**
 * Server-side RFC 6238 HMAC-SHA1 TOTP for dynamic student QR cards (03 §4.4, §4.5a).
 *
 * Step = 10s, 6 digits, tolerance = 0, max payload age = 12s, replay TTL = 20s.
 * The TOTP secret stays encrypted at rest and is never sent to any client.
 */
class TotpService
{
    private const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

    private const DEFAULT_DIGITS = 6;

    /**
     * Provision an encrypted TOTP secret for the user if not already set,
     * then issue a short-lived signed QR payload without exposing the secret.
     *
     * @return array{
     *     qr_payload: string,
     *     step: int,
     *     step_seconds: int,
     *     expires_in: int,
     *     ttl_seconds: int,
     *     expires_at: string
     * }
     */
    public function issuePayload(User $user): array
    {
        $secret = $this->ensureUserSecret($user);

        $stepSeconds = max(1, (int) config('tatap.kiosk.totp_step_seconds', 10));
        $nowTs = now()->getTimestamp();
        $step = intdiv($nowTs, $stepSeconds);
        $code = $this->generateCode($secret, $step, self::DEFAULT_DIGITS);

        $unsigned = "tatap:qr:v1:{$user->id}:{$nowTs}:{$code}";
        $signature = $this->signPayload($unsigned);
        $qrPayload = "{$unsigned}:{$signature}";

        $nextStepTs = ($step + 1) * $stepSeconds;
        $expiresIn = max(1, $nextStepTs - $nowTs);

        return [
            'qr_payload' => $qrPayload,
            'step' => $step,
            'step_seconds' => $stepSeconds,
            'expires_in' => $expiresIn,
            'ttl_seconds' => $stepSeconds,
            'expires_at' => Carbon::createFromTimestamp($nextStepTs)->toIso8601String(),
        ];
    }

    /**
     * Verify a dynamic QR payload with tolerance = 0, max age 12s, and single-use 20s replay protection.
     *
     * @return array{
     *     ok: bool,
     *     reason?: 'QR_EXPIRED'|'QR_REPLAY'|'INVALID_PAYLOAD'|'ACCOUNT_INACTIVE'|'CACHE_UNAVAILABLE',
     *     user_id?: string,
     *     step?: int
     * }
     */
    public function verifyPayload(string $payload, ?int $nowTimestamp = null): array
    {
        $parsed = $this->parsePayload(trim($payload));

        if ($parsed === null) {
            return ['ok' => false, 'reason' => 'INVALID_PAYLOAD'];
        }

        $stepSeconds = max(1, (int) config('tatap.kiosk.totp_step_seconds', 10));
        $maxAge = max(1, (int) config('tatap.kiosk.totp_max_age_seconds', 12));
        $replayTtl = max(1, (int) config('tatap.kiosk.totp_replay_ttl_seconds', 20));
        $nowTs = $nowTimestamp ?? now()->getTimestamp();
        $currentStep = intdiv($nowTs, $stepSeconds);

        $userId = $parsed['user_id'];
        $code = $parsed['code'];

        if ($parsed['format'] === 'signed') {
            $issuedTs = $parsed['issued_ts'];
            $age = $nowTs - $issuedTs;

            if ($age > $maxAge || $age < -5) {
                return ['ok' => false, 'reason' => 'QR_EXPIRED'];
            }

            $issuedStep = intdiv($issuedTs, $stepSeconds);
        } else {
            $issuedStep = $parsed['step'];
            $stepAgeSeconds = ($currentStep - $issuedStep) * $stepSeconds;
            if ($stepAgeSeconds > $maxAge || $issuedStep > $currentStep) {
                return ['ok' => false, 'reason' => 'QR_EXPIRED'];
            }
        }

        $userRow = DB::table('users')
            ->where('id', $userId)
            ->select('id', 'is_active', 'deleted_at', 'totp_secret_encrypted')
            ->first();

        if ($userRow === null) {
            return ['ok' => false, 'reason' => 'INVALID_PAYLOAD'];
        }

        if (! $userRow->is_active || $userRow->deleted_at !== null) {
            return ['ok' => false, 'reason' => 'ACCOUNT_INACTIVE'];
        }

        if (! is_string($userRow->totp_secret_encrypted) || $userRow->totp_secret_encrypted === '') {
            return ['ok' => false, 'reason' => 'INVALID_PAYLOAD'];
        }

        try {
            $secret = Crypt::decryptString($userRow->totp_secret_encrypted);
        } catch (Throwable) {
            return ['ok' => false, 'reason' => 'INVALID_PAYLOAD'];
        }

        $digits = strlen($code);

        // First verify the OTP matches the step it claims to be issued for.
        $expectedIssuedCode = $this->generateCode($secret, $issuedStep, $digits);
        if (! hash_equals($expectedIssuedCode, $code)) {
            return ['ok' => false, 'reason' => 'INVALID_PAYLOAD'];
        }

        // Strict tolerance = 0: must match the current 10-second TOTP step.
        if ($issuedStep !== $currentStep) {
            return ['ok' => false, 'reason' => 'QR_EXPIRED'];
        }

        // Single-use replay check (fail closed if cache/Valkey is unavailable).
        $replayKey = "tatap:qr:replay:{$userId}:{$currentStep}";

        try {
            $acquired = Cache::add($replayKey, 1, $replayTtl);
        } catch (Throwable) {
            return ['ok' => false, 'reason' => 'CACHE_UNAVAILABLE'];
        }

        if (! $acquired) {
            return ['ok' => false, 'reason' => 'QR_REPLAY'];
        }

        return [
            'ok' => true,
            'user_id' => $userId,
            'step' => $currentStep,
        ];
    }

    /**
     * Compute RFC 6238 HMAC-SHA1 TOTP code for a Base32 secret and time-step counter.
     */
    public function generateCode(string $base32Secret, int $step, int $digits = self::DEFAULT_DIGITS): string
    {
        if ($digits < 6 || $digits > 8) {
            throw new RuntimeException('TOTP digits must be between 6 and 8.');
        }

        $key = $this->base32Decode($base32Secret);
        $counter = pack('N2', ($step >> 32) & 0xFFFFFFFF, $step & 0xFFFFFFFF);
        $hash = hash_hmac('sha1', $counter, $key, true);

        $offset = ord($hash[19]) & 0x0F;
        $binary = ((ord($hash[$offset]) & 0x7F) << 24)
            | ((ord($hash[$offset + 1]) & 0xFF) << 16)
            | ((ord($hash[$offset + 2]) & 0xFF) << 8)
            | (ord($hash[$offset + 3]) & 0xFF);

        $modulo = 10 ** $digits;

        return str_pad((string) ($binary % $modulo), $digits, '0', STR_PAD_LEFT);
    }

    public function generateSecret(): string
    {
        return $this->base32Encode(random_bytes(20));
    }

    public function ensureUserSecret(User $user): string
    {
        $encrypted = DB::table('users')
            ->where('id', $user->id)
            ->value('totp_secret_encrypted');

        if (is_string($encrypted) && $encrypted !== '') {
            try {
                $existing = Crypt::decryptString($encrypted);
            } catch (Throwable) {
                $existing = '';
            }

            // Self-heal secrets imported from legacy/seed data that are not RFC 4648 base32.
            if ($existing !== '' && preg_match('/^[A-Z2-7]+$/', strtoupper($existing)) === 1) {
                return $existing;
            }
        }

        $secret = $this->generateSecret();
        $ciphertext = Crypt::encryptString($secret);

        DB::table('users')
            ->where('id', $user->id)
            ->when(
                $encrypted !== null,
                fn ($query) => $query->where('totp_secret_encrypted', $encrypted),
                fn ($query) => $query->whereNull('totp_secret_encrypted'),
            )
            ->update([
                'totp_secret_encrypted' => $ciphertext,
                'updated_at' => now(),
            ]);

        $persisted = DB::table('users')
            ->where('id', $user->id)
            ->value('totp_secret_encrypted');

        return Crypt::decryptString((string) $persisted);
    }

    /**
     * @return array{format: 'signed', user_id: string, issued_ts: int, code: string}|array{format: 'legacy', user_id: string, code: string, step: int}|null
     */
    private function parsePayload(string $payload): ?array
    {
        if ($payload === '' || strlen($payload) > 512) {
            return null;
        }

        // Primary format: tatap:qr:v1:<user_id>:<issued_ts>:<totp_code>:<sig>
        if (str_starts_with($payload, 'tatap:qr:v1:')) {
            $parts = explode(':', $payload);
            if (count($parts) !== 7) {
                return null;
            }

            [, , , $userId, $issuedTsRaw, $code, $sig] = $parts;

            if (! Str::isUuid($userId)
                || ! preg_match('/^\d{9,12}$/', $issuedTsRaw)
                || ! preg_match('/^\d{6,8}$/', $code)
                || ! preg_match('/^[0-9a-f]{16}$/', $sig)) {
                return null;
            }

            $unsigned = "tatap:qr:v1:{$userId}:{$issuedTsRaw}:{$code}";
            if (! hash_equals($this->signPayload($unsigned), $sig)) {
                return null;
            }

            return [
                'format' => 'signed',
                'user_id' => $userId,
                'issued_ts' => (int) $issuedTsRaw,
                'code' => $code,
            ];
        }

        // Doc §4.4 format: v1:<user_id>:<totp_code>:<step>
        if (str_starts_with($payload, 'v1:')) {
            $parts = explode(':', $payload);
            if (count($parts) !== 4) {
                return null;
            }

            [, $userId, $code, $stepRaw] = $parts;

            if (! Str::isUuid($userId)
                || ! preg_match('/^\d{6,8}$/', $code)
                || ! preg_match('/^\d{6,12}$/', $stepRaw)) {
                return null;
            }

            return [
                'format' => 'legacy',
                'user_id' => $userId,
                'code' => $code,
                'step' => (int) $stepRaw,
            ];
        }

        return null;
    }

    private function signPayload(string $unsigned): string
    {
        $key = (string) config('app.key', 'tatap-fallback-key');

        return substr(hash_hmac('sha256', $unsigned, $key), 0, 16);
    }

    private function base32Encode(string $binary): string
    {
        $bits = '';
        $length = strlen($binary);
        for ($i = 0; $i < $length; $i++) {
            $bits .= str_pad(decbin(ord($binary[$i])), 8, '0', STR_PAD_LEFT);
        }

        $encoded = '';
        foreach (str_split($bits, 5) as $chunk) {
            if (strlen($chunk) < 5) {
                $chunk = str_pad($chunk, 5, '0', STR_PAD_RIGHT);
            }
            $encoded .= self::BASE32_ALPHABET[bindec($chunk)];
        }

        return $encoded;
    }

    private function base32Decode(string $base32): string
    {
        $clean = strtoupper(rtrim(preg_replace('/\s+/', '', $base32) ?? '', '='));
        $bits = '';
        $length = strlen($clean);

        for ($i = 0; $i < $length; $i++) {
            $pos = strpos(self::BASE32_ALPHABET, $clean[$i]);
            if ($pos === false) {
                throw new RuntimeException('Invalid Base32 character in TOTP secret.');
            }
            $bits .= str_pad(decbin($pos), 5, '0', STR_PAD_LEFT);
        }

        $binary = '';
        foreach (str_split($bits, 8) as $byte) {
            if (strlen($byte) === 8) {
                $binary .= chr(bindec($byte));
            }
        }

        return $binary;
    }
}
