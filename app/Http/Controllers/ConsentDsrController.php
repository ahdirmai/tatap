<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Services\AuditLogger;
use App\Support\ApiError;
use App\Support\PortalSession;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

/**
 * F-09 Consents & Data Subject Requests (US-20, 03 §2/§2.2/§6, 12 §3 F-09).
 *
 * Serves both staff sessions (/api/v1/consents, /api/v1/dsr) and child-scoped
 * parent portal sessions (/api/v1/portal/consents, /api/v1/portal/dsr).
 */
class ConsentDsrController extends Controller
{
    /** @var list<string> */
    private const CONSENT_TYPES = ['BIOMETRIC', 'WA_NOTIFICATION', 'PHOTO_CAPTURE'];

    private const LEGAL_HOLD_MESSAGE = 'Permintaan penghapusan dicatat dan ditahan menunggu tinjauan hukum retensi data presensi dan log audit sekolah (D-01).';

    // =========================================================================
    // Staff Endpoints (/api/v1/consents, /api/v1/dsr)
    // =========================================================================

    /**
     * GET /api/v1/consents
     */
    public function indexConsents(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        if (! $user->hasPermission('consent.manage') && ! $user->hasPermission('consent.view')) {
            return ApiError::response('FORBIDDEN', 'Anda tidak memiliki izin untuk melihat data consent.', 403);
        }

        $scopedClassroomIds = $this->scopedClassroomIds($user);

        // If user_id filter is provided by a scoped role (wali_kelas), verify target is inside scope.
        $userIdFilter = $request->query('user_id');
        if (is_string($userIdFilter) && trim($userIdFilter) !== '') {
            if (! Str::isUuid($userIdFilter)) {
                return ApiError::response('VALIDATION_ERROR', 'Parameter user_id harus berupa UUID valid.', 422);
            }
            if ($scopedClassroomIds !== null && ! $this->studentInClassrooms($userIdFilter, $scopedClassroomIds)) {
                return ApiError::response('FORBIDDEN', 'Anda tidak memiliki akses ke consent pengguna ini.', 403);
            }
        }

        return $this->queryConsents($request, $scopedClassroomIds, is_string($userIdFilter) && $userIdFilter !== '' ? $userIdFilter : null);
    }

    /**
     * POST /api/v1/consents
     */
    public function mutateConsent(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();

        $data = $request->validate([
            'user_id' => ['required', 'uuid'],
            'type' => ['required', 'string', Rule::in(self::CONSENT_TYPES)],
            'action' => ['required', 'string'],
            'document_path' => ['nullable', 'string', 'max:255'],
            'reason' => ['nullable', 'string', 'max:255'],
        ]);

        return $this->applyConsentMutation($request, $actor, $data['user_id'], $data['type'], $data['action'], $data['document_path'] ?? null, $data['reason'] ?? null);
    }

    /**
     * GET /api/v1/dsr
     */
    public function indexDsr(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        if (! $user->hasPermission('consent.manage') && ! $user->hasPermission('consent.view')) {
            return ApiError::response('FORBIDDEN', 'Anda tidak memiliki izin untuk melihat permintaan subjek data.', 403);
        }

        $scopedClassroomIds = $this->scopedClassroomIds($user);
        $studentIdFilter = $request->query('student_id');
        if (is_string($studentIdFilter) && trim($studentIdFilter) !== '') {
            if (! Str::isUuid($studentIdFilter)) {
                return ApiError::response('VALIDATION_ERROR', 'Parameter student_id harus berupa UUID valid.', 422);
            }
            if ($scopedClassroomIds !== null && ! $this->studentInClassrooms($studentIdFilter, $scopedClassroomIds)) {
                return ApiError::response('FORBIDDEN', 'Anda tidak memiliki akses ke DSR siswa ini.', 403);
            }
        }

        return $this->queryDsr($request, $scopedClassroomIds, is_string($studentIdFilter) && $studentIdFilter !== '' ? $studentIdFilter : null);
    }

