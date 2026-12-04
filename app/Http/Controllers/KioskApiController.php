<?php

namespace App\Http\Controllers;

use App\Http\Middleware\AuthenticateKioskDevice;
use App\Services\AttendanceDateResolver;
use App\Services\AuditLogger;
use App\Services\BiometricClient;
use App\Services\BiometricQualityException;
use App\Services\BiometricUnavailableException;
use App\Services\GateAttendanceService;
use App\Services\TotpService;
use App\Support\ApiError;
use Carbon\CarbonInterface;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Throwable;

/**
 * Kiosk device pairing, config, face/QR verification, offline batch sync,
 * and gate pass validation endpoints (F-10, F-11, F-12; 03 §4.3-4.5).
 *
 * Kiosk is a public screen: responses NEVER include identity_number/NISN,
 * rejected scans NEVER leak candidate identities, and tts_message is always generic.
 */
class KioskApiController extends Controller
{
    private const MAX_FACE_CROP_BYTES = 40960; // 40 KB (03 §4.3)

    private const OFFLINE_QUEUE_CAP = 500;

    private const OFFLINE_QUEUE_TTL_HOURS = 24;

    private const GENERIC_TTS_MESSAGE = 'Presensi tercatat. Terima kasih.';

    public function __construct(
        private readonly BiometricClient $biometricClient,
        private readonly TotpService $totpService,
        private readonly GateAttendanceService $gateAttendance,
        private readonly AttendanceDateResolver $dateResolver,
    ) {}

