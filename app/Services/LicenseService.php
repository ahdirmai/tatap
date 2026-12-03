<?php

namespace App\Services;

use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;
use Throwable;

/**
 * Offline Ed25519 license verification, 2-of-3 hardware fingerprinting,
 * monotonic anti-rollback clock check, and derived grace/read-only state (03 §2.2, F-07).
 */
class LicenseService
{
    public const STATE_ACTIVE = 'ACTIVE';

    public const STATE_GRACE = 'GRACE';

    public const STATE_READ_ONLY = 'READ_ONLY';

    public const STATE_UNLICENSED = 'UNLICENSED';

    private const CLOCK_ROLLBACK_TOLERANCE_HOURS = 24;

    /**
     * Compute the 3 hardware fingerprint components (machine_id, hostname, disk_cpu).
     *
     * @return array{machine_id: string, hostname: string, disk_cpu: string}
     */
    public function hardwareComponents(): array
    {
        $machineIdRaw = $this->readMachineId();
        $hostnameRaw = gethostname() ?: php_uname('n');
        $diskCpuRaw = $this->readDiskCpuIdentity();

        return [
            'machine_id' => substr(hash('sha256', 'mid:'.$machineIdRaw), 0, 16),
            'hostname' => substr(hash('sha256', 'host:'.$hostnameRaw), 0, 16),
            'disk_cpu' => substr(hash('sha256', 'hw:'.$diskCpuRaw), 0, 16),
        ];
    }

    /**
     * Canonical 3-component hardware fingerprint string (`v1:<c1>:<c2>:<c3>`).
     */
    public function hardwareFingerprint(): string
    {
        $c = $this->hardwareComponents();

        return sprintf('v1:%s:%s:%s', $c['machine_id'], $c['hostname'], $c['disk_cpu']);
    }

    /**
     * Match a licensed fingerprint against the current host using the 2-of-3 rule.
     */
    public function matchesFingerprint(?string $licensedFingerprint): bool
    {
        if ($licensedFingerprint === null || trim($licensedFingerprint) === '') {
            return false;
        }

        $licensedFingerprint = trim($licensedFingerprint);
        $current = $this->hardwareFingerprint();

        if (hash_equals($current, $licensedFingerprint)) {
            return true;
        }

        if (str_starts_with($licensedFingerprint, 'v1:')) {
            $licensedParts = explode(':', $licensedFingerprint);
            $currentParts = explode(':', $current);

            if (count($licensedParts) === 4 && count($currentParts) === 4) {
                $matches = 0;
                for ($i = 1; $i <= 3; $i++) {
                    if (hash_equals($currentParts[$i], $licensedParts[$i])) {
                        $matches++;
                    }
                }

                return $matches >= 2;
            }
        }

        return false;
    }