    /**
     * POST /api/v1/dsr
     */
    public function storeDsr(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();

        $data = $request->validate([
            'student_id' => ['required', 'uuid'],
            'request_type' => ['required', 'string'],
            'note' => ['nullable', 'string', 'max:1000'],
            'revoke_biometric' => ['sometimes', 'boolean'],
        ]);

        return $this->processDsr(
            $request,
            $actor,
            $data['student_id'],
            $data['request_type'],
            $data['note'] ?? null,
            array_key_exists('revoke_biometric', $data) ? (bool) $data['revoke_biometric'] : true,
        );
    }

    // =========================================================================
    // Parent Portal Endpoints (/api/v1/portal/consents, /api/v1/portal/dsr)
    // Strictly bound to session child (03 §2.2, 11 §3).
    // =========================================================================

    /**
     * GET /api/v1/portal/consents
     */
    public function portalIndexConsents(Request $request): JsonResponse
    {
        $boundStudentId = (string) $request->session()->get(PortalSession::STUDENT_ID);

        // Client-supplied user_id is ignored; portal session student_id is the sole authority.
        return $this->queryConsents($request, null, $boundStudentId);
    }

    /**
     * POST /api/v1/portal/consents
     */
    public function portalMutateConsent(Request $request): JsonResponse
    {
        /** @var User $parent */
        $parent = $request->user();
        $boundStudentId = (string) $request->session()->get(PortalSession::STUDENT_ID);

        $suppliedUserId = $request->input('user_id') ?? $request->input('student_id');
        if ($suppliedUserId !== null && (string) $suppliedUserId !== '' && (string) $suppliedUserId !== $boundStudentId) {
            return ApiError::response('FORBIDDEN', 'Akses portal hanya berlaku untuk anak pada sesi ini.', 403);
        }

        $data = $request->validate([
            'type' => ['required', 'string', Rule::in(self::CONSENT_TYPES)],
            'action' => ['required', 'string'],
            'document_path' => ['nullable', 'string', 'max:255'],
            'reason' => ['nullable', 'string', 'max:255'],
        ]);

        return $this->applyConsentMutation($request, $parent, $boundStudentId, $data['type'], $data['action'], $data['document_path'] ?? null, $data['reason'] ?? null);
    }

    /**
     * GET /api/v1/portal/dsr
     */
    public function portalIndexDsr(Request $request): JsonResponse
    {
        $boundStudentId = (string) $request->session()->get(PortalSession::STUDENT_ID);

        return $this->queryDsr($request, null, $boundStudentId);
    }

    /**
     * POST /api/v1/portal/dsr
     */
    public function portalStoreDsr(Request $request): JsonResponse
    {
        /** @var User $parent */
        $parent = $request->user();
        $boundStudentId = (string) $request->session()->get(PortalSession::STUDENT_ID);

        $suppliedStudentId = $request->input('student_id') ?? $request->input('user_id');
        if ($suppliedStudentId !== null && (string) $suppliedStudentId !== '' && (string) $suppliedStudentId !== $boundStudentId) {
            return ApiError::response('FORBIDDEN', 'Akses portal hanya berlaku untuk anak pada sesi ini.', 403);
        }

        $data = $request->validate([
            'request_type' => ['required', 'string'],
            'note' => ['nullable', 'string', 'max:1000'],
            'revoke_biometric' => ['sometimes', 'boolean'],
        ]);

        return $this->processDsr(
            $request,
            $parent,
            $boundStudentId,
            $data['request_type'],
            $data['note'] ?? null,
            array_key_exists('revoke_biometric', $data) ? (bool) $data['revoke_biometric'] : true,
        );
    }

    // =========================================================================
    // Core Consent & DSR Operations
    // =========================================================================