    public function pair(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'pairing_code' => ['required', 'string', 'max:64'],
        ]);

        $cacheKey = AuthenticateKioskDevice::pairingCacheKey($validated['pairing_code']);
        $pairingData = Cache::pull($cacheKey);

        if (! is_array($pairingData) || empty($pairingData['device_id']) || ! is_string($pairingData['device_id'])) {
            return ApiError::response('PAIRING_CODE_INVALID', 'Kode pairing tidak valid atau sudah kedaluwarsa.', 401);
        }

        $device = DB::table('devices')
            ->where('id', $pairingData['device_id'])
            ->where('is_active', true)
            ->first();

        if ($device === null) {
            return ApiError::response('PAIRING_CODE_INVALID', 'Perangkat tidak ditemukan atau tidak aktif.', 401);
        }

        $hmacSecret = bin2hex(random_bytes(32));
        $deviceToken = AuthenticateKioskDevice::issueToken($device->id, $hmacSecret);
        $now = now();

        DB::table('devices')
            ->where('id', $device->id)
            ->update([
                'secret_encrypted' => Crypt::encryptString($hmacSecret),
                'last_seen_at' => $now,
            ]);

        Cache::put(
            AuthenticateKioskDevice::tokenCacheKey($device->id),
            hash('sha256', $deviceToken),
            $now->copy()->addYear(),
        );

        AuditLogger::record(
            actorId: null,
            action: 'device.paired',
            entityType: 'device',
            entityId: $device->id,
            before: null,
            after: [
                'code' => $device->code,
                'paired_at' => $now->toIso8601String(),
            ],
            request: $request,
        );

        return response()->json([
            'data' => [
                'device_id' => $device->id,
                'code' => $device->code,
                'name' => $device->name,
                'location' => $device->location,
                'device_token' => $deviceToken,
                'hmac_secret' => $hmacSecret,
                'device_secret' => $hmacSecret,
            ],
        ])->header('Cache-Control', 'no-store');
    }

    public function config(Request $request): JsonResponse
    {
        $device = $request->attributes->get(AuthenticateKioskDevice::REQUEST_ATTR_DEVICE);
        $settings = DB::table('school_settings')->where('id', 1)->first();
        $timezone = ($settings !== null && is_string($settings->timezone) && $settings->timezone !== '')
            ? $settings->timezone
            : 'Asia/Jakarta';

        $todayLocal = now($timezone)->format('Y-m-d');
        $schedule = $this->dateResolver->resolve($todayLocal);

        return response()->json([
            'data' => [
                'device' => [
                    'id' => $device->id,
                    'code' => $device->code,
                    'name' => $device->name,
                    'location' => $device->location,
                ],
                'school' => [
                    'name' => $settings?->school_name ?? 'TATAP School',
                    'logo_path' => $settings?->logo_path,
                    'primary_color' => $settings?->primary_color ?? '#D9F99D',
                    'timezone' => $timezone,
                ],
                'gate' => [
                    'date' => $schedule['date'],
                    'calendar_type' => $schedule['type'],
                    'open_time' => $schedule['gate_open_time'],
                    'late_after_time' => $schedule['late_after_time'],
                    'dismissal_time' => $schedule['dismissal_time'],
                ],
                'biometric' => [
                    'model_version' => (string) config('tatap.biometric.model_version', 'sface-2021dec'),
                    'face_match_threshold' => (float) ($settings?->face_match_threshold ?? 0.450),
                    'face_match_margin' => (float) ($settings?->face_match_margin ?? 0.060),
                ],
                'limits' => [
                    'offline_queue_cap' => self::OFFLINE_QUEUE_CAP,
                    'offline_queue_ttl_hours' => self::OFFLINE_QUEUE_TTL_HOURS,
                    'sync_batch_max_events' => (int) config('tatap.kiosk.max_sync_batch_events', 100),
                    'max_clock_skew_seconds' => (int) config('tatap.kiosk.max_clock_skew_seconds', 120),
                ],
            ],
        ])->header('Cache-Control', 'no-store');
    }

    public function verifyFace(Request $request): JsonResponse
    {
        $startedAt = microtime(true);
        $device = $request->attributes->get(AuthenticateKioskDevice::REQUEST_ATTR_DEVICE);

        $validated = $request->validate([
            'client_event_id' => ['required', 'uuid'],
            'direction' => ['required', 'string', 'in:IN,OUT'],
            'occurred_at' => ['sometimes', 'nullable', 'string', 'max:64'],
            'client_timestamp' => ['sometimes', 'nullable', 'string', 'max:64'],
            'gate_pass_token' => ['sometimes', 'nullable', 'string', 'max:512'],
        ]);

        $occurredAt = $this->parseTimestamp($validated['occurred_at'] ?? $validated['client_timestamp'] ?? null);
        if ($occurredAt === null) {
            return ApiError::response('VALIDATION_ERROR', 'Timestamp occurred_at tidak valid.', 422);
        }

        // Idempotency short-circuit before running biometric inference.
        $existingEvent = DB::table('gate_events')
            ->where('client_event_id', $validated['client_event_id'])
            ->first();

        if ($existingEvent !== null) {
            $dup = $this->gateAttendance->recordGateEvent(
                clientEventId: $validated['client_event_id'],
                userId: (string) $existingEvent->user_id,
                deviceId: $device->id,
                direction: $validated['direction'],
                method: 'FACE_REC',
                occurredAt: $occurredAt,
            );

            return $this->kioskSuccessResponse(
                decision: 'DUPLICATE',
                record: $dup,
                processingMs: $this->elapsedMs($startedAt),
                match: null,
            );
        }

        $jpegBytes = $this->extractFaceCropBytes($request);
        if ($jpegBytes === null) {
            return ApiError::response('INVALID_FACE_CROP', 'Crop wajah diperlukan dan maksimal 40 KB.', 422);
        }

        try {
            $embed = $this->biometricClient->embed($jpegBytes);
        } catch (BiometricUnavailableException) {
            return ApiError::response(
                'BIOMETRIC_UNAVAILABLE',
                'Layanan pengenalan wajah tidak tersedia. Gunakan Mode QR.',
                503,
            );
        } catch (BiometricQualityException $e) {
            return ApiError::response('BIOMETRIC_QUALITY_LOW', $e->getMessage(), 422);
        }

        $settings = DB::table('school_settings')->where('id', 1)->first();
        $timezone = ($settings !== null && is_string($settings->timezone) && $settings->timezone !== '')
            ? $settings->timezone
            : 'Asia/Jakarta';
        $attendedOn = $occurredAt->copy()->setTimezone($timezone)->format('Y-m-d');

        if ($embed['is_spoof']) {
            $this->recordScanAttempt(
                clientEventId: $validated['client_event_id'],
                deviceId: $device->id,
                direction: $validated['direction'],
                method: 'FACE_REC',
                result: 'SPOOF_SUSPECT',
                similarity: null,
                spoofScore: $embed['spoof_score'],
                attendedOn: $attendedOn,
                occurredAt: $occurredAt,
            );

            return ApiError::response(
                'SPOOF_SUSPECT',
                'Verifikasi keaslian wajah gagal. Silakan coba kembali.',
                422,
            );
        }

        $threshold = (float) ($settings?->face_match_threshold ?? 0.450);
        $requiredMargin = (float) ($settings?->face_match_margin ?? 0.060);

        $match = $this->matchFaceEmbedding($embed['embedding'], $embed['model_version'], $threshold, $requiredMargin);

        if ($match['decision'] !== 'MATCH') {
            $this->recordScanAttempt(
                clientEventId: $validated['client_event_id'],
                deviceId: $device->id,
                direction: $validated['direction'],
                method: 'FACE_REC',
                result: $match['decision'],
                similarity: $match['similarity'],
                spoofScore: $embed['spoof_score'],
                attendedOn: $attendedOn,
                occurredAt: $occurredAt,
            );

            $message = $match['decision'] === 'AMBIGUOUS'
                ? 'Hasil pencocokan meragukan. Silakan gunakan kartu QR.'
                : 'Wajah tidak dikenali. Silakan gunakan kartu QR.';

            return ApiError::response($match['decision'], $message, 422);
        }

        $dailyDuplicate = $this->dailyGateDuplicate($match['user_id'], $validated['direction'], $attendedOn);
        if ($dailyDuplicate !== null) {
            return $this->kioskSuccessResponse(
                decision: 'DUPLICATE',
                record: $this->duplicateRecord($dailyDuplicate),
                processingMs: $this->elapsedMs($startedAt),
                match: null,
            );
        }

        $record = $this->gateAttendance->recordGateEvent(
            clientEventId: $validated['client_event_id'],
            userId: $match['user_id'],
            deviceId: $device->id,
            direction: $validated['direction'],
            method: 'FACE_REC',
            occurredAt: $occurredAt,
            similarity: $match['similarity'],
            spoofScore: $embed['spoof_score'],
            gatePassToken: $validated['gate_pass_token'] ?? null,
            syncedOffline: false,
            forceProvisional: false,
        );

        return $this->kioskSuccessResponse(
            decision: $record['duplicate'] ? 'DUPLICATE' : 'MATCH',
            record: $record,
            processingMs: $this->elapsedMs($startedAt),
            match: [
                'similarity' => round($match['similarity'], 4),
                'margin' => round($match['margin'], 4),
                'threshold' => round($threshold, 4),
            ],
        );
    }

    public function verifyQr(Request $request): JsonResponse
    {
        $startedAt = microtime(true);
        $device = $request->attributes->get(AuthenticateKioskDevice::REQUEST_ATTR_DEVICE);

        $validated = $request->validate([
            'client_event_id' => ['required', 'uuid'],
            'direction' => ['required', 'string', 'in:IN,OUT'],
            'qr_payload' => ['required', 'string', 'max:512'],
            'occurred_at' => ['sometimes', 'nullable', 'string', 'max:64'],
            'client_timestamp' => ['sometimes', 'nullable', 'string', 'max:64'],
            'gate_pass_token' => ['sometimes', 'nullable', 'string', 'max:512'],
        ]);

        $occurredAt = $this->parseTimestamp($validated['occurred_at'] ?? $validated['client_timestamp'] ?? null);
        if ($occurredAt === null) {
            return ApiError::response('VALIDATION_ERROR', 'Timestamp occurred_at tidak valid.', 422);
        }

        $existingEvent = DB::table('gate_events')
            ->where('client_event_id', $validated['client_event_id'])
            ->first();

        if ($existingEvent !== null) {
            $dup = $this->gateAttendance->recordGateEvent(
                clientEventId: $validated['client_event_id'],
                userId: (string) $existingEvent->user_id,
                deviceId: $device->id,
                direction: $validated['direction'],
                method: 'DYNAMIC_QR',
                occurredAt: $occurredAt,
            );

            return $this->kioskSuccessResponse(
                decision: 'DUPLICATE',
                record: $dup,
                processingMs: $this->elapsedMs($startedAt),
                match: null,
            );
        }

        $verification = $this->totpService->verifyPayload($validated['qr_payload']);

        if (! $verification['ok']) {
            $reason = $verification['reason'] ?? 'INVALID_PAYLOAD';

            if ($reason === 'CACHE_UNAVAILABLE') {
                return ApiError::response(
                    'SERVICE_UNAVAILABLE',
                    'Layanan verifikasi QR sedang tidak tersedia.',
                    503,
                );
            }

            $timezone = (string) (DB::table('school_settings')->where('id', 1)->value('timezone') ?: 'Asia/Jakarta');
            $attendedOn = $occurredAt->copy()->setTimezone($timezone)->format('Y-m-d');

            $this->recordScanAttempt(
                clientEventId: $validated['client_event_id'],
                deviceId: $device->id,
                direction: $validated['direction'],
                method: 'DYNAMIC_QR',
                result: $reason,
                similarity: null,
                spoofScore: null,
                attendedOn: $attendedOn,
                occurredAt: $occurredAt,
            );

            $message = match ($reason) {
                'QR_EXPIRED' => 'QR kedaluwarsa. Minta siswa memuat ulang kartu.',
                'QR_REPLAY' => 'QR sudah pernah digunakan. Tunggu kode berikutnya.',
                'ACCOUNT_INACTIVE' => 'Akun pengguna tidak aktif.',
                default => 'Payload QR tidak valid.',
            };

            return ApiError::response($reason, $message, 422);
        }

        $timezone = (string) (DB::table('school_settings')->where('id', 1)->value('timezone') ?: 'Asia/Jakarta');
        $attendedOn = $occurredAt->copy()->setTimezone($timezone)->format('Y-m-d');
        $verificationUserId = (string) $verification['user_id'];

        $dailyDuplicate = $this->dailyGateDuplicate($verificationUserId, $validated['direction'], $attendedOn);
        if ($dailyDuplicate !== null) {
            return $this->kioskSuccessResponse(
                decision: 'DUPLICATE',
                record: $this->duplicateRecord($dailyDuplicate),
                processingMs: $this->elapsedMs($startedAt),
                match: null,
            );
        }

        $record = $this->gateAttendance->recordGateEvent(
            clientEventId: $validated['client_event_id'],
            userId: (string) $verification['user_id'],
            deviceId: $device->id,
            direction: $validated['direction'],
            method: 'DYNAMIC_QR',
            occurredAt: $occurredAt,
            gatePassToken: $validated['gate_pass_token'] ?? null,
            syncedOffline: false,
            forceProvisional: false,
        );

        return $this->kioskSuccessResponse(
            decision: $record['duplicate'] ? 'DUPLICATE' : 'MATCH',
            record: $record,
            processingMs: $this->elapsedMs($startedAt),
            match: null,
        );
    }

    public function syncBatch(Request $request): JsonResponse
    {
        $device = $request->attributes->get(AuthenticateKioskDevice::REQUEST_ATTR_DEVICE);
        $maxEvents = max(1, (int) config('tatap.kiosk.max_sync_batch_events', 100));

        $validated = $request->validate([
            'events' => ['required', 'array', 'min:1', "max:{$maxEvents}"],
            'events.*.client_event_id' => ['required', 'uuid'],
            'events.*.direction' => ['required', 'string', 'in:IN,OUT'],
            'events.*.occurred_at' => ['sometimes', 'nullable', 'string', 'max:64'],
            'events.*.client_timestamp' => ['sometimes', 'nullable', 'string', 'max:64'],
            'events.*.face_crop_base64' => ['sometimes', 'nullable', 'string'],
            'events.*.gate_pass_token' => ['sometimes', 'nullable', 'string', 'max:512'],
        ]);

        $settings = DB::table('school_settings')->where('id', 1)->first();
        $timezone = ($settings !== null && is_string($settings->timezone) && $settings->timezone !== '')
            ? $settings->timezone
            : 'Asia/Jakarta';
        $threshold = (float) ($settings?->face_match_threshold ?? 0.450);
        $requiredMargin = (float) ($settings?->face_match_margin ?? 0.060);
        $maxSkewSeconds = max(1, (int) config('tatap.kiosk.max_clock_skew_seconds', 120));
        $maxOfflineAgeSeconds = self::OFFLINE_QUEUE_TTL_HOURS * 3600;
        $nowTs = now()->getTimestamp();

        $results = [];
        $summary = ['synced' => 0, 'duplicate' => 0, 'rejected' => 0];

        foreach ($validated['events'] as $event) {
            $clientEventId = (string) $event['client_event_id'];
            $direction = (string) $event['direction'];

            $existing = DB::table('gate_events')
                ->where('client_event_id', $clientEventId)
                ->first();

            if ($existing !== null) {
                $summary['duplicate']++;
                $results[] = [
                    'client_event_id' => $clientEventId,
                    'status' => 'DUPLICATE',
                    'result' => 'DUPLICATE',
                    'gate_event_id' => $existing->id,
                    'attendance_status' => $existing->status,
                ];

                continue;
            }

            $rawTs = $event['occurred_at'] ?? $event['client_timestamp'] ?? null;
            if (! is_string($rawTs) || trim($rawTs) === '') {
                $summary['rejected']++;
                $results[] = [
                    'client_event_id' => $clientEventId,
                    'status' => 'REJECTED',
                    'result' => 'REJECTED',
                    'reason' => 'INVALID_TIMESTAMP',
                ];

                continue;
            }

            $occurredAt = $this->parseTimestamp($rawTs);
            if ($occurredAt === null) {
                $summary['rejected']++;
                $results[] = [
                    'client_event_id' => $clientEventId,
                    'status' => 'REJECTED',
                    'result' => 'REJECTED',
                    'reason' => 'INVALID_TIMESTAMP',
                ];

                continue;
            }

            $skew = $occurredAt->getTimestamp() - $nowTs;
            if ($skew > $maxSkewSeconds) {
                $summary['rejected']++;
                $results[] = [
                    'client_event_id' => $clientEventId,
                    'status' => 'REJECTED',
                    'result' => 'REJECTED',
                    'reason' => 'CLOCK_SKEW',
                ];

                continue;
            }

            $ageSeconds = $nowTs - $occurredAt->getTimestamp();
            if ($ageSeconds > $maxOfflineAgeSeconds) {
                $summary['rejected']++;
                $results[] = [
                    'client_event_id' => $clientEventId,
                    'status' => 'REJECTED',
                    'result' => 'REJECTED',
                    'reason' => 'OFFLINE_TTL_EXCEEDED',
                ];

                continue;
            }

            // Events with > 120s offset from server time are recorded as PROVISIONAL for piket review (03 §4.5).
            $provisional = $ageSeconds > $maxSkewSeconds;

            $jpegBytes = $this->decodeBase64Crop($event['face_crop_base64'] ?? null);
            if ($jpegBytes === null) {
                $summary['rejected']++;
                $results[] = [
                    'client_event_id' => $clientEventId,
                    'status' => 'REJECTED',
                    'result' => 'REJECTED',
                    'reason' => 'INVALID_FACE_CROP',
                ];

                continue;
            }

            try {
                $embed = $this->biometricClient->embed($jpegBytes);
            } catch (BiometricUnavailableException) {
                $summary['rejected']++;
                $results[] = [
                    'client_event_id' => $clientEventId,
                    'status' => 'REJECTED',
                    'result' => 'REJECTED',
                    'reason' => 'BIOMETRIC_UNAVAILABLE',
                ];

                continue;
            } catch (BiometricQualityException $e) {
                $summary['rejected']++;
                $results[] = [
                    'client_event_id' => $clientEventId,
                    'status' => 'REJECTED',
                    'result' => 'REJECTED',
                    'reason' => strtoupper($e->reasonCode),
                ];

                continue;
            }

            $attendedOn = $occurredAt->copy()->setTimezone($timezone)->format('Y-m-d');

            if ($embed['is_spoof']) {
                $this->recordScanAttempt(
                    clientEventId: $clientEventId,
                    deviceId: $device->id,
                    direction: $direction,
                    method: 'FACE_REC',
                    result: 'SPOOF_SUSPECT',
                    similarity: null,
                    spoofScore: $embed['spoof_score'],
                    attendedOn: $attendedOn,
                    occurredAt: $occurredAt,
                );
                $summary['rejected']++;
                $results[] = [
                    'client_event_id' => $clientEventId,
                    'status' => 'REJECTED',
                    'result' => 'REJECTED',
                    'reason' => 'SPOOF_SUSPECT',
                ];

                continue;
            }

            $match = $this->matchFaceEmbedding($embed['embedding'], $embed['model_version'], $threshold, $requiredMargin);

            if ($match['decision'] !== 'MATCH') {
                $this->recordScanAttempt(
                    clientEventId: $clientEventId,
                    deviceId: $device->id,
                    direction: $direction,
                    method: 'FACE_REC',
                    result: $match['decision'],
                    similarity: $match['similarity'],
                    spoofScore: $embed['spoof_score'],
                    attendedOn: $attendedOn,
                    occurredAt: $occurredAt,
                );
                $summary['rejected']++;
                $results[] = [
                    'client_event_id' => $clientEventId,
                    'status' => 'REJECTED',
                    'result' => 'REJECTED',
                    'reason' => $match['decision'],
                ];

                continue;
            }

            $record = $this->gateAttendance->recordGateEvent(
                clientEventId: $clientEventId,
                userId: $match['user_id'],
                deviceId: $device->id,
                direction: $direction,
                method: 'FACE_REC',
                occurredAt: $occurredAt,
                similarity: $match['similarity'],
                spoofScore: $embed['spoof_score'],
                gatePassToken: $event['gate_pass_token'] ?? null,
                syncedOffline: true,
                forceProvisional: $provisional,
            );

            if ($record['duplicate']) {
                $summary['duplicate']++;
                $results[] = [
                    'client_event_id' => $clientEventId,
                    'status' => 'DUPLICATE',
                    'result' => 'DUPLICATE',
                    'gate_event_id' => $record['gate_event']->id,
                    'attendance_status' => $record['gate_event']->status,
                ];
            } else {
                $summary['synced']++;
                $results[] = [
                    'client_event_id' => $clientEventId,
                    'status' => 'SYNCED',
                    'result' => 'SYNCED',
                    'gate_event_id' => $record['gate_event']->id,
                    'attendance_status' => $record['gate_event']->status,
                    'provisional' => $provisional,
                ];
            }
        }

        return response()->json([
            'data' => [
                'results' => $results,
                'summary' => $summary,
            ],
            'results' => $results,
        ])->header('Cache-Control', 'no-store');
    }

    public function validatePass(Request $request): JsonResponse
    {
        $device = $request->attributes->get(AuthenticateKioskDevice::REQUEST_ATTR_DEVICE);

        $validated = $request->validate([
            'token' => ['required', 'string', 'max:512'],
            'checkpoint' => ['required', 'string', 'in:OUT,RETURN'],
        ]);

        $tokenHash = hash('sha256', trim($validated['token']));
        $checkpoint = $validated['checkpoint'];
        $now = now();

        $outcome = DB::transaction(function () use ($tokenHash, $checkpoint, $device, $now): array {
            $pass = DB::table('gate_passes')
                ->where('token_hash', $tokenHash)
                ->lockForUpdate()
                ->first();

            if ($pass === null) {
                return ['ok' => false, 'http_status' => 404, 'code' => 'GATE_PASS_UNKNOWN', 'message' => 'Gate pass tidak ditemukan.'];
            }

            if ($pass->status === 'REVOKED') {
                $this->insertGatePassLog($pass->id, $device->id, $checkpoint, 'EXPIRED', $now);

                return ['ok' => false, 'http_status' => 422, 'code' => 'GATE_PASS_REVOKED', 'message' => 'Gate pass telah dicabut.'];
            }

            if ($pass->status === 'RETURNED') {
                $this->insertGatePassLog($pass->id, $device->id, $checkpoint, 'USED', $now);

                return ['ok' => false, 'http_status' => 422, 'code' => 'GATE_PASS_USED', 'message' => 'Gate pass sudah selesai digunakan.'];
            }

            $alreadyValid = DB::table('gate_pass_logs')
                ->where('gate_pass_id', $pass->id)
                ->where('checkpoint', $checkpoint)
                ->where('result', 'VALID')
                ->exists();

            if ($alreadyValid) {
                $this->insertGatePassLog($pass->id, $device->id, $checkpoint, 'USED', $now);

                return ['ok' => false, 'http_status' => 422, 'code' => 'GATE_PASS_USED', 'message' => 'Checkpoint gate pass sudah pernah dipindai.'];
            }

            $validFrom = Carbon::parse($pass->valid_from);
            $validUntil = Carbon::parse($pass->valid_until);

            if ($pass->status === 'EXPIRED' || $now->gte($validUntil) || $now->lt($validFrom)) {
                if ($pass->status === 'ACTIVE' && $now->gte($validUntil)) {
                    DB::table('gate_passes')
                        ->where('id', $pass->id)
                        ->update(['status' => 'EXPIRED']);
                }

                $this->insertGatePassLog($pass->id, $device->id, $checkpoint, 'EXPIRED', $now);

                return ['ok' => false, 'http_status' => 422, 'code' => 'GATE_PASS_EXPIRED', 'message' => 'Gate pass di luar masa berlaku.'];
            }

            $this->insertGatePassLog($pass->id, $device->id, $checkpoint, 'VALID', $now);

            $updatedStatus = $pass->status;
            $returnedAt = $pass->returned_at;

            if ($checkpoint === 'RETURN') {
                $updatedStatus = 'RETURNED';
                $returnedAt = $now;

                DB::table('gate_passes')
                    ->where('id', $pass->id)
                    ->update([
                        'status' => 'RETURNED',
                        'returned_at' => $now,
                    ]);
            }

            $student = DB::table('users as u')
                ->leftJoin('student_profiles as sp', 'sp.user_id', '=', 'u.id')
                ->leftJoin('classrooms as c', 'c.id', '=', 'sp.classroom_id')
                ->where('u.id', $pass->student_id)
                ->select('u.id', 'u.full_name', 'c.name as classroom')
                ->first();

            return [
                'ok' => true,
                'data' => [
                    'result' => 'VALID',
                    'checkpoint' => $checkpoint,
                    'gate_pass' => [
                        'id' => $pass->id,
                        'status' => $updatedStatus,
                        'reason' => $pass->reason,
                        'valid_from' => $validFrom->toIso8601String(),
                        'valid_until' => $validUntil->toIso8601String(),
                        'returned_at' => $returnedAt !== null ? Carbon::parse($returnedAt)->toIso8601String() : null,
                        'student_name' => $student?->full_name,
                        'classroom' => $student?->classroom,
                    ],
                ],
            ];
        });

        if (! $outcome['ok']) {
            return ApiError::response($outcome['code'], $outcome['message'], $outcome['http_status']);
        }

        return response()->json(['data' => $outcome['data']])
            ->header('Cache-Control', 'no-store');
    }

    /**
     * Exact pgvector cosine similarity search across active face_embeddings
     * joined with active users and active BIOMETRIC consent (03 §4.3).
     *
     * @param  list<float>  $embedding
     * @return array{
     *     decision: 'MATCH'|'NO_MATCH'|'AMBIGUOUS',
     *     user_id?: string,
     *     similarity: ?float,
     *     margin: float
     * }
     */
    private function matchFaceEmbedding(
        array $embedding,
        string $modelVersion,
        float $threshold,
        float $requiredMargin,
    ): array {
        $vectorLiteral = BiometricClient::toPgVector($embedding);

        $candidates = DB::select(<<<'SQL'
            WITH scored AS (
                SELECT fe.user_id,
                       (1 - (fe.embedding <=> ?::vector)) AS similarity,
                       row_number() OVER (PARTITION BY fe.user_id ORDER BY fe.embedding <=> ?::vector) AS rn
                FROM face_embeddings fe
                JOIN users u ON u.id = fe.user_id
                JOIN consents c ON c.user_id = fe.user_id
                               AND c.type = 'BIOMETRIC'
                               AND c.revoked_at IS NULL
                WHERE fe.is_active = TRUE
                  AND fe.model_version = ?
                  AND u.is_active = TRUE
                  AND u.deleted_at IS NULL
            )
            SELECT user_id, similarity
            FROM scored
            WHERE rn = 1
            ORDER BY similarity DESC
            LIMIT 2
        SQL, [$vectorLiteral, $vectorLiteral, $modelVersion]);

        if ($candidates === []) {
            return ['decision' => 'NO_MATCH', 'similarity' => null, 'margin' => 0.0];
        }

        $top1 = $candidates[0];
        $top2 = $candidates[1] ?? null;

        $top1Sim = (float) $top1->similarity;
        $margin = $top2 !== null ? ($top1Sim - (float) $top2->similarity) : 1.0;

        if ($top1Sim < $threshold) {
            return ['decision' => 'NO_MATCH', 'similarity' => $top1Sim, 'margin' => $margin];
        }

        if ($top2 !== null && $margin < $requiredMargin) {
            return ['decision' => 'AMBIGUOUS', 'similarity' => $top1Sim, 'margin' => $margin];
        }

        return [
            'decision' => 'MATCH',
            'user_id' => (string) $top1->user_id,
            'similarity' => $top1Sim,
            'margin' => $margin,
        ];
    }

    private function recordScanAttempt(
        string $clientEventId,
        string $deviceId,
        string $direction,
        string $method,
        string $result,
        ?float $similarity,
        ?float $spoofScore,
        string $attendedOn,
        CarbonInterface $occurredAt,
    ): void {
        DB::statement(<<<'SQL'
            INSERT INTO gate_scan_attempts
                (id, client_event_id, device_id, direction, method, result, similarity, spoof_score, attended_on, occurred_at, received_at)
            VALUES
                (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT (client_event_id) DO NOTHING
        SQL, [
            (string) Str::uuid(),
            $clientEventId,
            $deviceId,
            $direction,
            $method,
            $result,
            $similarity,
            $spoofScore,
            $attendedOn,
            $occurredAt->toIso8601String(),
            now()->toIso8601String(),
        ]);
    }

    private function insertGatePassLog(
        string $gatePassId,
        string $deviceId,
        string $checkpoint,
        string $result,
        CarbonInterface $scannedAt,
    ): void {
        DB::table('gate_pass_logs')->insert([
            'id' => (string) Str::uuid(),
            'gate_pass_id' => $gatePassId,
            'device_id' => $deviceId,
            'checkpoint' => $checkpoint,
            'result' => $result,
            'scanned_by' => null,
            'scanned_at' => $scannedAt,
        ]);
    }

    /**
     * @param  array<string, mixed>  $record
     * @param  array<string, float>|null  $match
     */
    private function dailyGateDuplicate(string $userId, string $direction, string $attendedOn): ?object
    {
        return DB::table('gate_events')
            ->where('user_id', $userId)
            ->where('attended_on', $attendedOn)
            ->where('direction', $direction)
            ->whereIn('status', ['ON_TIME', 'LATE', 'EARLY_LEAVE', 'NORMAL_LEAVE', 'PROVISIONAL'])
            ->orderByDesc('occurred_at')
            ->first();
    }

    /**
     * @return array{gate_event: object, user: array{id: string, name: string, role: string, classroom: ?string}, late_minutes: int}
     */
    private function duplicateRecord(object $event): array
    {
        $user = DB::table('users as u')
            ->leftJoin('student_profiles as sp', 'sp.user_id', '=', 'u.id')
            ->leftJoin('classrooms as c', 'c.id', '=', 'sp.classroom_id')
            ->where('u.id', $event->user_id)
            ->select('u.id', 'u.full_name', 'c.name as classroom')
            ->first();

        $role = DB::table('user_roles as ur')
            ->join('roles as r', 'r.id', '=', 'ur.role_id')
            ->where('ur.user_id', $event->user_id)
            ->value('r.name');

        $lateMinutes = (int) (DB::table('attendance_days')
            ->where('user_id', $event->user_id)
            ->where('attendance_date', $event->attended_on)
            ->value('late_minutes') ?? 0);

        return [
            'gate_event' => $event,
            'user' => [
                'id' => (string) $event->user_id,
                'name' => (string) ($user->full_name ?? 'Siswa'),
                'role' => (string) ($role ?? 'siswa'),
                'classroom' => $user->classroom ?? null,
            ],
            'late_minutes' => $lateMinutes,
        ];
    }

    private function kioskSuccessResponse(
        string $decision,
        array $record,
        int $processingMs,
        ?array $match,
    ): JsonResponse {
        $gateEvent = $record['gate_event'];
        $timezone = (string) (DB::table('school_settings')->where('id', 1)->value('timezone') ?: 'Asia/Jakarta');

        $payload = [
            'decision' => $decision,
            'processing_ms' => $processingMs,
            'gate_event_id' => $gateEvent->id,
            'user' => [
                'id' => $record['user']['id'],
                'name' => $record['user']['name'],
                'role' => $record['user']['role'],
                'classroom' => $record['user']['classroom'],
            ],
            'attendance' => [
                'gate_event_id' => $gateEvent->id,
                'direction' => $gateEvent->direction,
                'status' => $gateEvent->status,
                'late_minutes' => $record['late_minutes'],
                'recorded_at' => Carbon::parse($gateEvent->occurred_at)->setTimezone($timezone)->toIso8601String(),
            ],
            'tts_message' => self::GENERIC_TTS_MESSAGE,
        ];

        if ($match !== null) {
            $payload['match'] = $match;
        }

        return response()->json($payload)->header('Cache-Control', 'no-store');
    }

    private function extractFaceCropBytes(Request $request): ?string
    {
        if ($request->hasFile('face_crop')) {
            $file = $request->file('face_crop');
            if ($file === null || ! $file->isValid()) {
                return null;
            }
            $bytes = (string) file_get_contents($file->getRealPath());

            return ($bytes !== '' && strlen($bytes) <= self::MAX_FACE_CROP_BYTES) ? $bytes : null;
        }

        $base64 = $request->input('face_crop_base64') ?? $request->input('face_crop');

        return $this->decodeBase64Crop(is_string($base64) ? $base64 : null);
    }

    private function decodeBase64Crop(?string $encoded): ?string
    {
        if ($encoded === null || trim($encoded) === '') {
            return null;
        }

        $clean = trim($encoded);
        if (preg_match('/^data:image\/[a-zA-Z0-9.+-]+;base64,(.+)$/s', $clean, $matches)) {
            $clean = $matches[1];
        }

        $bytes = base64_decode($clean, true);
        if (! is_string($bytes) || $bytes === '' || strlen($bytes) > self::MAX_FACE_CROP_BYTES) {
            return null;
        }

        return $bytes;
    }

    private function parseTimestamp(?string $raw): ?Carbon
    {
        if ($raw === null || trim($raw) === '') {
            return now();
        }

        try {
            return Carbon::parse($raw);
        } catch (Throwable) {
            return null;
        }
    }

    private function elapsedMs(float $startedAt): int
    {
        return max(1, (int) round((microtime(true) - $startedAt) * 1000));
    }
}
