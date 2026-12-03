<?php

namespace App\Http\Controllers;

use App\Http\Middleware\AuthenticateKioskDevice;
use App\Services\AuditLogger;
use App\Support\ApiError;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Throwable;

/**
 * Kiosk device registry, one-time pairing codes, secret rotation, and revocation (F-06, 03 §2.2/§4.1).
 */
class DeviceController extends Controller
{
    /**
     * D-04 allowed roles for device listing (satpam alone is denied).
     *
     * @var list<string>
     */
    private const VIEW_ALLOWED_ROLES = [
        'super_admin',
        'kepala_sekolah',
        'guru_piket',
        'operator_tu',
    ];

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $hasPermission = $user !== null
            && ($user->hasPermission('device.view') || $user->hasPermission('device.manage'));
        $hasAllowedRole = $user !== null
            && count(array_intersect($user->roleNames(), self::VIEW_ALLOWED_ROLES)) > 0;

        if (! $hasPermission || ! $hasAllowedRole) {
            return ApiError::response('FORBIDDEN', 'Anda tidak memiliki izin untuk melihat daftar perangkat.', 403);
        }

        $rows = DB::table('devices')
            ->orderByDesc('created_at')
            ->select('id', 'code', 'name', 'location', 'secret_encrypted', 'is_active', 'last_seen_at', 'created_at')
            ->get();

        $devices = $rows->map(function (object $row): array {
            $paired = $this->isPairedSecret((string) $row->secret_encrypted);
            $lastSeen = $row->last_seen_at !== null ? Carbon::parse($row->last_seen_at) : null;

            return [
                'id' => $row->id,
                'code' => $row->code,
                'name' => $row->name,
                'location' => $row->location,
                'is_active' => (bool) $row->is_active,
                'paired' => $paired,
                'online' => $lastSeen !== null && $lastSeen->gte(now()->subMinutes(5)),
                'last_seen_at' => $lastSeen?->toIso8601String(),
                'created_at' => Carbon::parse($row->created_at)->toIso8601String(),
            ];
        })->all();