    /**
     * Create a signed Ed25519 license JSON string (for tooling and verification tests).
     *
     * @param  array<string, mixed>  $payload
     */
    public static function signPayload(array $payload, string $secretKey): string
    {
        $secretBytes = self::decodeKey($secretKey, SODIUM_CRYPTO_SIGN_SECRETKEYBYTES);
        $canonicalPayload = self::canonicalJson($payload);
        $signature = sodium_crypto_sign_detached($canonicalPayload, $secretBytes);

        return (string) json_encode([
            'payload' => $payload,
            'signature' => base64_encode($signature),
        ], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    }

    /**
     * Parse and cryptographically verify an offline license document.
     *
     * Supports JSON envelope `{ "payload": {...}|"...", "signature": "..." }`
     * and compact `<base64url_payload>.<base64url_signature>` format.
     *
     * @return array{
     *     payload: array<string, mixed>,
     *     signature_verified: bool,
     *     raw: string
     * }
     *
     * @throws InvalidArgumentException
     */
    public function parseAndVerify(string $rawLicense): array
    {
        $trimmed = trim($rawLicense);
        if ($trimmed === '') {
            throw new InvalidArgumentException('Isi lisensi kosong.');
        }

        $publicKeyConfig = trim((string) config('tatap.license.public_key', ''));
        $payloadArray = null;
        $signedMessage = null;
        $signatureRaw = null;

        if (str_starts_with($trimmed, '{')) {
            $decoded = json_decode($trimmed, true);
            if (! is_array($decoded)) {
                throw new InvalidArgumentException('Format JSON lisensi tidak valid.');
            }

            if (array_key_exists('payload', $decoded)) {
                $signatureRaw = isset($decoded['signature']) && is_string($decoded['signature'])
                    ? trim($decoded['signature'])
                    : null;

                if (is_string($decoded['payload'])) {
                    $signedMessage = $decoded['payload'];
                    $inner = json_decode($decoded['payload'], true);
                    if (! is_array($inner)) {
                        $b64 = base64_decode($decoded['payload'], true);
                        $inner = $b64 !== false ? json_decode($b64, true) : null;
                    }
                    if (! is_array($inner)) {
                        throw new InvalidArgumentException('Payload lisensi tidak valid.');
                    }
                    $payloadArray = $inner;
                } elseif (is_array($decoded['payload'])) {
                    $payloadArray = $decoded['payload'];
                    $signedMessage = self::canonicalJson($payloadArray);
                } else {
                    throw new InvalidArgumentException('Payload lisensi tidak valid.');
                }
            } else {
                // Unsigned dev payload (only allowed when no public key is configured).
                $payloadArray = $decoded;
                $signedMessage = self::canonicalJson($payloadArray);
            }
        } elseif (substr_count($trimmed, '.') === 1) {
            [$payloadPart, $sigPart] = explode('.', $trimmed, 2);
            $decodedPayload = self::base64UrlDecode($payloadPart);
            $inner = $decodedPayload !== false ? json_decode($decodedPayload, true) : null;
            if (! is_array($inner)) {
                throw new InvalidArgumentException('Token lisensi tidak valid.');
            }
            $payloadArray = $inner;
            $signedMessage = $decodedPayload;
            $signatureRaw = $sigPart;
        } else {
            throw new InvalidArgumentException('Format lisensi tidak dikenali.');
        }

        if (empty($payloadArray['expires_at']) || ! is_string($payloadArray['expires_at'])) {
            throw new InvalidArgumentException('Lisensi wajib mencantumkan tanggal kedaluwarsa (expires_at).');
        }

        try {
            Carbon::parse($payloadArray['expires_at']);
        } catch (Throwable) {
            throw new InvalidArgumentException('Format expires_at pada lisensi tidak valid.');
        }

        $signatureVerified = false;

        if ($publicKeyConfig !== '') {
            if ($signatureRaw === null || $signatureRaw === '' || $signedMessage === null) {
                throw new InvalidArgumentException('Tanda tangan Ed25519 lisensi wajib ada.');
            }

            $publicKeyBytes = self::decodeKey($publicKeyConfig, SODIUM_CRYPTO_SIGN_PUBLICKEYBYTES);
            $signatureBytes = self::decodeSignature($signatureRaw);

            if ($signatureBytes === null) {
                throw new InvalidArgumentException('Format tanda tangan Ed25519 tidak valid.');
            }

            if (! sodium_crypto_sign_verify_detached($signatureBytes, $signedMessage, $publicKeyBytes)) {
                throw new InvalidArgumentException('Verifikasi tanda tangan Ed25519 lisensi gagal.');
            }

            $signatureVerified = true;
        }

        return [
            'payload' => $payloadArray,
            'signature_verified' => $signatureVerified,
            'raw' => $trimmed,
        ];
    }

    /**
     * Evaluate current derived license state and update monotonic license_last_seen_at / grace start.
     *
     * @return array{
     *     status: 'ACTIVE'|'GRACE'|'READ_ONLY'|'UNLICENSED',
     *     state: 'ACTIVE'|'GRACE'|'READ_ONLY'|'UNLICENSED',
     *     school_name: ?string,
     *     npsn: ?string,
     *     expires_at: ?string,
     *     grace_days: int,
     *     grace_started_at: ?string,
     *     grace_days_remaining: ?int,
     *     last_seen_at: ?string,
     *     clock_rollback_detected: bool,
     *     fingerprint_matched: bool,
     *     signature_verified: bool,
     *     hardware_fingerprint: string,
     *     licensed_fingerprint: ?string,
     *     max_students: int
     * }
     */
    public function status(bool $persistState = true): array
    {
        $settings = DB::table('school_settings')->where('id', 1)->first();
        $hardwareFp = $this->hardwareFingerprint();
        $defaultGraceDays = (int) config('tatap.license.grace_days', 14);

        $rawLicense = $settings?->license_key;
        if ((! is_string($rawLicense) || trim($rawLicense) === '') && $this->hasReadableLicenseFile()) {
            $rawLicense = (string) @file_get_contents((string) config('tatap.license.path'));
        }

        if (! is_string($rawLicense) || trim($rawLicense) === '') {
            return [
                'status' => self::STATE_UNLICENSED,
                'state' => self::STATE_UNLICENSED,
                'school_name' => $settings?->school_name,
                'npsn' => $settings?->npsn,
                'expires_at' => null,
                'grace_days' => (int) ($settings?->license_grace_days ?? $defaultGraceDays),
                'grace_started_at' => null,
                'grace_days_remaining' => null,
                'last_seen_at' => $settings?->license_last_seen_at ? Carbon::parse($settings->license_last_seen_at)->toIso8601String() : null,
                'clock_rollback_detected' => false,
                'fingerprint_matched' => false,
                'signature_verified' => false,
                'hardware_fingerprint' => $hardwareFp,
                'licensed_fingerprint' => $settings?->license_fingerprint,
                'max_students' => (int) ($settings?->max_students ?? 1000),
            ];
        }

        $now = now();
        $lastSeen = $settings?->license_last_seen_at ? Carbon::parse($settings->license_last_seen_at) : null;
        $clockRollback = false;

        if ($lastSeen !== null && $now->lt($lastSeen->copy()->subHours(self::CLOCK_ROLLBACK_TOLERANCE_HOURS))) {
            $clockRollback = true;
        } elseif ($persistState && $settings !== null && ($lastSeen === null || $now->gt($lastSeen))) {
            DB::table('school_settings')
                ->where('id', 1)
                ->update([
                    'license_last_seen_at' => $now,
                    'updated_at' => $now,
                ]);
            $lastSeen = $now;
        }

        $effectiveNow = ($lastSeen !== null && $lastSeen->gt($now)) ? $lastSeen : $now;

        $signatureVerified = false;
        $parseOk = false;
        $payload = [];

        try {
            $parsed = $this->parseAndVerify($rawLicense);
            $payload = $parsed['payload'];
            $signatureVerified = $parsed['signature_verified'];
            $parseOk = true;
        } catch (InvalidArgumentException) {
            $parseOk = false;
        }

        $licensedFingerprint = $settings?->license_fingerprint
            ?? (isset($payload['fingerprint']) && is_string($payload['fingerprint']) ? $payload['fingerprint'] : null);

        $expiresAt = null;
        if ($settings?->license_expires_at !== null) {
            $expiresAt = Carbon::parse($settings->license_expires_at);
        } elseif (isset($payload['expires_at']) && is_string($payload['expires_at'])) {
            $expiresAt = Carbon::parse($payload['expires_at']);
        }

        $graceDays = (int) ($settings?->license_grace_days ?? ($payload['grace_days'] ?? $defaultGraceDays));
        $graceStarted = $settings?->license_grace_started_at ? Carbon::parse($settings->license_grace_started_at) : null;

        $fingerprintMatched = $this->matchesFingerprint($licensedFingerprint);
        $notExpired = $expiresAt !== null && $effectiveNow->lte($expiresAt);

        $isValid = $parseOk && $fingerprintMatched && $notExpired && ! $clockRollback;

        if ($isValid) {
            $state = self::STATE_ACTIVE;
            $graceRemaining = null;
        } elseif ($clockRollback) {
            // 03 §2.2: on clock rollback (> 24h backwards), never start or extend grace.
            if ($graceStarted !== null) {
                $graceEndsAt = $graceStarted->copy()->addDays($graceDays);
                if ($effectiveNow->lt($graceEndsAt)) {
                    $state = self::STATE_GRACE;
                    $graceRemaining = max(0, (int) ceil($effectiveNow->diffInSeconds($graceEndsAt) / 86400));
                } else {
                    $state = self::STATE_READ_ONLY;
                    $graceRemaining = 0;
                }
            } else {
                $state = self::STATE_READ_ONLY;
                $graceRemaining = 0;
            }
        } else {
            if ($graceStarted === null) {
                $graceStarted = $now;
                if ($persistState && $settings !== null) {
                    DB::table('school_settings')
                        ->where('id', 1)
                        ->whereNull('license_grace_started_at')
                        ->update([
                            'license_grace_started_at' => $now,
                            'updated_at' => $now,
                        ]);
                }
            }

            $graceEndsAt = $graceStarted->copy()->addDays($graceDays);
            if ($effectiveNow->lt($graceEndsAt)) {
                $state = self::STATE_GRACE;
                $graceRemaining = max(0, (int) ceil($effectiveNow->diffInSeconds($graceEndsAt) / 86400));
            } else {
                $state = self::STATE_READ_ONLY;
                $graceRemaining = 0;
            }
        }

        return [
            'status' => $state,
            'state' => $state,
            'school_name' => $settings?->school_name ?? ($payload['school_name'] ?? null),
            'npsn' => $settings?->npsn ?? ($payload['npsn'] ?? null),
            'expires_at' => $expiresAt?->toIso8601String(),
            'grace_days' => $graceDays,
            'grace_started_at' => $graceStarted?->toIso8601String(),
            'grace_days_remaining' => $graceRemaining,
            'last_seen_at' => $lastSeen?->toIso8601String(),
            'clock_rollback_detected' => $clockRollback,
            'fingerprint_matched' => $fingerprintMatched,
            'signature_verified' => $signatureVerified,
            'hardware_fingerprint' => $hardwareFp,
            'licensed_fingerprint' => $licensedFingerprint,
            'max_students' => (int) ($settings?->max_students ?? ($payload['max_students'] ?? 1000)),
        ];
    }

    /**
     * Activate and persist a validated license to school_settings and storage/license/license.json.
     *
     * @return array<string, mixed>
     */
    public function activate(string $rawLicense): array
    {
        $parsed = $this->parseAndVerify($rawLicense);
        $payload = $parsed['payload'];

        $expiresAt = Carbon::parse((string) $payload['expires_at']);
        $fingerprint = isset($payload['fingerprint']) && is_string($payload['fingerprint']) && trim($payload['fingerprint']) !== ''
            ? trim($payload['fingerprint'])
            : $this->hardwareFingerprint();
        $graceDays = isset($payload['grace_days']) && is_numeric($payload['grace_days'])
            ? max(1, (int) $payload['grace_days'])
            : (int) config('tatap.license.grace_days', 14);
        $maxStudents = isset($payload['max_students']) && is_numeric($payload['max_students'])
            ? max(1, (int) $payload['max_students'])
            : null;

        $licensePath = (string) config('tatap.license.path', storage_path('license/license.json'));
        $licenseDir = dirname($licensePath);
        if (! is_dir($licenseDir)) {
            @mkdir($licenseDir, 0750, true);
        }
        @file_put_contents($licensePath, $parsed['raw']);

        $now = now();
        $existing = DB::table('school_settings')->where('id', 1)->first();

        $lastSeen = $existing?->license_last_seen_at ? Carbon::parse($existing->license_last_seen_at) : null;
        $monotonicLastSeen = ($lastSeen !== null && $lastSeen->gt($now)) ? $lastSeen : $now;

        $willBeValid = $this->matchesFingerprint($fingerprint) && $monotonicLastSeen->lte($expiresAt);

        if ($existing === null) {
            DB::table('school_settings')->insert([
                'id' => 1,
                'npsn' => isset($payload['npsn']) && is_string($payload['npsn']) && trim($payload['npsn']) !== ''
                    ? mb_substr(trim($payload['npsn']), 0, 20)
                    : '00000000',
                'school_name' => isset($payload['school_name']) && is_string($payload['school_name']) && trim($payload['school_name']) !== ''
                    ? mb_substr(trim($payload['school_name']), 0, 150)
                    : 'Sekolah Belum Dikonfigurasi',
                'max_students' => $maxStudents ?? 1000,
                'license_key' => $parsed['raw'],
                'license_fingerprint' => mb_substr($fingerprint, 0, 128),
                'license_expires_at' => $expiresAt->toIso8601String(),
                'license_grace_days' => $graceDays,
                'license_grace_started_at' => $willBeValid ? null : $now->toIso8601String(),
                'license_last_seen_at' => $monotonicLastSeen->toIso8601String(),
                'created_at' => $now->toIso8601String(),
                'updated_at' => $now->toIso8601String(),
            ]);
        } else {
            $update = [
                'license_key' => $parsed['raw'],
                'license_fingerprint' => mb_substr($fingerprint, 0, 128),
                'license_expires_at' => $expiresAt->toIso8601String(),
                'license_grace_days' => $graceDays,
                'license_last_seen_at' => $monotonicLastSeen->toIso8601String(),
                'updated_at' => $now->toIso8601String(),
            ];

            if ($willBeValid) {
                $update['license_grace_started_at'] = null;
            } elseif ($existing->license_grace_started_at === null) {
                $update['license_grace_started_at'] = $now->toIso8601String();
            }

            if ($maxStudents !== null) {
                $update['max_students'] = $maxStudents;
            }

            DB::table('school_settings')->where('id', 1)->update($update);
        }

        return $this->status(persistState: true);
    }

    public function isReadOnly(): bool
    {
        return $this->status(persistState: true)['status'] === self::STATE_READ_ONLY;
    }

    private function hasReadableLicenseFile(): bool
    {
        $path = (string) config('tatap.license.path', '');

        return $path !== '' && is_file($path) && is_readable($path);
    }

    private function readMachineId(): string
    {
        foreach (['/etc/machine-id', '/var/lib/dbus/machine-id'] as $file) {
            if (is_file($file) && is_readable($file)) {
                $content = trim((string) @file_get_contents($file));
                if ($content !== '') {
                    return $content;
                }
            }
        }

        return php_uname('s').'|'.php_uname('m').'|'.php_uname('r');
    }

    private function readDiskCpuIdentity(): string
    {
        if (is_file('/proc/cpuinfo') && is_readable('/proc/cpuinfo')) {
            $cpu = (string) @file_get_contents('/proc/cpuinfo');
            if ($cpu !== '') {
                return hash('sha256', $cpu).'|'.base_path();
            }
        }

        return php_uname('m').'|'.base_path();
    }

    /**
     * Deterministic sorted-key JSON serialization for Ed25519 signature stability.
     *
     * @param  array<string, mixed>  $data
     */
    private static function canonicalJson(array $data): string
    {
        $sorted = self::sortRecursive($data);

        return (string) json_encode($sorted, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    }

    /**
     * @param  array<mixed>  $data
     * @return array<mixed>
     */
    private static function sortRecursive(array $data): array
    {
        if (! array_is_list($data)) {
            ksort($data);
        }

        foreach ($data as $key => $value) {
            if (is_array($value)) {
                $data[$key] = self::sortRecursive($value);
            }
        }

        return $data;
    }

    private static function decodeKey(string $encoded, int $expectedBytes): string
    {
        $trimmed = trim($encoded);

        if (strlen($trimmed) === $expectedBytes * 2 && ctype_xdigit($trimmed)) {
            $raw = hex2bin($trimmed);
        } else {
            $raw = base64_decode($trimmed, true);
            if ($raw === false) {
                $raw = self::base64UrlDecode($trimmed);
            }
        }

        if (! is_string($raw) || strlen($raw) !== $expectedBytes) {
            throw new InvalidArgumentException('Kunci Ed25519 tidak valid.');
        }

        return $raw;
    }

    private static function decodeSignature(string $encoded): ?string
    {
        $trimmed = trim($encoded);

        if (strlen($trimmed) === SODIUM_CRYPTO_SIGN_BYTES * 2 && ctype_xdigit($trimmed)) {
            $raw = hex2bin($trimmed);
        } else {
            $raw = base64_decode($trimmed, true);
            if ($raw === false) {
                $raw = self::base64UrlDecode($trimmed);
            }
        }

        if (! is_string($raw) || strlen($raw) !== SODIUM_CRYPTO_SIGN_BYTES) {
            return null;
        }

        return $raw;
    }

    private static function base64UrlDecode(string $value): string|false
    {
        $padded = strtr($value, '-_', '+/');
        $mod = strlen($padded) % 4;
        if ($mod > 0) {
            $padded .= str_repeat('=', 4 - $mod);
        }

        return base64_decode($padded, true);
    }
}