    /**
     * @param  list<int>|null  $scopedClassroomIds
     */
    private function queryConsents(Request $request, ?array $scopedClassroomIds, ?string $forcedUserId): JsonResponse
    {
        $page = max(1, (int) $request->query('page', 1));
        $perPage = max(1, min(100, (int) $request->query('per_page', 50)));

        $query = DB::table('consents as c')
            ->join('users as u', 'u.id', '=', 'c.user_id')
            ->join('users as gb', 'gb.id', '=', 'c.granted_by')
            ->leftJoin('student_profiles as sp', 'sp.user_id', '=', 'u.id');

        if ($forcedUserId !== null) {
            $query->where('c.user_id', $forcedUserId);
        } elseif ($scopedClassroomIds !== null) {
            if ($scopedClassroomIds === []) {
                $query->whereRaw('1 = 0');
            } else {
                $query->whereIn('sp.classroom_id', $scopedClassroomIds);
            }
        }

        $typeFilter = strtoupper(trim((string) $request->query('type', '')));
        if ($typeFilter !== '' && in_array($typeFilter, self::CONSENT_TYPES, true)) {
            $query->where('c.type', $typeFilter);
        }

        $statusFilter = strtolower(trim((string) $request->query('status', '')));
        if ($statusFilter === 'active') {
            $query->whereNull('c.revoked_at');
        } elseif ($statusFilter === 'revoked') {
            $query->whereNotNull('c.revoked_at');
        }

        $total = (clone $query)->count('c.id');
        $rows = $query
            ->select([
                'c.id',
                'c.user_id',
                'u.identity_number',
                'u.full_name',
                'c.type',
                'c.granted_by',
                'gb.full_name as granted_by_name',
                'c.granted_at',
                'c.revoked_at',
                'c.document_path',
            ])
            ->orderByDesc('c.granted_at')
            ->forPage($page, $perPage)
            ->get();

        $items = $rows->map(static fn ($r): array => [
            'id' => $r->id,
            'user_id' => $r->user_id,
            'identity_number' => $r->identity_number,
            'full_name' => $r->full_name,
            'type' => $r->type,
            'is_active' => $r->revoked_at === null,
            'granted_by' => $r->granted_by,
            'granted_by_name' => $r->granted_by_name,
            'granted_at' => $r->granted_at,
            'revoked_at' => $r->revoked_at,
            'document_path' => $r->document_path,
        ])->all();

        return $this->jsonResponse([
            'data' => $items,
            'meta' => [
                'page' => $page,
                'per_page' => $perPage,
                'total' => $total,
                'last_page' => max(1, (int) ceil($total / $perPage)),
            ],
        ]);
    }

