<?php

namespace App\Http\Controllers;

use App\Services\AuditLogger;
use App\Services\LicenseService;
use App\Support\ApiError;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

/**
 * School setup wizard & singleton school_settings configuration (F-01, 03 §2/§4.2).
 */
class SetupController extends Controller
{
    private const SETUP_COMPLETED_CACHE_KEY = 'tatap:setup:completed';

    public function __construct(
        private readonly LicenseService $licenseService,
    ) {}

    public function show(): JsonResponse
    {
        $row = DB::table('school_settings')->where('id', 1)->first();

        return response()->json([
            'data' => [
                'settings' => $this->formatSettings($row),
                'completed' => $this->isCompleted(),
                'license' => $this->licenseService->status(persistState: false),
            ],
        ])->header('Cache-Control', 'no-store');
    }

    public function update(Request $request): JsonResponse
    {
        $existing = DB::table('school_settings')->where('id', 1)->first();
        $isPartial = $request->isMethod('PATCH') && $existing !== null;

        $requiredIfNew = $existing === null ? 'required' : ($isPartial ? 'sometimes' : 'required');

        $validated = $request->validate([
            'npsn' => [$requiredIfNew, 'string', 'max:20'],
            'school_name' => [$requiredIfNew, 'string', 'max:150'],
            'address' => ['sometimes', 'nullable', 'string', 'max:1000'],
            'principal_name' => ['sometimes', 'nullable', 'string', 'max:100'],
            'principal_nip' => ['sometimes', 'nullable', 'string', 'max:30'],
            'logo_path' => ['sometimes', 'nullable', 'string', 'max:255'],
            'primary_color' => ['sometimes', 'string', 'max:10', 'regex:/^#[0-9A-Fa-f]{3,8}$/'],
            'timezone' => ['sometimes', 'string', 'max:40', 'timezone:all'],
            'gate_open_time' => ['sometimes', 'string', 'regex:/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/'],
            'late_after_time' => ['sometimes', 'string', 'regex:/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/'],
            'dismissal_time' => ['sometimes', 'string', 'regex:/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/'],
            'geofence_lat' => ['sometimes', 'nullable', 'numeric', 'between:-11,6'],
            'geofence_lng' => ['sometimes', 'nullable', 'numeric', 'between:95,141'],
            'geofence_radius_meters' => ['sometimes', 'integer', 'min:1', 'max:10000'],
            'face_match_threshold' => ['sometimes', 'numeric', 'between:0.100,0.999'],
            'face_match_margin' => ['sometimes', 'numeric', 'between:0.000,0.500'],
            'max_students' => ['sometimes', 'integer', 'min:1', 'max:50000'],
        ]);

        $gateOpen = $this->normalizeTime($validated['gate_open_time'] ?? $existing?->gate_open_time ?? '06:00');
        $lateAfter = $this->normalizeTime($validated['late_after_time'] ?? $existing?->late_after_time ?? '07:00');
        $dismissal = $this->normalizeTime($validated['dismissal_time'] ?? $existing?->dismissal_time ?? '15:00');

        if ($gateOpen >= $lateAfter || $lateAfter >= $dismissal) {
            return ApiError::response(
                'INVALID_GATE_SCHEDULE',
                'Urutan jam gerbang wajib memenuhi: jam buka < batas terlambat < jam pulang.',
                422,
            );
        }

        $now = now();
        $before = $existing !== null ? $this->formatSettings($existing) : null;

        $payload = [
            'npsn' => trim((string) ($validated['npsn'] ?? $existing->npsn)),
            'school_name' => trim((string) ($validated['school_name'] ?? $existing->school_name)),
            'address' => array_key_exists('address', $validated) ? $validated['address'] : $existing?->address,
            'principal_name' => array_key_exists('principal_name', $validated) ? $validated['principal_name'] : $existing?->principal_name,
            'principal_nip' => array_key_exists('principal_nip', $validated) ? $validated['principal_nip'] : $existing?->principal_nip,
            'logo_path' => array_key_exists('logo_path', $validated) ? $validated['logo_path'] : $existing?->logo_path,
            'primary_color' => $validated['primary_color'] ?? $existing?->primary_color ?? '#D9F99D',
            'timezone' => $validated['timezone'] ?? $existing?->timezone ?? 'Asia/Jakarta',
            'gate_open_time' => $gateOpen,
            'late_after_time' => $lateAfter,
            'dismissal_time' => $dismissal,
            'geofence_lat' => array_key_exists('geofence_lat', $validated) ? ($validated['geofence_lat'] !== null ? (float) $validated['geofence_lat'] : null) : $existing?->geofence_lat,
            'geofence_lng' => array_key_exists('geofence_lng', $validated) ? ($validated['geofence_lng'] !== null ? (float) $validated['geofence_lng'] : null) : $existing?->geofence_lng,
            'geofence_radius_meters' => (int) ($validated['geofence_radius_meters'] ?? $existing?->geofence_radius_meters ?? 100),
            'face_match_threshold' => number_format((float) ($validated['face_match_threshold'] ?? $existing?->face_match_threshold ?? 0.450), 3, '.', ''),
            'face_match_margin' => number_format((float) ($validated['face_match_margin'] ?? $existing?->face_match_margin ?? 0.060), 3, '.', ''),
            'max_students' => (int) ($validated['max_students'] ?? $existing?->max_students ?? 1000),
            'updated_at' => $now,
        ];

        if ($existing === null) {
            DB::table('school_settings')->insert(['id' => 1, 'created_at' => $now] + $payload);
        } else {
            DB::table('school_settings')->where('id', 1)->update($payload);
        }

        $updated = DB::table('school_settings')->where('id', 1)->first();
        $after = $this->formatSettings($updated);

        AuditLogger::record(
            actorId: $request->user()?->id,
            action: 'school_settings.updated',
            entityType: 'school_settings',
            entityId: '1',
            before: $before,
            after: $after,
            request: $request,
        );

        return response()->json([
            'data' => [
                'settings' => $after,
                'completed' => $this->isCompleted(),
                'license' => $this->licenseService->status(persistState: false),
            ],
        ])->header('Cache-Control', 'no-store');
    }