        return response()->json([
            'data' => $devices,
            'meta' => ['total' => count($devices)],
        ])->header('Cache-Control', 'no-store');
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'code' => ['required', 'string', 'max:32', 'regex:/^[A-Za-z0-9_-]+$/'],
            'name' => ['required', 'string', 'max:80'],
            'location' => ['sometimes', 'nullable', 'string', 'max:80'],
        ]);

        $code = strtoupper(trim($validated['code']));
        if (DB::table('devices')->where('code', $code)->exists()) {
            return ApiError::response('DEVICE_CODE_EXISTS', 'Kode perangkat sudah terdaftar.', 422);
        }

        $deviceId = (string) Str::uuid();
        $now = now();
        $placeholderSecret = 'UNPAIRED:'.bin2hex(random_bytes(32));

        DB::table('devices')->insert([
            'id' => $deviceId,
            'code' => $code,
            'name' => trim($validated['name']),
            'location' => isset($validated['location']) ? trim((string) $validated['location']) : null,
            'secret_encrypted' => Crypt::encryptString($placeholderSecret),
            'is_active' => true,
            'last_seen_at' => null,
            'created_at' => $now,
        ]);

        [$pairingCode, $pairingExpiresAt] = $this->createPairingCode($deviceId);

        AuditLogger::record(
            actorId: $request->user()?->id,
            action: 'device.created',
            entityType: 'device',
            entityId: $deviceId,
            before: null,
            after: [
                'id' => $deviceId,
                'code' => $code,
                'name' => trim($validated['name']),
                'location' => isset($validated['location']) ? trim((string) $validated['location']) : null,
                'is_active' => true,
            ],
            request: $request,
        );

        return response()->json([
            'data' => [
                'id' => $deviceId,
                'code' => $code,
                'name' => trim($validated['name']),
                'location' => isset($validated['location']) ? trim((string) $validated['location']) : null,
                'is_active' => true,
                'paired' => false,
                'pairing_code' => $pairingCode,
                'pairing_expires_at' => $pairingExpiresAt->toIso8601String(),
                'created_at' => $now->toIso8601String(),
            ],
        ], 201)->header('Cache-Control', 'no-store');
    }

    public function rotate(Request $request, string $id): JsonResponse
    {
        if (! Str::isUuid($id)) {
            return ApiError::response('DEVICE_NOT_FOUND', 'Perangkat tidak ditemukan.', 404);
        }

        $device = DB::table('devices')->where('id', $id)->first();
        if ($device === null) {
            return ApiError::response('DEVICE_NOT_FOUND', 'Perangkat tidak ditemukan.', 404);
        }

        if (! $device->is_active) {
            return ApiError::response('DEVICE_REVOKED', 'Perangkat yang sudah dicabut tidak dapat dirotasi.', 422);
        }

        $newHmacSecret = bin2hex(random_bytes(32));
        $newDeviceToken = AuthenticateKioskDevice::issueToken($device->id, $newHmacSecret);

        DB::transaction(function () use ($device, $newHmacSecret): void {
            DB::table('devices')
                ->where('id', $device->id)
                ->update([
                    'secret_encrypted' => Crypt::encryptString($newHmacSecret),
                ]);
        });

        // Immediately replace active token hash so prior token cannot pass cache or MAC checks.
        Cache::put(
            AuthenticateKioskDevice::tokenCacheKey($device->id),
            hash('sha256', $newDeviceToken),
            now()->addYear(),
        );

        [$pairingCode, $pairingExpiresAt] = $this->createPairingCode($device->id);

        AuditLogger::record(
            actorId: $request->user()?->id,
            action: 'device.rotated',
            entityType: 'device',
            entityId: $device->id,
            before: ['code' => $device->code, 'is_active' => true],
            after: ['code' => $device->code, 'rotated_at' => now()->toIso8601String()],
            request: $request,
        );

        return response()->json([
            'data' => [
                'device_id' => $device->id,
                'code' => $device->code,
                'name' => $device->name,
                'location' => $device->location,
                'device_token' => $newDeviceToken,
                'hmac_secret' => $newHmacSecret,
                'device_secret' => $newHmacSecret,
                'pairing_code' => $pairingCode,
                'pairing_expires_at' => $pairingExpiresAt->toIso8601String(),
            ],
        ])->header('Cache-Control', 'no-store');
    }

    public function revoke(Request $request, string $id): JsonResponse
    {
        if (! Str::isUuid($id)) {
            return ApiError::response('DEVICE_NOT_FOUND', 'Perangkat tidak ditemukan.', 404);
        }

        $device = DB::table('devices')->where('id', $id)->first();
        if ($device === null) {
            return ApiError::response('DEVICE_NOT_FOUND', 'Perangkat tidak ditemukan.', 404);
        }

        $revokedSecret = 'REVOKED:'.bin2hex(random_bytes(32));

        DB::table('devices')
            ->where('id', $device->id)
            ->update([
                'is_active' => false,
                'secret_encrypted' => Crypt::encryptString($revokedSecret),
            ]);

        Cache::forget(AuthenticateKioskDevice::tokenCacheKey($device->id));

        AuditLogger::record(
            actorId: $request->user()?->id,
            action: 'device.revoked',
            entityType: 'device',
            entityId: $device->id,
            before: ['code' => $device->code, 'is_active' => (bool) $device->is_active],
            after: ['code' => $device->code, 'is_active' => false, 'revoked_at' => now()->toIso8601String()],
            request: $request,
        );

        return response()->json([
            'data' => [
                'id' => $device->id,
                'code' => $device->code,
                'name' => $device->name,
                'location' => $device->location,
                'is_active' => false,
            ],
        ])->header('Cache-Control', 'no-store');
    }

    /**
     * @return array{0: string, 1: Carbon}
     */
    private function createPairingCode(string $deviceId): array
    {
        $ttl = max(60, (int) config('tatap.kiosk.pairing_ttl_seconds', 600));
        $raw = strtoupper(bin2hex(random_bytes(6)));
        $code = substr($raw, 0, 4).'-'.substr($raw, 4, 4).'-'.substr($raw, 8, 4);
        $expiresAt = now()->addSeconds($ttl);

        Cache::put(
            AuthenticateKioskDevice::pairingCacheKey($code),
            [
                'device_id' => $deviceId,
                'created_at' => now()->toIso8601String(),
            ],
            $ttl,
        );

        return [$code, $expiresAt];
    }

    private function isPairedSecret(string $encrypted): bool
    {
        try {
            $plain = Crypt::decryptString($encrypted);

            return $plain !== '' && ! str_starts_with($plain, 'UNPAIRED:') && ! str_starts_with($plain, 'REVOKED:');
        } catch (Throwable) {
            return false;
        }
    }
}