    private function applyConsentMutation(
        Request $request,
        User $actor,
        string $userId,
        string $type,
        string $rawAction,
        ?string $documentPath,
        ?string $reason,
    ): JsonResponse {
        $action = strtolower(trim($rawAction));
        if (! in_array($action, ['grant', 'revoke'], true)) {
            return ApiError::response('VALIDATION_ERROR', 'Aksi consent harus grant atau revoke.', 422);
        }

        $targetUser = DB::table('users')
            ->where('id', $userId)
            ->whereNull('deleted_at')
            ->first(['id', 'identity_number', 'full_name', 'is_active']);

        if ($targetUser === null) {
            return ApiError::response('USER_NOT_FOUND', 'Pengguna tidak ditemukan.', 404);
        }

        $now = now();

        if ($action === 'grant') {
            $existing = DB::table('consents')
                ->where('user_id', $userId)
                ->where('type', $type)
                ->whereNull('revoked_at')
                ->first();

            if ($existing !== null) {
                if ($documentPath !== null && $documentPath !== $existing->document_path) {
                    DB::table('consents')->where('id', $existing->id)->update(['document_path' => $documentPath]);
                }

                return $this->jsonResponse([
                    'data' => [
                        'id' => $existing->id,
                        'user_id' => $userId,
                        'type' => $type,
                        'action' => 'grant',
                        'is_active' => true,
                        'granted_by' => $existing->granted_by,
                        'granted_at' => $existing->granted_at,
                        'revoked_at' => null,
                        'document_path' => $documentPath ?? $existing->document_path,
                    ],
                ], 200);
            }

            $consentId = (string) Str::uuid();

            DB::transaction(function () use ($consentId, $userId, $type, $actor, $now, $documentPath, $reason, $request): void {
                DB::table('consents')->insert([
                    'id' => $consentId,
                    'user_id' => $userId,
                    'type' => $type,
                    'granted_by' => $actor->id,
                    'granted_at' => $now,
                    'revoked_at' => null,
                    'document_path' => $documentPath,
                ]);

                AuditLogger::record(
                    $actor->id,
                    'consent.granted',
                    'consent',
                    $consentId,
                    null,
                    [
                        'user_id' => $userId,
                        'type' => $type,
                        'document_path' => $documentPath,
                        'reason' => $reason,
                    ],
                    $request,
                );
            });

            return $this->jsonResponse([
                'data' => [
                    'id' => $consentId,
                    'user_id' => $userId,
                    'type' => $type,
                    'action' => 'grant',
                    'is_active' => true,
                    'granted_by' => $actor->id,
                    'granted_at' => $now->toIso8601String(),
                    'revoked_at' => null,
                    'document_path' => $documentPath,
                ],
            ], 201);
        }

        // action === 'revoke'
        $revokedConsentId = null;
        $deactivatedEmbeddings = 0;

        DB::transaction(function () use (
            $userId,
            $type,
            $actor,
            $now,
            $reason,
            $request,
            &$revokedConsentId,
            &$deactivatedEmbeddings,
        ): void {
            $activeConsent = DB::table('consents')
                ->where('user_id', $userId)
                ->where('type', $type)
                ->whereNull('revoked_at')
                ->lockForUpdate()
                ->first();

            if ($activeConsent !== null) {
                $revokedConsentId = $activeConsent->id;
                DB::table('consents')
                    ->where('id', $activeConsent->id)
                    ->update(['revoked_at' => $now]);
            }

            // CRITICAL (01 AC-20.2, 03 §6): revoking BIOMETRIC consent immediately deactivates
            // ALL active face_embeddings for the user inside the same transaction.
            if ($type === 'BIOMETRIC') {
                $deactivatedEmbeddings = DB::table('face_embeddings')
                    ->where('user_id', $userId)
                    ->where('is_active', true)
                    ->update(['is_active' => false]);
            }

            AuditLogger::record(
                $actor->id,
                'consent.revoked',
                'consent',
                $revokedConsentId ?? $userId,
                ['user_id' => $userId, 'type' => $type, 'is_active' => $activeConsent !== null],
                [
                    'user_id' => $userId,
                    'type' => $type,
                    'revoked_at' => $now->toIso8601String(),
                    'deactivated_embeddings_count' => $deactivatedEmbeddings,
                    'reason' => $reason,
                ],
                $request,
            );
        });

        return $this->jsonResponse([
            'data' => [
                'id' => $revokedConsentId,
                'user_id' => $userId,
                'type' => $type,
                'action' => 'revoke',
                'is_active' => false,
                'revoked_at' => $now->toIso8601String(),
                'deactivated_embeddings_count' => $deactivatedEmbeddings,
            ],
        ]);
    }

    /**
     * @param  list<int>|null  $scopedClassroomIds
     */
    private function queryDsr(Request $request, ?array $scopedClassroomIds, ?string $forcedStudentId): JsonResponse
    {
        $page = max(1, (int) $request->query('page', 1));
        $perPage = max(1, min(100, (int) $request->query('per_page', 50)));

        $query = DB::table('data_subject_requests as dsr')
            ->join('users as stu', 'stu.id', '=', 'dsr.student_id')
            ->join('users as req', 'req.id', '=', 'dsr.requested_by')
            ->leftJoin('student_profiles as sp', 'sp.user_id', '=', 'stu.id');

        if ($forcedStudentId !== null) {
            $query->where('dsr.student_id', $forcedStudentId);
        } elseif ($scopedClassroomIds !== null) {
            if ($scopedClassroomIds === []) {
                $query->whereRaw('1 = 0');
            } else {
                $query->whereIn('sp.classroom_id', $scopedClassroomIds);
            }
        }

        $typeFilter = strtoupper(trim((string) $request->query('request_type', '')));
        if (in_array($typeFilter, ['EXPORT', 'DELETE'], true)) {
            $query->where('dsr.request_type', $typeFilter);
        }

        $statusFilter = strtoupper(trim((string) $request->query('status', '')));
        if (in_array($statusFilter, ['RECEIVED', 'IN_REVIEW', 'COMPLETED', 'REJECTED'], true)) {
            $query->where('dsr.status', $statusFilter);
        }

        $total = (clone $query)->count('dsr.id');
        $rows = $query
            ->select([
                'dsr.id',
                'dsr.student_id',
                'stu.identity_number as student_identity',
                'stu.full_name as student_name',
                'dsr.requested_by',
                'req.full_name as requested_by_name',
                'dsr.request_type',
                'dsr.status',
                'dsr.note',
                'dsr.verified_at',
                'dsr.completed_at',
                'dsr.created_at',
            ])
            ->orderByDesc('dsr.created_at')
            ->forPage($page, $perPage)
            ->get();

        $items = $rows->map(static fn ($r): array => [
            'id' => $r->id,
            'student_id' => $r->student_id,
            'student_identity' => $r->student_identity,
            'student_name' => $r->student_name,
            'requested_by' => $r->requested_by,
            'requested_by_name' => $r->requested_by_name,
            'request_type' => $r->request_type,
            'status' => $r->status,
            'note' => $r->note,
            'verified_at' => $r->verified_at,
            'completed_at' => $r->completed_at,
            'created_at' => $r->created_at,
        ])->all();

        return $this->jsonResponse([
            'data' => $items,
            'meta' => [
                'page' => $page,
                'per_page' => $perPage,
                'total' => $total,
                'last_page' => max(1, (int) ceil($total / $perPage)),
            ],
        ]);
    }