    public function complete(Request $request): JsonResponse
    {
        $settings = DB::table('school_settings')->where('id', 1)->first();

        if ($settings === null
            || trim((string) $settings->npsn) === ''
            || trim((string) $settings->school_name) === ''
            || empty($settings->gate_open_time)
            || empty($settings->late_after_time)
            || empty($settings->dismissal_time)) {
            return ApiError::response(
                'SETUP_INCOMPLETE',
                'Lengkapi NPSN, nama sekolah, dan jadwal gerbang sebelum menyelesaikan setup.',
                422,
            );
        }

        $completedAt = now()->toIso8601String();
        Cache::put(self::SETUP_COMPLETED_CACHE_KEY, $completedAt, now()->addYear());

        AuditLogger::record(
            actorId: $request->user()?->id,
            action: 'setup.completed',
            entityType: 'school_settings',
            entityId: '1',
            before: null,
            after: [
                'completed_at' => $completedAt,
                'npsn' => $settings->npsn,
                'school_name' => $settings->school_name,
            ],
            request: $request,
        );

        return response()->json([
            'data' => [
                'completed' => true,
                'completed_at' => $completedAt,
                'settings' => $this->formatSettings($settings),
            ],
        ])->header('Cache-Control', 'no-store');
    }

    private function isCompleted(): bool
    {
        $existsInAudit = DB::table('audit_logs')
            ->where('entity_type', 'school_settings')
            ->where('action', 'setup.completed')
            ->exists();

        if ($existsInAudit) {
            return true;
        }

        return Cache::has(self::SETUP_COMPLETED_CACHE_KEY)
            && DB::table('school_settings')->where('id', 1)->exists();
    }

    /**
     * @return array<string, mixed>
     */
    private function formatSettings(?object $row): array
    {
        if ($row === null) {
            return [
                'id' => 1,
                'npsn' => null,
                'school_name' => null,
                'address' => null,
                'principal_name' => null,
                'principal_nip' => null,
                'logo_path' => null,
                'primary_color' => '#D9F99D',
                'timezone' => 'Asia/Jakarta',
                'gate_open_time' => '06:00',
                'late_after_time' => '07:00',
                'dismissal_time' => '15:00',
                'geofence_lat' => null,
                'geofence_lng' => null,
                'geofence_radius_meters' => 100,
                'face_match_threshold' => 0.450,
                'face_match_margin' => 0.060,
                'max_students' => 1000,
            ];
        }

        return [
            'id' => (int) $row->id,
            'npsn' => $row->npsn,
            'school_name' => $row->school_name,
            'address' => $row->address,
            'principal_name' => $row->principal_name,
            'principal_nip' => $row->principal_nip,
            'logo_path' => $row->logo_path,
            'primary_color' => $row->primary_color,
            'timezone' => $row->timezone,
            'gate_open_time' => $this->normalizeTime((string) $row->gate_open_time),
            'late_after_time' => $this->normalizeTime((string) $row->late_after_time),
            'dismissal_time' => $this->normalizeTime((string) $row->dismissal_time),
            'geofence_lat' => $row->geofence_lat !== null ? (float) $row->geofence_lat : null,
            'geofence_lng' => $row->geofence_lng !== null ? (float) $row->geofence_lng : null,
            'geofence_radius_meters' => (int) $row->geofence_radius_meters,
            'face_match_threshold' => (float) $row->face_match_threshold,
            'face_match_margin' => (float) $row->face_match_margin,
            'max_students' => (int) $row->max_students,
        ];
    }

    private function normalizeTime(string $time): string
    {
        return preg_match('/^\d{2}:\d{2}/', $time) ? substr($time, 0, 5) : $time;
    }
}