    private function processDsr(
        Request $request,
        User $actor,
        string $studentId,
        string $rawRequestType,
        ?string $note,
        bool $revokeBiometric,
    ): JsonResponse {
        $requestType = strtoupper(trim($rawRequestType));
        if (! in_array($requestType, ['EXPORT', 'DELETE'], true)) {
            return ApiError::response('VALIDATION_ERROR', 'Tipe permintaan subjek data harus EXPORT atau DELETE.', 422);
        }

        $student = DB::table('users as u')
            ->join('user_roles as ur', 'ur.user_id', '=', 'u.id')
            ->join('roles as r', 'r.id', '=', 'ur.role_id')
            ->leftJoin('student_profiles as sp', 'sp.user_id', '=', 'u.id')
            ->leftJoin('classrooms as c', 'c.id', '=', 'sp.classroom_id')
            ->where('u.id', $studentId)
            ->where('r.name', 'siswa')
            ->whereNull('u.deleted_at')
            ->select([
                'u.id', 'u.identity_number', 'u.full_name', 'u.phone_wa', 'u.is_active', 'u.created_at',
                'sp.classroom_id', 'sp.discipline_points', 'c.name as classroom_name', 'c.grade_level',
            ])
            ->first();

        if ($student === null) {
            return ApiError::response('STUDENT_NOT_FOUND', 'Data siswa tidak ditemukan.', 404);
        }

        $now = now();
        $dsrId = (string) Str::uuid();

        if ($requestType === 'EXPORT') {
            $bundle = $this->buildExportBundle($student);

            DB::transaction(function () use ($dsrId, $studentId, $actor, $note, $now, $request): void {
                DB::table('data_subject_requests')->insert([
                    'id' => $dsrId,
                    'student_id' => $studentId,
                    'requested_by' => $actor->id,
                    'request_type' => 'EXPORT',
                    'status' => 'COMPLETED',
                    'note' => $note,
                    'verified_at' => $now,
                    'completed_at' => $now,
                    'created_at' => $now,
                ]);

                AuditLogger::record(
                    $actor->id,
                    'dsr.export.completed',
                    'data_subject_request',
                    $dsrId,
                    null,
                    ['student_id' => $studentId, 'request_type' => 'EXPORT', 'status' => 'COMPLETED'],
                    $request,
                );
            });

            return $this->jsonResponse([
                'data' => [
                    'request' => [
                        'id' => $dsrId,
                        'student_id' => $studentId,
                        'requested_by' => $actor->id,
                        'request_type' => 'EXPORT',
                        'status' => 'COMPLETED',
                        'note' => $note,
                        'verified_at' => $now->toIso8601String(),
                        'completed_at' => $now->toIso8601String(),
                        'created_at' => $now->toIso8601String(),
                    ],
                    'export_bundle' => $bundle,
                ],
            ], 201);
        }

        // DELETE: D-01 legal pause — record RECEIVED, NEVER delete attendance/gate/audit history;
        // optionally revoke BIOMETRIC consent and deactivate face_embeddings immediately.
        $combinedNote = ($note !== null && trim($note) !== '')
            ? trim($note).' | '.self::LEGAL_HOLD_MESSAGE
            : self::LEGAL_HOLD_MESSAGE;

        $biometricRevoked = false;
        $deactivatedEmbeddings = 0;

        DB::transaction(function () use (
            $dsrId,
            $studentId,
            $actor,
            $combinedNote,
            $revokeBiometric,
            $now,
            $request,
            &$biometricRevoked,
            &$deactivatedEmbeddings,
        ): void {
            DB::table('data_subject_requests')->insert([
                'id' => $dsrId,
                'student_id' => $studentId,
                'requested_by' => $actor->id,
                'request_type' => 'DELETE',
                'status' => 'RECEIVED',
                'note' => $combinedNote,
                'verified_at' => $now,
                'completed_at' => null,
                'created_at' => $now,
            ]);

            if ($revokeBiometric) {
                $revokedCount = DB::table('consents')
                    ->where('user_id', $studentId)
                    ->where('type', 'BIOMETRIC')
                    ->whereNull('revoked_at')
                    ->update(['revoked_at' => $now]);

                $biometricRevoked = $revokedCount > 0;

                $deactivatedEmbeddings = DB::table('face_embeddings')
                    ->where('user_id', $studentId)
                    ->where('is_active', true)
                    ->update(['is_active' => false]);
            }

            AuditLogger::record(
                $actor->id,
                'dsr.delete.received',
                'data_subject_request',
                $dsrId,
                null,
                [
                    'student_id' => $studentId,
                    'request_type' => 'DELETE',
                    'status' => 'RECEIVED',
                    'legal_hold' => true,
                    'biometric_revoked' => $biometricRevoked,
                    'deactivated_embeddings_count' => $deactivatedEmbeddings,
                ],
                $request,
            );
        });

        return $this->jsonResponse([
            'data' => [
                'request' => [
                    'id' => $dsrId,
                    'student_id' => $studentId,
                    'requested_by' => $actor->id,
                    'request_type' => 'DELETE',
                    'status' => 'RECEIVED',
                    'note' => $combinedNote,
                    'verified_at' => $now->toIso8601String(),
                    'completed_at' => null,
                    'created_at' => $now->toIso8601String(),
                ],
                'legal_hold' => true,
                'biometric_revoked' => $biometricRevoked,
                'deactivated_embeddings_count' => $deactivatedEmbeddings,
            ],
        ], 201);
    }

    /**
     * @return array<string, mixed>
     */
    private function buildExportBundle(object $student): array
    {
        $studentId = $student->id;

        $guardians = DB::table('student_guardians as sg')
            ->join('users as gu', 'gu.id', '=', 'sg.guardian_user_id')
            ->where('sg.student_id', $studentId)
            ->get(['gu.full_name', 'gu.phone_wa', 'sg.relation', 'sg.is_primary'])
            ->map(static fn ($g): array => [
                'full_name' => $g->full_name,
                'phone_wa' => $g->phone_wa,
                'relation' => $g->relation,
                'is_primary' => (bool) $g->is_primary,
            ])
            ->all();

        $attendanceDays = DB::table('attendance_days')
            ->where('user_id', $studentId)
            ->orderByDesc('attendance_date')
            ->get(['attendance_date', 'day_status', 'departure_status', 'first_in_at', 'last_out_at', 'late_minutes', 'late_reason']);

        $statusBreakdown = [];
        foreach ($attendanceDays as $day) {
            $statusBreakdown[$day->day_status] = ($statusBreakdown[$day->day_status] ?? 0) + 1;
        }

        $gateEvents = DB::table('gate_events')
            ->where('user_id', $studentId)
            ->orderByDesc('occurred_at')
            ->get(['direction', 'method', 'status', 'attended_on', 'occurred_at', 'synced_offline'])
            ->map(static fn ($e): array => [
                'direction' => $e->direction,
                'method' => $e->method,
                'status' => $e->status,
                'attended_on' => $e->attended_on,
                'occurred_at' => $e->occurred_at,
                'synced_offline' => (bool) $e->synced_offline,
            ])
            ->all();

        $consents = DB::table('consents')
            ->where('user_id', $studentId)
            ->orderByDesc('granted_at')
            ->get(['type', 'granted_at', 'revoked_at', 'document_path'])
            ->map(static fn ($c): array => [
                'type' => $c->type,
                'is_active' => $c->revoked_at === null,
                'granted_at' => $c->granted_at,
                'revoked_at' => $c->revoked_at,
                'document_path' => $c->document_path,
            ])
            ->all();

        $leaveRequests = DB::table('leave_requests')
            ->where('student_id', $studentId)
            ->orderByDesc('created_at')
            ->get(['leave_type', 'start_date', 'end_date', 'reason', 'status', 'created_at'])
            ->map(static fn ($l): array => [
                'leave_type' => $l->leave_type,
                'start_date' => $l->start_date,
                'end_date' => $l->end_date,
                'reason' => $l->reason,
                'status' => $l->status,
                'created_at' => $l->created_at,
            ])
            ->all();

        $violations = DB::table('violations as v')
            ->join('violation_types as vt', 'vt.id', '=', 'v.violation_type_id')
            ->where('v.student_id', $studentId)
            ->whereNull('v.voided_at')
            ->orderByDesc('v.occurred_at')
            ->get(['vt.code', 'vt.name', 'v.points', 'v.source_type', 'v.occurred_at', 'v.note'])
            ->map(static fn ($v): array => [
                'code' => $v->code,
                'name' => $v->name,
                'points' => (int) $v->points,
                'source_type' => $v->source_type,
                'occurred_at' => $v->occurred_at,
                'note' => $v->note,
            ])
            ->all();

        return [
            'exported_at' => now()->toIso8601String(),
            'profile' => [
                'id' => $student->id,
                'identity_number' => $student->identity_number,
                'full_name' => $student->full_name,
                'phone_wa' => $student->phone_wa,
                'is_active' => (bool) $student->is_active,
                'classroom_id' => $student->classroom_id !== null ? (int) $student->classroom_id : null,
                'classroom_name' => $student->classroom_name,
                'grade_level' => $student->grade_level,
                'discipline_points' => (int) ($student->discipline_points ?? 0),
                'guardians' => $guardians,
            ],
            'attendance_summary' => [
                'total_days' => $attendanceDays->count(),
                'by_status' => $statusBreakdown,
                'days' => $attendanceDays->map(static fn ($d): array => [
                    'attendance_date' => $d->attendance_date,
                    'day_status' => $d->day_status,
                    'departure_status' => $d->departure_status,
                    'first_in_at' => $d->first_in_at,
                    'last_out_at' => $d->last_out_at,
                    'late_minutes' => (int) $d->late_minutes,
                    'late_reason' => $d->late_reason,
                ])->all(),
            ],
            'gate_events' => $gateEvents,
            'consents' => $consents,
            'leave_requests' => $leaveRequests,
            'violations' => $violations,
        ];
    }

    /**
     * @return list<int>|null
     */
    private function scopedClassroomIds(User $user): ?array
    {
        if ($user->hasPermission('consent.manage') || $user->hasRole('kepala_sekolah')) {
            return null;
        }

        $ids = [];
        if ($user->hasRole('wali_kelas')) {
            $homerooms = DB::table('classrooms')
                ->where('homeroom_teacher_id', $user->id)
                ->pluck('id')
                ->map(static fn ($v): int => (int) $v)
                ->all();
            $ids = array_merge($ids, $homerooms);

            $teaching = DB::table('subject_schedules')
                ->where('teacher_id', $user->id)
                ->where('is_active', true)
                ->distinct()
                ->pluck('classroom_id')
                ->map(static fn ($v): int => (int) $v)
                ->all();
            $ids = array_merge($ids, $teaching);
        }

        return array_values(array_unique($ids));
    }

    /**
     * @param  list<int>  $classroomIds
     */
    private function studentInClassrooms(string $studentId, array $classroomIds): bool
    {
        if ($classroomIds === []) {
            return false;
        }

        return DB::table('student_profiles')
            ->where('user_id', $studentId)
            ->whereIn('classroom_id', $classroomIds)
            ->exists();
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    private function jsonResponse(array $payload, int $status = 200): JsonResponse
    {
        return response()
            ->json($payload, $status)
            ->header('Cache-Control', 'no-store');
    }
}
