<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Services\AuditLogger;
use App\Support\ApiError;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

/**
 * F-03 Data Master CRUD, row-level scoping, Data Health diagnostics, and safe bulk actions.
 *
 * Contract: 03 §2/§2.1/§4.2, 10 §3.2.1, 11 §3, 12 §3.
 * Hard-delete and cross-record account merge are strictly forbidden (09 §2, 10 §3.2.1 H).
 */
class DataMasterController extends Controller
{
    /** @var list<string> */
    private const STAFF_ROLES = [
        'wali_kelas',
        'guru_mapel',
        'guru_piket',
        'guru_bk',
        'kepala_sekolah',
        'operator_tu',
        'satpam',
    ];

    /** @var array<string, string> */
    private const ENTITY_MAP = [
        'students' => 'students',
        'siswa' => 'students',
        'teachers' => 'teachers',
        'guru' => 'teachers',
        'classrooms' => 'classrooms',
        'rombel' => 'classrooms',
        'subjects' => 'subjects',
        'mapel' => 'subjects',
        'schedules' => 'schedules',
        'jadwal' => 'schedules',
        'guardians' => 'guardians',
        'orang_tua' => 'guardians',
        'orang-tua' => 'guardians',
        'wali' => 'guardians',
        'academic_years' => 'academic_years',
        'academic-years' => 'academic_years',
        'tahun_ajaran' => 'academic_years',
        'tahun-ajaran' => 'academic_years',
        'semesters' => 'semesters',
        'semester' => 'semesters',
        'violation_types' => 'violation_types',
        'violation-types' => 'violation_types',
        'tata_tertib' => 'violation_types',
        'tata-tertib' => 'violation_types',
        'documents_templates' => 'documents_templates',
        'documents-templates' => 'documents_templates',
        'dokumen_template' => 'documents_templates',
        'dokumen-template' => 'documents_templates',
    ];

    /** @var list<string> */
    private const FORBIDDEN_ACTIONS = [
        'merge',
        'hard_delete',
        'hard-delete',
        'delete',
        'destroy',
        'transfer_relations',
        'reset_account',
    ];

    /**
     * GET /api/v1/master/health
     */
    public function health(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        if (! $this->canReadMaster($user)) {
            return ApiError::response('FORBIDDEN', 'Anda tidak memiliki izin untuk melihat kesehatan data master.', 403);
        }

        $scopedClassroomIds = $this->scopedClassroomIds($user);
        $academicYearId = $request->query('academic_year_id');
        $academicYearFilter = is_numeric($academicYearId) ? (int) $academicYearId : null;

        // Base active students query (respecting row-level scope).
        $studentBase = DB::table('users as u')
            ->join('user_roles as ur', 'ur.user_id', '=', 'u.id')
            ->join('roles as r', 'r.id', '=', 'ur.role_id')
            ->leftJoin('student_profiles as sp', 'sp.user_id', '=', 'u.id')
            ->where('r.name', 'siswa')
            ->where('u.is_active', true)
            ->whereNull('u.deleted_at');

        if ($scopedClassroomIds !== null) {
            if ($scopedClassroomIds === []) {
                $studentBase->whereRaw('1 = 0');
            } else {
                $studentBase->whereIn('sp.classroom_id', $scopedClassroomIds);
            }
        }

        $totalActiveStudents = (clone $studentBase)->count('u.id');

        $studentsWithoutClassroom = (clone $studentBase)
            ->whereNull('sp.classroom_id')
            ->count('u.id');

        $studentsWithoutGuardian = (clone $studentBase)
            ->whereNotExists(function ($q): void {
                $q->select(DB::raw(1))
                    ->from('student_guardians as sg')
                    ->join('users as gu', 'gu.id', '=', 'sg.guardian_user_id')
                    ->whereColumn('sg.student_id', 'u.id')
                    ->where('gu.is_active', true)
                    ->whereNull('gu.deleted_at')
                    ->whereNotNull('gu.phone_wa')
                    ->whereRaw("BTRIM(gu.phone_wa) <> ''");
            })
            ->count('u.id');

        // Duplicate suspects: active users sharing normalized full_name within the same role
        // OR sharing non-empty phone_wa with distinct identity_number.
        $duplicateSuspects = $this->countDuplicateSuspects($scopedClassroomIds);

        // Classrooms without homeroom teacher.
        $classroomBase = DB::table('classrooms as c');
        if ($academicYearFilter !== null) {
            $classroomBase->where('c.academic_year_id', $academicYearFilter);
        }
        if ($scopedClassroomIds !== null) {
            if ($scopedClassroomIds === []) {
                $classroomBase->whereRaw('1 = 0');
            } else {
                $classroomBase->whereIn('c.id', $scopedClassroomIds);
            }
        }
        $classroomsWithoutHomeroom = (clone $classroomBase)
            ->whereNull('c.homeroom_teacher_id')
            ->count();

        // Schedules missing room or with inactive/deleted teacher.
        $scheduleBase = DB::table('subject_schedules as ss')
            ->leftJoin('users as t', 't.id', '=', 'ss.teacher_id')
            ->where('ss.is_active', true);

        if ($scopedClassroomIds !== null) {
            if ($scopedClassroomIds === []) {
                $scheduleBase->where('ss.teacher_id', $user->id);
            } else {
                $scheduleBase->where(function ($q) use ($scopedClassroomIds, $user): void {
                    $q->whereIn('ss.classroom_id', $scopedClassroomIds)
                        ->orWhere('ss.teacher_id', $user->id);
                });
            }
        }

        $schedulesMissingRoomOrTeacher = (clone $scheduleBase)
            ->where(function ($q): void {
                $q->whereNull('ss.room')
                    ->orWhereRaw("BTRIM(ss.room) = ''")
                    ->orWhereNull('t.id')
                    ->orWhere('t.is_active', false)
                    ->orWhereNotNull('t.deleted_at');
            })
            ->count('ss.id');

        // Active guru_mapel teachers without any active schedule.
        $teachersWithoutSchedule = DB::table('users as u')
            ->join('user_roles as ur', 'ur.user_id', '=', 'u.id')
            ->join('roles as r', 'r.id', '=', 'ur.role_id')
            ->where('r.name', 'guru_mapel')
            ->where('u.is_active', true)
            ->whereNull('u.deleted_at')
            ->whereNotExists(function ($q): void {
                $q->select(DB::raw(1))
                    ->from('subject_schedules as ss')
                    ->whereColumn('ss.teacher_id', 'u.id')
                    ->where('ss.is_active', true);
            })
            ->count('u.id');

        $payload = [
            'total_active_students' => $totalActiveStudents,
            'students_without_classroom' => $studentsWithoutClassroom,
            'students_without_guardian' => $studentsWithoutGuardian,
            'duplicate_suspects' => $duplicateSuspects,
            'classrooms_without_homeroom_teacher' => $classroomsWithoutHomeroom,
            'schedules_missing_room_or_teacher' => $schedulesMissingRoomOrTeacher,
            'teachers_without_schedule' => $teachersWithoutSchedule,
        ];

        $chips = [];
        if ($duplicateSuspects > 0) {
            $chips[] = ['id' => 'duplicate_suspects', 'label' => 'Potensi duplikat', 'count' => $duplicateSuspects];
        }
        if ($studentsWithoutClassroom > 0) {
            $chips[] = ['id' => 'students_without_classroom', 'label' => 'Tanpa rombel', 'count' => $studentsWithoutClassroom];
        }
        if ($studentsWithoutGuardian > 0) {
            $chips[] = ['id' => 'students_without_guardian', 'label' => 'Tanpa wali/WA', 'count' => $studentsWithoutGuardian];
        }
        if ($classroomsWithoutHomeroom > 0) {
            $chips[] = ['id' => 'classrooms_without_homeroom_teacher', 'label' => 'Rombel tanpa wali kelas', 'count' => $classroomsWithoutHomeroom];
        }
        if ($schedulesMissingRoomOrTeacher > 0) {
            $chips[] = ['id' => 'schedules_missing_room_or_teacher', 'label' => 'Jadwal tanpa ruang/guru', 'count' => $schedulesMissingRoomOrTeacher];
        }
        if ($teachersWithoutSchedule > 0) {
            $chips[] = ['id' => 'teachers_without_schedule', 'label' => 'Guru tanpa jadwal', 'count' => $teachersWithoutSchedule];
        }

        // Gate consent diagnostics strictly by consent.view / consent.manage (10 §3.2.1 D).
        if ($this->canViewConsent($user)) {
            $studentsWithoutConsent = (clone $studentBase)
                ->whereNotExists(function ($q): void {
                    $q->select(DB::raw(1))
                        ->from('consents as co')
                        ->whereColumn('co.user_id', 'u.id')
                        ->where('co.type', 'BIOMETRIC')
                        ->whereNull('co.revoked_at');
                })
                ->count('u.id');

            $payload['students_without_biometric_consent'] = $studentsWithoutConsent;

            if ($studentsWithoutConsent > 0) {
                $chips[] = ['id' => 'students_without_biometric_consent', 'label' => 'Consent belum', 'count' => $studentsWithoutConsent];
            }
        }

        // Gate biometric enrollment diagnostics strictly by enrollment.view / enrollment.manage (10 §3.2.1 D).
        if ($this->canViewEnrollment($user)) {
            $studentsWithoutEnrollment = (clone $studentBase)
                ->whereNotExists(function ($q): void {
                    $q->select(DB::raw(1))
                        ->from('face_embeddings as fe')
                        ->whereColumn('fe.user_id', 'u.id')
                        ->where('fe.is_active', true);
                })
                ->count('u.id');

            $enrolledStudents = max(0, $totalActiveStudents - $studentsWithoutEnrollment);
            $coveragePct = $totalActiveStudents > 0
                ? round(($enrolledStudents / $totalActiveStudents) * 100, 1)
                : 0.0;

            $payload['students_without_face_enrollment'] = $studentsWithoutEnrollment;
            $payload['enrolled_students'] = $enrolledStudents;
            $payload['enrollment_coverage_pct'] = $coveragePct;

            if ($studentsWithoutEnrollment > 0) {
                $chips[] = ['id' => 'students_without_face_enrollment', 'label' => 'Belum enrollment', 'count' => $studentsWithoutEnrollment];
            }
        }

        $payload['is_healthy'] = $chips === [];
        $payload['chips'] = $chips;

        return $this->jsonResponse(['data' => $payload]);
    }

    /**
     * GET /api/v1/master/{entity}
     */
    public function index(Request $request, string $entity): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        if (! $this->canReadMaster($user)) {
            return ApiError::response('FORBIDDEN', 'Anda tidak memiliki izin untuk melihat data master.', 403);
        }

        $canonical = $this->resolveEntity($entity);
        if ($canonical === null) {
            return ApiError::response('UNKNOWN_ENTITY', 'Entitas data master tidak dikenal.', 404);
        }

        // Enforce fail-closed permission gates on sensitive filters (03 §2, 10 §3.2.1 B).
        $view = strtolower(trim((string) $request->query('view', '')));
        if (($request->query->has('consent') || $view === 'consent-belum') && ! $this->canViewConsent($user)) {
            return ApiError::response('FORBIDDEN', 'Anda tidak memiliki izin untuk memfilter status consent.', 403);
        }
        if (($request->query->has('enrolled') || $request->query->has('enrollment') || $view === 'tanpa-wajah')
            && ! $this->canViewEnrollment($user)) {
            return ApiError::response('FORBIDDEN', 'Anda tidak memiliki izin untuk memfilter status enrollment biometrik.', 403);
        }

        $page = max(1, (int) $request->query('page', 1));
        $perPage = (int) $request->query('per_page', $request->query('per', 50));
        $perPage = max(1, min(100, $perPage));

        return match ($canonical) {
            'students' => $this->listStudents($request, $user, $page, $perPage),
            'teachers' => $this->listTeachers($request, $user, $page, $perPage),
            'classrooms' => $this->listClassrooms($request, $user, $page, $perPage),
            'subjects' => $this->listSubjects($request, $page, $perPage),
            'schedules' => $this->listSchedules($request, $user, $page, $perPage),
            'guardians' => $this->listGuardians($request, $user, $page, $perPage),
            'academic_years' => $this->listAcademicYears($request, $page, $perPage),
            'semesters' => $this->listSemesters($request, $page, $perPage),
            'violation_types' => $this->listViolationTypes($request, $page, $perPage),
            'documents_templates' => $this->listDocumentsTemplates($request, $user, $page, $perPage),
        };
    }

    /**
     * GET /api/v1/master/{entity}/{id}
     */
    public function show(Request $request, string $entity, string $id): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        if (! $this->canReadMaster($user)) {
            return ApiError::response('FORBIDDEN', 'Anda tidak memiliki izin untuk melihat detail data master.', 403);
        }

        $canonical = $this->resolveEntity($entity);
        if ($canonical === null) {
            return ApiError::response('UNKNOWN_ENTITY', 'Entitas data master tidak dikenal.', 404);
        }

        return match ($canonical) {
            'students' => $this->showStudent($user, $id),
            'teachers' => $this->showTeacher($user, $id),
            'classrooms' => $this->showClassroom($user, $id),
            'subjects' => $this->showSubject($id),
            'schedules' => $this->showSchedule($user, $id),
            'guardians' => $this->showGuardian($user, $id),
            'academic_years' => $this->showAcademicYear($id),
            'semesters' => $this->showSemester($id),
            'violation_types' => $this->showViolationType($id),
            'documents_templates' => $this->showWaTemplate($user, $id),
        };
    }

    /**
     * POST /api/v1/master/{entity}
     */
    public function store(Request $request, string $entity): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();

        $canonical = $this->resolveEntity($entity);
        if ($canonical === null) {
            return ApiError::response('UNKNOWN_ENTITY', 'Entitas data master tidak dikenal.', 404);
        }

        return match ($canonical) {
            'students' => $this->storeStudent($request, $actor),
            'teachers' => $this->storeTeacher($request, $actor),
            'classrooms' => $this->storeClassroom($request, $actor),
            'subjects' => $this->storeSubject($request, $actor),
            'schedules' => $this->storeSchedule($request, $actor),
            'guardians' => $this->storeGuardian($request, $actor),
            'academic_years' => $request->input('record_type') === 'semester'
                ? $this->storeSemester($request, $actor)
                : $this->storeAcademicYear($request, $actor),
            'semesters' => $this->storeSemester($request, $actor),
            'violation_types' => $this->storeViolationType($request, $actor),
            'documents_templates' => $this->storeWaTemplate($request, $actor),
        };
    }

    /**
     * PATCH /api/v1/master/{entity}/{id}
     */
    public function update(Request $request, string $entity, string $id): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();

        $canonical = $this->resolveEntity($entity);
        if ($canonical === null) {
            return ApiError::response('UNKNOWN_ENTITY', 'Entitas data master tidak dikenal.', 404);
        }

        foreach (['merge', 'merge_into', 'hard_delete', 'delete', 'transfer_relations'] as $forbiddenKey) {
            if ($request->exists($forbiddenKey)) {
                return ApiError::response(
                    'OPERATION_FORBIDDEN',
                    'Operasi merge atau penghapusan permanen dilarang. Gunakan nonaktifkan (is_active = false).',
                    422,
                );
            }
        }

        return match ($canonical) {
            'students' => $this->updateStudent($request, $actor, $id),
            'teachers' => $this->updateTeacher($request, $actor, $id),
            'classrooms' => $this->updateClassroom($request, $actor, $id),
            'subjects' => $this->updateSubject($request, $actor, $id),
            'schedules' => $this->updateSchedule($request, $actor, $id),
            'guardians' => $this->updateGuardian($request, $actor, $id),
            'academic_years' => $this->updateAcademicYear($request, $actor, $id),
            'semesters' => $this->updateSemester($request, $actor, $id),
            'violation_types' => $this->updateViolationType($request, $actor, $id),
            'documents_templates' => $this->updateWaTemplate($request, $actor, $id),
        };
    }

    /**
     * DELETE /api/v1/master/{entity}/{id} — explicitly forbidden (09 §2, 03 §6).
     */
    public function destroyForbidden(Request $request, string $entity, string $id): JsonResponse
    {
        return ApiError::response(
            'OPERATION_FORBIDDEN',
            'Penghapusan permanen data master tidak diizinkan. Gunakan nonaktifkan (is_active = false).',
            422,
        );
    }

    /**
     * POST /api/v1/master/{entity}/bulk
     */
    public function bulk(Request $request, string $entity): JsonResponse|Response
    {
        /** @var User $actor */
        $actor = $request->user();

        $canonical = $this->resolveEntity($entity);
        if ($canonical === null) {
            return ApiError::response('UNKNOWN_ENTITY', 'Entitas data master tidak dikenal.', 404);
        }

        $action = strtolower(trim((string) $request->input('action', '')));
        if ($action === '') {
            return ApiError::response('VALIDATION_ERROR', 'Aksi bulk wajib diisi.', 422);
        }

        if (in_array($action, self::FORBIDDEN_ACTIONS, true)) {
            return ApiError::response(
                'OPERATION_FORBIDDEN',
                'Operasi merge atau penghapusan permanen dilarang. Gunakan nonaktifkan (is_active = false).',
                422,
            );
        }

        if (! in_array($action, ['deactivate', 'activate', 'assign_classroom', 'export_csv'], true)) {
            return ApiError::response('VALIDATION_ERROR', 'Aksi bulk tidak didukung.', 422);
        }

        if ($action === 'export_csv') {
            return $this->bulkExportCsv($request, $actor, $canonical);
        }

        $ids = $request->input('ids');
        if (! is_array($ids) || $ids === []) {
            return ApiError::response('VALIDATION_ERROR', 'Daftar ids wajib diisi minimal satu item.', 422);
        }

        $reason = trim((string) $request->input('reason', ''));

        if ($action === 'assign_classroom') {
            if ($canonical !== 'students') {
                return ApiError::response('VALIDATION_ERROR', 'Aksi assign_classroom hanya berlaku untuk entitas siswa.', 422);
            }

            $classroomId = $request->input('classroom_id');
            if ($classroomId !== null && (! is_numeric($classroomId) || ! DB::table('classrooms')->where('id', (int) $classroomId)->exists())) {
                return ApiError::response('VALIDATION_ERROR', 'Rombel tujuan tidak ditemukan.', 422);
            }
            $targetClassroomId = $classroomId !== null ? (int) $classroomId : null;

            $validIds = array_values(array_unique(array_filter($ids, static fn ($v): bool => is_string($v) && Str::isUuid($v))));
            if (count($validIds) !== count($ids)) {
                return ApiError::response('VALIDATION_ERROR', 'Semua ID siswa harus berupa UUID yang valid.', 422);
            }

            $existingStudents = DB::table('users as u')
                ->join('user_roles as ur', 'ur.user_id', '=', 'u.id')
                ->join('roles as r', 'r.id', '=', 'ur.role_id')
                ->leftJoin('student_profiles as sp', 'sp.user_id', '=', 'u.id')
                ->where('r.name', 'siswa')
                ->whereIn('u.id', $validIds)
                ->whereNull('u.deleted_at')
                ->get(['u.id', 'sp.classroom_id']);

            if ($existingStudents->count() !== count($validIds)) {
                return ApiError::response('VALIDATION_ERROR', 'Sebagian ID siswa tidak ditemukan. Operasi dibatalkan.', 422);
            }

            $beforeMap = [];
            foreach ($existingStudents as $row) {
                $beforeMap[$row->id] = $row->classroom_id !== null ? (int) $row->classroom_id : null;
            }

            DB::transaction(function () use ($validIds, $targetClassroomId, $actor, $beforeMap, $reason, $request): void {
                foreach ($validIds as $studentId) {
                    DB::table('student_profiles')->updateOrInsert(
                        ['user_id' => $studentId],
                        ['classroom_id' => $targetClassroomId],
                    );
                }

                AuditLogger::record(
                    $actor->id,
                    'master.students.bulk_assign_classroom',
                    'student_profile',
                    null,
                    ['classroom_by_student' => $beforeMap],
                    [
                        'classroom_id' => $targetClassroomId,
                        'affected_ids' => $validIds,
                        'affected_count' => count($validIds),
                        'reason' => $reason !== '' ? $reason : 'Penempatan rombel massal',
                    ],
                    $request,
                );
            });

            return $this->jsonResponse([
                'data' => [
                    'action' => 'assign_classroom',
                    'classroom_id' => $targetClassroomId,
                    'affected_count' => count($validIds),
                    'affected_ids' => $validIds,
                ],
            ]);
        }

        // deactivate / activate
        $targetActive = $action === 'activate';

        return $this->bulkToggleActive($request, $actor, $canonical, $ids, $targetActive, $reason);
    }

    // =========================================================================
    // Entity LIST implementations
    // =========================================================================

    private function listStudents(Request $request, User $user, int $page, int $perPage): JsonResponse
    {
        $scopedClassroomIds = $this->scopedClassroomIds($user);
        $canConsent = $this->canViewConsent($user);
        $canEnroll = $this->canViewEnrollment($user);

        $query = DB::table('users as u')
            ->join('user_roles as ur', 'ur.user_id', '=', 'u.id')
            ->join('roles as r', 'r.id', '=', 'ur.role_id')
            ->leftJoin('student_profiles as sp', 'sp.user_id', '=', 'u.id')
            ->leftJoin('classrooms as c', 'c.id', '=', 'sp.classroom_id')
            ->where('r.name', 'siswa')
            ->whereNull('u.deleted_at');

        if ($scopedClassroomIds !== null) {
            if ($scopedClassroomIds === []) {
                $query->whereRaw('1 = 0');
            } else {
                $query->whereIn('sp.classroom_id', $scopedClassroomIds);
            }
        }

        $q = trim((string) $request->query('q', ''));
        if ($q !== '') {
            $like = '%'.$this->escapeLike($q).'%';
            $query->where(function ($sub) use ($like): void {
                $sub->where('u.identity_number', 'ILIKE', $like)
                    ->orWhere('u.full_name', 'ILIKE', $like)
                    ->orWhere('u.phone_wa', 'ILIKE', $like);
            });
        }

        $view = strtolower(trim((string) $request->query('view', '')));
        if ($view === 'tanpa-rombel') {
            $query->whereNull('sp.classroom_id');
        } elseif ($view === 'aktif') {
            $query->where('u.is_active', true);
        } elseif ($view === 'nonaktif') {
            $query->where('u.is_active', false);
        } elseif ($view === 'consent-belum' && $canConsent) {
            $query->whereNotExists(function ($sub): void {
                $sub->select(DB::raw(1))
                    ->from('consents as co')
                    ->whereColumn('co.user_id', 'u.id')
                    ->where('co.type', 'BIOMETRIC')
                    ->whereNull('co.revoked_at');
            });
        } elseif ($view === 'tanpa-wajah' && $canEnroll) {
            $query->whereNotExists(function ($sub): void {
                $sub->select(DB::raw(1))
                    ->from('face_embeddings as fe')
                    ->whereColumn('fe.user_id', 'u.id')
                    ->where('fe.is_active', true);
            });
        } elseif ($view === 'potensi-duplikat') {
            $dupIds = $this->duplicateSuspectUserIds($scopedClassroomIds);
            if ($dupIds === []) {
                $query->whereRaw('1 = 0');
            } else {
                $query->whereIn('u.id', $dupIds);
            }
        }

        if ($request->query->has('classroom_id')) {
            $cid = (string) $request->query('classroom_id');
            if ($cid === 'none' || $cid === 'null' || $cid === '') {
                $query->whereNull('sp.classroom_id');
            } elseif (is_numeric($cid)) {
                $query->where('sp.classroom_id', (int) $cid);
            }
        }

        if ($request->query->has('grade_level') && trim((string) $request->query('grade_level')) !== '') {
            $query->where('c.grade_level', trim((string) $request->query('grade_level')));
        }

        if ($request->query->has('academic_year_id') && is_numeric($request->query('academic_year_id'))) {
            $query->where('c.academic_year_id', (int) $request->query('academic_year_id'));
        }

        $this->applyActiveStatusFilter($query, 'u.is_active', $request->query('status'));

        if ($canConsent && $request->query->has('consent')) {
            $consentVal = strtolower(trim((string) $request->query('consent')));
            if (in_array($consentVal, ['granted', 'active', 'true', '1', 'yes'], true)) {
                $query->whereExists(function ($sub): void {
                    $sub->select(DB::raw(1))
                        ->from('consents as co')
                        ->whereColumn('co.user_id', 'u.id')
                        ->where('co.type', 'BIOMETRIC')
                        ->whereNull('co.revoked_at');
                });
            } elseif (in_array($consentVal, ['missing', 'none', 'false', '0', 'no'], true)) {
                $query->whereNotExists(function ($sub): void {
                    $sub->select(DB::raw(1))
                        ->from('consents as co')
                        ->whereColumn('co.user_id', 'u.id')
                        ->where('co.type', 'BIOMETRIC')
                        ->whereNull('co.revoked_at');
                });
            }
        }

        if ($canEnroll && ($request->query->has('enrolled') || $request->query->has('enrollment'))) {
            $enrVal = strtolower(trim((string) ($request->query('enrolled') ?? $request->query('enrollment'))));
            if (in_array($enrVal, ['true', '1', 'yes', 'enrolled'], true)) {
                $query->whereExists(function ($sub): void {
                    $sub->select(DB::raw(1))
                        ->from('face_embeddings as fe')
                        ->whereColumn('fe.user_id', 'u.id')
                        ->where('fe.is_active', true);
                });
            } elseif (in_array($enrVal, ['false', '0', 'no', 'missing', 'unenrolled'], true)) {
                $query->whereNotExists(function ($sub): void {
                    $sub->select(DB::raw(1))
                        ->from('face_embeddings as fe')
                        ->whereColumn('fe.user_id', 'u.id')
                        ->where('fe.is_active', true);
                });
            }
        }

        $total = (clone $query)->count('u.id');

        $sortMap = [
            'full_name' => 'u.full_name',
            'nama' => 'u.full_name',
            'identity_number' => 'u.identity_number',
            'nisn' => 'u.identity_number',
            'classroom_name' => 'c.name',
            'is_active' => 'u.is_active',
            'created_at' => 'u.created_at',
        ];
        [$sortCol, $sortDir] = $this->resolveSort($request, $sortMap, 'u.full_name', 'asc');

        $rows = $query
            ->select([
                'u.id',
                'u.identity_number',
                'u.full_name',
                'u.phone_wa',
                'u.photo_path',
                'u.is_active',
                'u.created_at',
                'sp.classroom_id',
                'sp.discipline_points',
                'c.name as classroom_name',
                'c.grade_level',
                'c.academic_year_id',
            ])
            ->orderBy($sortCol, $sortDir)
            ->orderBy('u.id')
            ->forPage($page, $perPage)
            ->get();

        $items = $this->hydrateStudents($rows->all(), $canConsent, $canEnroll);

        return $this->paginatedResponse('students', $items, $page, $perPage, $total);
    }

    private function listTeachers(Request $request, User $user, int $page, int $perPage): JsonResponse
    {
        $canEnroll = $this->canViewEnrollment($user);

        $query = DB::table('users as u')
            ->whereNull('u.deleted_at')
            ->whereExists(function ($sub): void {
                $sub->select(DB::raw(1))
                    ->from('user_roles as ur')
                    ->join('roles as r', 'r.id', '=', 'ur.role_id')
                    ->whereColumn('ur.user_id', 'u.id')
                    ->whereIn('r.name', self::STAFF_ROLES);
            });

        $q = trim((string) $request->query('q', ''));
        if ($q !== '') {
            $like = '%'.$this->escapeLike($q).'%';
            $query->where(function ($sub) use ($like): void {
                $sub->where('u.identity_number', 'ILIKE', $like)
                    ->orWhere('u.full_name', 'ILIKE', $like)
                    ->orWhere('u.phone_wa', 'ILIKE', $like);
            });
        }

        if ($request->query->has('role') && trim((string) $request->query('role')) !== '') {
            $roleFilter = trim((string) $request->query('role'));
            $query->whereExists(function ($sub) use ($roleFilter): void {
                $sub->select(DB::raw(1))
                    ->from('user_roles as ur2')
                    ->join('roles as r2', 'r2.id', '=', 'ur2.role_id')
                    ->whereColumn('ur2.user_id', 'u.id')
                    ->where('r2.name', $roleFilter);
            });
        }

        $this->applyActiveStatusFilter($query, 'u.is_active', $request->query('status'));

        if ($canEnroll && ($request->query->has('enrolled') || $request->query->has('enrollment'))) {
            $enrVal = strtolower(trim((string) ($request->query('enrolled') ?? $request->query('enrollment'))));
            if (in_array($enrVal, ['true', '1', 'yes', 'enrolled'], true)) {
                $query->whereExists(function ($sub): void {
                    $sub->select(DB::raw(1))
                        ->from('face_embeddings as fe')
                        ->whereColumn('fe.user_id', 'u.id')
                        ->where('fe.is_active', true);
                });
            } elseif (in_array($enrVal, ['false', '0', 'no', 'missing', 'unenrolled'], true)) {
                $query->whereNotExists(function ($sub): void {
                    $sub->select(DB::raw(1))
                        ->from('face_embeddings as fe')
                        ->whereColumn('fe.user_id', 'u.id')
                        ->where('fe.is_active', true);
                });
            }
        }

        $total = (clone $query)->count('u.id');

        $sortMap = [
            'full_name' => 'u.full_name',
            'nama' => 'u.full_name',
            'identity_number' => 'u.identity_number',
            'nip' => 'u.identity_number',
            'is_active' => 'u.is_active',
            'created_at' => 'u.created_at',
        ];
        [$sortCol, $sortDir] = $this->resolveSort($request, $sortMap, 'u.full_name', 'asc');

        $rows = $query
            ->select(['u.id', 'u.identity_number', 'u.full_name', 'u.phone_wa', 'u.photo_path', 'u.is_active', 'u.created_at'])
            ->orderBy($sortCol, $sortDir)
            ->orderBy('u.id')
            ->forPage($page, $perPage)
            ->get();

        $items = $this->hydrateTeachers($rows->all(), $canEnroll);

        return $this->paginatedResponse('teachers', $items, $page, $perPage, $total);
    }

    private function listClassrooms(Request $request, User $user, int $page, int $perPage): JsonResponse
    {
        $scopedClassroomIds = $this->scopedClassroomIds($user);

        $query = DB::table('classrooms as c')
            ->join('academic_years as ay', 'ay.id', '=', 'c.academic_year_id')
            ->leftJoin('users as ht', 'ht.id', '=', 'c.homeroom_teacher_id');

        if ($scopedClassroomIds !== null) {
            if ($scopedClassroomIds === []) {
                $query->whereRaw('1 = 0');
            } else {
                $query->whereIn('c.id', $scopedClassroomIds);
            }
        }

        $q = trim((string) $request->query('q', ''));
        if ($q !== '') {
            $like = '%'.$this->escapeLike($q).'%';
            $query->where(function ($sub) use ($like): void {
                $sub->where('c.name', 'ILIKE', $like)
                    ->orWhere('c.grade_level', 'ILIKE', $like)
                    ->orWhere('ht.full_name', 'ILIKE', $like);
            });
        }

        if ($request->query->has('academic_year_id') && is_numeric($request->query('academic_year_id'))) {
            $query->where('c.academic_year_id', (int) $request->query('academic_year_id'));
        }

        if ($request->query->has('grade_level') && trim((string) $request->query('grade_level')) !== '') {
            $query->where('c.grade_level', trim((string) $request->query('grade_level')));
        }

        $total = (clone $query)->count('c.id');

        $sortMap = [
            'name' => 'c.name',
            'nama' => 'c.name',
            'grade_level' => 'c.grade_level',
            'academic_year_id' => 'c.academic_year_id',
        ];
        [$sortCol, $sortDir] = $this->resolveSort($request, $sortMap, 'c.name', 'asc');

        $rows = $query
            ->select([
                'c.id',
                'c.academic_year_id',
                'ay.name as academic_year_name',
                'ay.is_active as academic_year_is_active',
                'c.grade_level',
                'c.name',
                'c.homeroom_teacher_id',
                'ht.full_name as homeroom_teacher_name',
                'ht.identity_number as homeroom_teacher_identity',
            ])
            ->orderBy($sortCol, $sortDir)
            ->orderBy('c.id')
            ->forPage($page, $perPage)
            ->get();

        $classroomIds = $rows->pluck('id')->all();
        $counts = $classroomIds === []
            ? collect()
            : DB::table('student_profiles as sp')
                ->join('users as u', 'u.id', '=', 'sp.user_id')
                ->whereIn('sp.classroom_id', $classroomIds)
                ->where('u.is_active', true)
                ->whereNull('u.deleted_at')
                ->groupBy('sp.classroom_id')
                ->selectRaw('sp.classroom_id, COUNT(*)::int as cnt')
                ->pluck('cnt', 'classroom_id');

        $items = [];
        foreach ($rows as $row) {
            $items[] = [
                'id' => (int) $row->id,
                'academic_year_id' => (int) $row->academic_year_id,
                'academic_year_name' => $row->academic_year_name,
                'academic_year_is_active' => (bool) $row->academic_year_is_active,
                'grade_level' => $row->grade_level,
                'name' => $row->name,
                'homeroom_teacher_id' => $row->homeroom_teacher_id,
                'homeroom_teacher_name' => $row->homeroom_teacher_name,
                'homeroom_teacher_identity' => $row->homeroom_teacher_identity,
                'student_count' => (int) ($counts[$row->id] ?? 0),
            ];
        }

        return $this->paginatedResponse('classrooms', $items, $page, $perPage, $total);
    }

    private function listSubjects(Request $request, int $page, int $perPage): JsonResponse
    {
        $query = DB::table('subjects as s');

        $q = trim((string) $request->query('q', ''));
        if ($q !== '') {
            $like = '%'.$this->escapeLike($q).'%';
            $query->where(function ($sub) use ($like): void {
                $sub->where('s.code', 'ILIKE', $like)
                    ->orWhere('s.name', 'ILIKE', $like);
            });
        }

        $total = (clone $query)->count('s.id');
        [$sortCol, $sortDir] = $this->resolveSort($request, ['code' => 's.code', 'name' => 's.name', 'id' => 's.id'], 's.code', 'asc');

        $rows = $query
            ->select(['s.id', 's.code', 's.name'])
            ->orderBy($sortCol, $sortDir)
            ->orderBy('s.id')
            ->forPage($page, $perPage)
            ->get();

        $ids = $rows->pluck('id')->all();
        $scheduleCounts = $ids === []
            ? collect()
            : DB::table('subject_schedules')
                ->whereIn('subject_id', $ids)
                ->where('is_active', true)
                ->groupBy('subject_id')
                ->selectRaw('subject_id, COUNT(*)::int as cnt')
                ->pluck('cnt', 'subject_id');

        $items = $rows->map(static fn ($r): array => [
            'id' => (int) $r->id,
            'code' => $r->code,
            'name' => $r->name,
            'schedule_count' => (int) ($scheduleCounts[$r->id] ?? 0),
        ])->all();

        return $this->paginatedResponse('subjects', $items, $page, $perPage, $total);
    }

    private function listSchedules(Request $request, User $user, int $page, int $perPage): JsonResponse
    {
        $scopedClassroomIds = $this->scopedClassroomIds($user);

        $query = DB::table('subject_schedules as ss')
            ->join('semesters as sem', 'sem.id', '=', 'ss.semester_id')
            ->join('classrooms as c', 'c.id', '=', 'ss.classroom_id')
            ->join('subjects as sub', 'sub.id', '=', 'ss.subject_id')
            ->join('users as t', 't.id', '=', 'ss.teacher_id');

        if ($scopedClassroomIds !== null) {
            if ($scopedClassroomIds === []) {
                $query->where('ss.teacher_id', $user->id);
            } else {
                $query->where(function ($sub) use ($scopedClassroomIds, $user): void {
                    $sub->whereIn('ss.classroom_id', $scopedClassroomIds)
                        ->orWhere('ss.teacher_id', $user->id);
                });
            }
        }

        $q = trim((string) $request->query('q', ''));
        if ($q !== '') {
            $like = '%'.$this->escapeLike($q).'%';
            $query->where(function ($sub) use ($like): void {
                $sub->where('ss.room', 'ILIKE', $like)
                    ->orWhere('c.name', 'ILIKE', $like)
                    ->orWhere('sub.code', 'ILIKE', $like)
                    ->orWhere('sub.name', 'ILIKE', $like)
                    ->orWhere('t.full_name', 'ILIKE', $like);
            });
        }

        if ($request->query->has('semester_id') && is_numeric($request->query('semester_id'))) {
            $query->where('ss.semester_id', (int) $request->query('semester_id'));
        }
        if ($request->query->has('classroom_id') && is_numeric($request->query('classroom_id'))) {
            $query->where('ss.classroom_id', (int) $request->query('classroom_id'));
        }
        if ($request->query->has('teacher_id') && Str::isUuid((string) $request->query('teacher_id'))) {
            $query->where('ss.teacher_id', (string) $request->query('teacher_id'));
        }
        if ($request->query->has('day_of_week') && is_numeric($request->query('day_of_week'))) {
            $query->where('ss.day_of_week', (int) $request->query('day_of_week'));
        }
        if ($request->query->has('academic_year_id') && is_numeric($request->query('academic_year_id'))) {
            $query->where('sem.academic_year_id', (int) $request->query('academic_year_id'));
        }

        $this->applyActiveStatusFilter($query, 'ss.is_active', $request->query('status'));

        $total = (clone $query)->count('ss.id');
        [$sortCol, $sortDir] = $this->resolveSort($request, [
            'day_of_week' => 'ss.day_of_week',
            'jp_start' => 'ss.jp_start',
            'classroom_name' => 'c.name',
            'subject_name' => 'sub.name',
            'teacher_name' => 't.full_name',
        ], 'ss.day_of_week', 'asc');

        $rows = $query
            ->select([
                'ss.id',
                'ss.semester_id',
                'sem.name as semester_name',
                'sem.academic_year_id',
                'ss.classroom_id',
                'c.name as classroom_name',
                'c.grade_level',
                'ss.subject_id',
                'sub.code as subject_code',
                'sub.name as subject_name',
                'ss.teacher_id',
                't.full_name as teacher_name',
                't.identity_number as teacher_identity',
                'ss.day_of_week',
                'ss.jp_start',
                'ss.jp_end',
                'ss.start_time',
                'ss.end_time',
                'ss.room',
                'ss.is_active',
            ])
            ->orderBy($sortCol, $sortDir)
            ->orderBy('ss.jp_start')
            ->orderBy('ss.id')
            ->forPage($page, $perPage)
            ->get();

        $items = $rows->map(static fn ($r): array => [
            'id' => (int) $r->id,
            'semester_id' => (int) $r->semester_id,
            'semester_name' => $r->semester_name,
            'academic_year_id' => (int) $r->academic_year_id,
            'classroom_id' => (int) $r->classroom_id,
            'classroom_name' => $r->classroom_name,
            'grade_level' => $r->grade_level,
            'subject_id' => (int) $r->subject_id,
            'subject_code' => $r->subject_code,
            'subject_name' => $r->subject_name,
            'teacher_id' => $r->teacher_id,
            'teacher_name' => $r->teacher_name,
            'teacher_identity' => $r->teacher_identity,
            'day_of_week' => (int) $r->day_of_week,
            'jp_start' => (int) $r->jp_start,
            'jp_end' => (int) $r->jp_end,
            'start_time' => substr((string) $r->start_time, 0, 5),
            'end_time' => substr((string) $r->end_time, 0, 5),
            'room' => $r->room,
            'is_active' => (bool) $r->is_active,
        ])->all();

        return $this->paginatedResponse('schedules', $items, $page, $perPage, $total);
    }

    private function listGuardians(Request $request, User $user, int $page, int $perPage): JsonResponse
    {
        $scopedClassroomIds = $this->scopedClassroomIds($user);

        $query = DB::table('users as u')
            ->join('user_roles as ur', 'ur.user_id', '=', 'u.id')
            ->join('roles as r', 'r.id', '=', 'ur.role_id')
            ->where('r.name', 'orang_tua')
            ->whereNull('u.deleted_at');

        if ($scopedClassroomIds !== null) {
            if ($scopedClassroomIds === []) {
                $query->whereRaw('1 = 0');
            } else {
                $query->whereExists(function ($sub) use ($scopedClassroomIds): void {
                    $sub->select(DB::raw(1))
                        ->from('student_guardians as sg')
                        ->join('student_profiles as sp', 'sp.user_id', '=', 'sg.student_id')
                        ->whereColumn('sg.guardian_user_id', 'u.id')
                        ->whereIn('sp.classroom_id', $scopedClassroomIds);
                });
            }
        }

        $q = trim((string) $request->query('q', ''));
        if ($q !== '') {
            $like = '%'.$this->escapeLike($q).'%';
            $query->where(function ($sub) use ($like): void {
                $sub->where('u.full_name', 'ILIKE', $like)
                    ->orWhere('u.phone_wa', 'ILIKE', $like)
                    ->orWhere('u.identity_number', 'ILIKE', $like);
            });
        }

        $this->applyActiveStatusFilter($query, 'u.is_active', $request->query('status'));

        $total = (clone $query)->count('u.id');
        [$sortCol, $sortDir] = $this->resolveSort($request, [
            'full_name' => 'u.full_name',
            'phone_wa' => 'u.phone_wa',
            'is_active' => 'u.is_active',
            'created_at' => 'u.created_at',
        ], 'u.full_name', 'asc');

        $rows = $query
            ->select(['u.id', 'u.identity_number', 'u.full_name', 'u.phone_wa', 'u.is_active', 'u.created_at'])
            ->orderBy($sortCol, $sortDir)
            ->orderBy('u.id')
            ->forPage($page, $perPage)
            ->get();

        $guardianIds = $rows->pluck('id')->all();
        $links = $guardianIds === []
            ? collect()
            : DB::table('student_guardians as sg')
                ->join('users as su', 'su.id', '=', 'sg.student_id')
                ->leftJoin('student_profiles as sp', 'sp.user_id', '=', 'su.id')
                ->leftJoin('classrooms as c', 'c.id', '=', 'sp.classroom_id')
                ->whereIn('sg.guardian_user_id', $guardianIds)
                ->when($scopedClassroomIds !== null, function ($q) use ($scopedClassroomIds): void {
                    $q->whereIn('sp.classroom_id', $scopedClassroomIds);
                })
                ->select([
                    'sg.guardian_user_id',
                    'sg.student_id',
                    'sg.relation',
                    'sg.is_primary',
                    'su.identity_number as student_identity',
                    'su.full_name as student_name',
                    'c.name as classroom_name',
                ])
                ->get()
                ->groupBy('guardian_user_id');

        $items = [];
        foreach ($rows as $row) {
            $students = ($links[$row->id] ?? collect())->map(static fn ($l): array => [
                'student_id' => $l->student_id,
                'identity_number' => $l->student_identity,
                'full_name' => $l->student_name,
                'classroom_name' => $l->classroom_name,
                'relation' => $l->relation,
                'is_primary' => (bool) $l->is_primary,
            ])->values()->all();

            $items[] = [
                'id' => $row->id,
                'identity_number' => $row->identity_number,
                'full_name' => $row->full_name,
                'phone_wa' => $row->phone_wa,
                'is_active' => (bool) $row->is_active,
                'students' => $students,
                'created_at' => $row->created_at,
            ];
        }

        return $this->paginatedResponse('guardians', $items, $page, $perPage, $total);
    }

    private function listAcademicYears(Request $request, int $page, int $perPage): JsonResponse
    {
        $query = DB::table('academic_years as ay');

        $q = trim((string) $request->query('q', ''));
        if ($q !== '') {
            $query->where('ay.name', 'ILIKE', '%'.$this->escapeLike($q).'%');
        }

        $this->applyActiveStatusFilter($query, 'ay.is_active', $request->query('status'));

        $total = (clone $query)->count('ay.id');
        [$sortCol, $sortDir] = $this->resolveSort($request, [
            'name' => 'ay.name',
            'starts_on' => 'ay.starts_on',
            'is_active' => 'ay.is_active',
        ], 'ay.starts_on', 'desc');

        $rows = $query
            ->select(['ay.id', 'ay.name', 'ay.starts_on', 'ay.ends_on', 'ay.is_active'])
            ->orderBy($sortCol, $sortDir)
            ->orderBy('ay.id')
            ->forPage($page, $perPage)
            ->get();

        $yearIds = $rows->pluck('id')->all();
        $semesters = $yearIds === []
            ? collect()
            : DB::table('semesters')
                ->whereIn('academic_year_id', $yearIds)
                ->orderBy('starts_on')
                ->get()
                ->groupBy('academic_year_id');

        $items = [];
        foreach ($rows as $row) {
            $items[] = [
                'id' => (int) $row->id,
                'name' => $row->name,
                'starts_on' => $row->starts_on,
                'ends_on' => $row->ends_on,
                'is_active' => (bool) $row->is_active,
                'semesters' => ($semesters[$row->id] ?? collect())->map(static fn ($s): array => [
                    'id' => (int) $s->id,
                    'academic_year_id' => (int) $s->academic_year_id,
                    'name' => $s->name,
                    'starts_on' => $s->starts_on,
                    'ends_on' => $s->ends_on,
                    'is_active' => (bool) $s->is_active,
                ])->values()->all(),
            ];
        }

        return $this->paginatedResponse('academic_years', $items, $page, $perPage, $total);
    }

    private function listSemesters(Request $request, int $page, int $perPage): JsonResponse
    {
        $query = DB::table('semesters as sem')
            ->join('academic_years as ay', 'ay.id', '=', 'sem.academic_year_id');

        if ($request->query->has('academic_year_id') && is_numeric($request->query('academic_year_id'))) {
            $query->where('sem.academic_year_id', (int) $request->query('academic_year_id'));
        }
        $this->applyActiveStatusFilter($query, 'sem.is_active', $request->query('status'));

        $total = (clone $query)->count('sem.id');
        $rows = $query
            ->select(['sem.id', 'sem.academic_year_id', 'ay.name as academic_year_name', 'sem.name', 'sem.starts_on', 'sem.ends_on', 'sem.is_active'])
            ->orderBy('sem.starts_on', 'desc')
            ->forPage($page, $perPage)
            ->get();

        $items = $rows->map(static fn ($s): array => [
            'id' => (int) $s->id,
            'academic_year_id' => (int) $s->academic_year_id,
            'academic_year_name' => $s->academic_year_name,
            'name' => $s->name,
            'starts_on' => $s->starts_on,
            'ends_on' => $s->ends_on,
            'is_active' => (bool) $s->is_active,
        ])->all();

        return $this->paginatedResponse('semesters', $items, $page, $perPage, $total);
    }

    private function listViolationTypes(Request $request, int $page, int $perPage): JsonResponse
    {
        $query = DB::table('violation_types as vt');

        $q = trim((string) $request->query('q', ''));
        if ($q !== '') {
            $like = '%'.$this->escapeLike($q).'%';
            $query->where(function ($sub) use ($like): void {
                $sub->where('vt.code', 'ILIKE', $like)
                    ->orWhere('vt.name', 'ILIKE', $like);
            });
        }

        $this->applyActiveStatusFilter($query, 'vt.is_active', $request->query('status'));

        $total = (clone $query)->count('vt.id');
        [$sortCol, $sortDir] = $this->resolveSort($request, [
            'code' => 'vt.code',
            'name' => 'vt.name',
            'points' => 'vt.points',
            'is_active' => 'vt.is_active',
        ], 'vt.code', 'asc');

        $rows = $query
            ->select(['vt.id', 'vt.code', 'vt.name', 'vt.points', 'vt.is_active'])
            ->orderBy($sortCol, $sortDir)
            ->orderBy('vt.id')
            ->forPage($page, $perPage)
            ->get();

        $items = $rows->map(static fn ($r): array => [
            'id' => (int) $r->id,
            'code' => $r->code,
            'name' => $r->name,
            'points' => (int) $r->points,
            'is_active' => (bool) $r->is_active,
        ])->all();

        return $this->paginatedResponse('violation_types', $items, $page, $perPage, $total);
    }

    private function listDocumentsTemplates(Request $request, User $user, int $page, int $perPage): JsonResponse
    {
        $canViewWaTemplates = $user->hasPermission('notification.manage') || $user->hasPermission('master.manage');
        $canViewDocuments = $user->hasPermission('document.view');

        $templates = [];
        $total = 0;

        if ($canViewWaTemplates) {
            $query = DB::table('wa_templates as wt');

            $q = trim((string) $request->query('q', ''));
            if ($q !== '') {
                $like = '%'.$this->escapeLike($q).'%';
                $query->where(function ($sub) use ($like): void {
                    $sub->where('wt.code', 'ILIKE', $like)
                        ->orWhere('wt.name', 'ILIKE', $like);
                });
            }

            $this->applyActiveStatusFilter($query, 'wt.is_active', $request->query('status'));

            $total = (clone $query)->count('wt.id');
            [$sortCol, $sortDir] = $this->resolveSort($request, [
                'code' => 'wt.code',
                'name' => 'wt.name',
                'category' => 'wt.category',
                'created_at' => 'wt.created_at',
            ], 'wt.code', 'asc');

            $rows = $query
                ->select(['wt.id', 'wt.code', 'wt.name', 'wt.language', 'wt.category', 'wt.body', 'wt.variables', 'wt.provider_template_id', 'wt.is_active', 'wt.created_at'])
                ->orderBy($sortCol, $sortDir)
                ->forPage($page, $perPage)
                ->get();

            $templates = $rows->map(static fn ($r): array => [
                'id' => $r->id,
                'code' => $r->code,
                'name' => $r->name,
                'language' => $r->language,
                'category' => $r->category,
                'body' => $r->body,
                'variables' => is_string($r->variables) ? (json_decode($r->variables, true) ?? []) : ($r->variables ?? []),
                'provider_template_id' => $r->provider_template_id,
                'is_active' => (bool) $r->is_active,
                'created_at' => $r->created_at,
            ])->all();
        }

        $docSummary = null;
        if ($canViewDocuments) {
            $statusCounts = DB::table('document_requests')
                ->groupBy('status')
                ->selectRaw('status, COUNT(*)::int as cnt')
                ->pluck('cnt', 'status');

            $docSummary = [
                'total' => (int) $statusCounts->sum(),
                'pending' => (int) ($statusCounts['PENDING'] ?? 0),
                'approved' => (int) ($statusCounts['APPROVED'] ?? 0),
                'rejected' => (int) ($statusCounts['REJECTED'] ?? 0),
                'cancelled' => (int) ($statusCounts['CANCELLED'] ?? 0),
            ];
        }

        return $this->jsonResponse([
            'data' => $templates,
            'document_requests_summary' => $docSummary,
            'meta' => [
                'entity' => 'documents_templates',
                'page' => $page,
                'per_page' => $perPage,
                'total' => $total,
                'last_page' => max(1, (int) ceil($total / $perPage)),
            ],
        ]);
    }

    // =========================================================================
    // Entity SHOW implementations
    // =========================================================================

    private function showStudent(User $user, string $id): JsonResponse
    {
        if (! Str::isUuid($id)) {
            return ApiError::response('NOT_FOUND', 'Siswa tidak ditemukan.', 404);
        }

        $row = DB::table('users as u')
            ->join('user_roles as ur', 'ur.user_id', '=', 'u.id')
            ->join('roles as r', 'r.id', '=', 'ur.role_id')
            ->leftJoin('student_profiles as sp', 'sp.user_id', '=', 'u.id')
            ->leftJoin('classrooms as c', 'c.id', '=', 'sp.classroom_id')
            ->where('u.id', $id)
            ->where('r.name', 'siswa')
            ->whereNull('u.deleted_at')
            ->select([
                'u.id', 'u.identity_number', 'u.full_name', 'u.phone_wa', 'u.photo_path', 'u.is_active', 'u.created_at',
                'sp.classroom_id', 'sp.discipline_points', 'c.name as classroom_name', 'c.grade_level', 'c.academic_year_id',
            ])
            ->first();

        $scopedClassroomIds = $this->scopedClassroomIds($user);
        if ($scopedClassroomIds !== null) {
            if ($row === null || $row->classroom_id === null || ! in_array((int) $row->classroom_id, $scopedClassroomIds, true)) {
                return ApiError::response('FORBIDDEN', 'Anda tidak memiliki akses ke siswa ini.', 403);
            }
        }

        if ($row === null) {
            return ApiError::response('NOT_FOUND', 'Siswa tidak ditemukan.', 404);
        }

        $hydrated = $this->hydrateStudents([$row], $this->canViewConsent($user), $this->canViewEnrollment($user));

        return $this->jsonResponse(['data' => $hydrated[0]]);
    }

    private function showTeacher(User $user, string $id): JsonResponse
    {
        if (! Str::isUuid($id)) {
            return ApiError::response('NOT_FOUND', 'Guru/staf tidak ditemukan.', 404);
        }

        $row = DB::table('users as u')
            ->where('u.id', $id)
            ->whereNull('u.deleted_at')
            ->whereExists(function ($sub): void {
                $sub->select(DB::raw(1))
                    ->from('user_roles as ur')
                    ->join('roles as r', 'r.id', '=', 'ur.role_id')
                    ->whereColumn('ur.user_id', 'u.id')
                    ->whereIn('r.name', self::STAFF_ROLES);
            })
            ->select(['u.id', 'u.identity_number', 'u.full_name', 'u.phone_wa', 'u.photo_path', 'u.is_active', 'u.created_at'])
            ->first();

        if ($row === null) {
            return ApiError::response('NOT_FOUND', 'Guru/staf tidak ditemukan.', 404);
        }

        $hydrated = $this->hydrateTeachers([$row], $this->canViewEnrollment($user));

        return $this->jsonResponse(['data' => $hydrated[0]]);
    }

    private function showClassroom(User $user, string $id): JsonResponse
    {
        if (! ctype_digit($id)) {
            return ApiError::response('NOT_FOUND', 'Rombel tidak ditemukan.', 404);
        }

        $scopedClassroomIds = $this->scopedClassroomIds($user);
        if ($scopedClassroomIds !== null && ! in_array((int) $id, $scopedClassroomIds, true)) {
            return ApiError::response('FORBIDDEN', 'Anda tidak memiliki akses ke rombel ini.', 403);
        }

        $row = DB::table('classrooms as c')
            ->join('academic_years as ay', 'ay.id', '=', 'c.academic_year_id')
            ->leftJoin('users as ht', 'ht.id', '=', 'c.homeroom_teacher_id')
            ->where('c.id', (int) $id)
            ->select([
                'c.id', 'c.academic_year_id', 'ay.name as academic_year_name', 'c.grade_level', 'c.name',
                'c.homeroom_teacher_id', 'ht.full_name as homeroom_teacher_name',
            ])
            ->first();

        if ($row === null) {
            return ApiError::response('NOT_FOUND', 'Rombel tidak ditemukan.', 404);
        }

        $studentCount = DB::table('student_profiles as sp')
            ->join('users as u', 'u.id', '=', 'sp.user_id')
            ->where('sp.classroom_id', (int) $id)
            ->where('u.is_active', true)
            ->whereNull('u.deleted_at')
            ->count();

        return $this->jsonResponse([
            'data' => [
                'id' => (int) $row->id,
                'academic_year_id' => (int) $row->academic_year_id,
                'academic_year_name' => $row->academic_year_name,
                'grade_level' => $row->grade_level,
                'name' => $row->name,
                'homeroom_teacher_id' => $row->homeroom_teacher_id,
                'homeroom_teacher_name' => $row->homeroom_teacher_name,
                'student_count' => $studentCount,
            ],
        ]);
    }

    private function showSubject(string $id): JsonResponse
    {
        if (! ctype_digit($id)) {
            return ApiError::response('NOT_FOUND', 'Mata pelajaran tidak ditemukan.', 404);
        }

        $row = DB::table('subjects')->where('id', (int) $id)->first();
        if ($row === null) {
            return ApiError::response('NOT_FOUND', 'Mata pelajaran tidak ditemukan.', 404);
        }

        return $this->jsonResponse(['data' => ['id' => (int) $row->id, 'code' => $row->code, 'name' => $row->name]]);
    }

    private function showSchedule(User $user, string $id): JsonResponse
    {
        if (! ctype_digit($id)) {
            return ApiError::response('NOT_FOUND', 'Jadwal tidak ditemukan.', 404);
        }

        $row = DB::table('subject_schedules')->where('id', (int) $id)->first();
        $scopedClassroomIds = $this->scopedClassroomIds($user);
        if ($scopedClassroomIds !== null) {
            if ($row === null || (! in_array((int) $row->classroom_id, $scopedClassroomIds, true) && $row->teacher_id !== $user->id)) {
                return ApiError::response('FORBIDDEN', 'Anda tidak memiliki akses ke jadwal ini.', 403);
            }
        }
        if ($row === null) {
            return ApiError::response('NOT_FOUND', 'Jadwal tidak ditemukan.', 404);
        }

        return $this->jsonResponse(['data' => [
            'id' => (int) $row->id,
            'semester_id' => (int) $row->semester_id,
            'classroom_id' => (int) $row->classroom_id,
            'subject_id' => (int) $row->subject_id,
            'teacher_id' => $row->teacher_id,
            'day_of_week' => (int) $row->day_of_week,
            'jp_start' => (int) $row->jp_start,
            'jp_end' => (int) $row->jp_end,
            'start_time' => substr((string) $row->start_time, 0, 5),
            'end_time' => substr((string) $row->end_time, 0, 5),
            'room' => $row->room,
            'is_active' => (bool) $row->is_active,
        ]]);
    }

    private function showGuardian(User $user, string $id): JsonResponse
    {
        if (! Str::isUuid($id)) {
            return ApiError::response('NOT_FOUND', 'Orang tua/wali tidak ditemukan.', 404);
        }

        $row = DB::table('users as u')
            ->join('user_roles as ur', 'ur.user_id', '=', 'u.id')
            ->join('roles as r', 'r.id', '=', 'ur.role_id')
            ->where('u.id', $id)
            ->where('r.name', 'orang_tua')
            ->whereNull('u.deleted_at')
            ->select(['u.id', 'u.identity_number', 'u.full_name', 'u.phone_wa', 'u.is_active', 'u.created_at'])
            ->first();

        $scopedClassroomIds = $this->scopedClassroomIds($user);
        if ($scopedClassroomIds !== null) {
            $hasChildInScope = $row !== null && $scopedClassroomIds !== [] && DB::table('student_guardians as sg')
                ->join('student_profiles as sp', 'sp.user_id', '=', 'sg.student_id')
                ->where('sg.guardian_user_id', $id)
                ->whereIn('sp.classroom_id', $scopedClassroomIds)
                ->exists();
            if (! $hasChildInScope) {
                return ApiError::response('FORBIDDEN', 'Anda tidak memiliki akses ke wali ini.', 403);
            }
        }

        if ($row === null) {
            return ApiError::response('NOT_FOUND', 'Orang tua/wali tidak ditemukan.', 404);
        }

        $students = DB::table('student_guardians as sg')
            ->join('users as su', 'su.id', '=', 'sg.student_id')
            ->where('sg.guardian_user_id', $id)
            ->get(['sg.student_id', 'su.identity_number', 'su.full_name', 'sg.relation', 'sg.is_primary'])
            ->map(static fn ($s): array => [
                'student_id' => $s->student_id,
                'identity_number' => $s->identity_number,
                'full_name' => $s->full_name,
                'relation' => $s->relation,
                'is_primary' => (bool) $s->is_primary,
            ])->all();

        return $this->jsonResponse(['data' => [
            'id' => $row->id,
            'identity_number' => $row->identity_number,
            'full_name' => $row->full_name,
            'phone_wa' => $row->phone_wa,
            'is_active' => (bool) $row->is_active,
            'students' => $students,
        ]]);
    }

    private function showAcademicYear(string $id): JsonResponse
    {
        if (! ctype_digit($id)) {
            return ApiError::response('NOT_FOUND', 'Tahun ajaran tidak ditemukan.', 404);
        }

        $row = DB::table('academic_years')->where('id', (int) $id)->first();
        if ($row === null) {
            return ApiError::response('NOT_FOUND', 'Tahun ajaran tidak ditemukan.', 404);
        }

        $semesters = DB::table('semesters')->where('academic_year_id', (int) $id)->orderBy('starts_on')->get()
            ->map(static fn ($s): array => [
                'id' => (int) $s->id,
                'academic_year_id' => (int) $s->academic_year_id,
                'name' => $s->name,
                'starts_on' => $s->starts_on,
                'ends_on' => $s->ends_on,
                'is_active' => (bool) $s->is_active,
            ])->all();

        return $this->jsonResponse(['data' => [
            'id' => (int) $row->id,
            'name' => $row->name,
            'starts_on' => $row->starts_on,
            'ends_on' => $row->ends_on,
            'is_active' => (bool) $row->is_active,
            'semesters' => $semesters,
        ]]);
    }

    private function showSemester(string $id): JsonResponse
    {
        if (! ctype_digit($id)) {
            return ApiError::response('NOT_FOUND', 'Semester tidak ditemukan.', 404);
        }

        $row = DB::table('semesters')->where('id', (int) $id)->first();
        if ($row === null) {
            return ApiError::response('NOT_FOUND', 'Semester tidak ditemukan.', 404);
        }

        return $this->jsonResponse(['data' => [
            'id' => (int) $row->id,
            'academic_year_id' => (int) $row->academic_year_id,
            'name' => $row->name,
            'starts_on' => $row->starts_on,
            'ends_on' => $row->ends_on,
            'is_active' => (bool) $row->is_active,
        ]]);
    }

    private function showViolationType(string $id): JsonResponse
    {
        if (! ctype_digit($id)) {
            return ApiError::response('NOT_FOUND', 'Jenis pelanggaran tidak ditemukan.', 404);
        }

        $row = DB::table('violation_types')->where('id', (int) $id)->first();
        if ($row === null) {
            return ApiError::response('NOT_FOUND', 'Jenis pelanggaran tidak ditemukan.', 404);
        }

        return $this->jsonResponse(['data' => [
            'id' => (int) $row->id,
            'code' => $row->code,
            'name' => $row->name,
            'points' => (int) $row->points,
            'is_active' => (bool) $row->is_active,
        ]]);
    }

    private function showWaTemplate(User $user, string $id): JsonResponse
    {
        if (! $user->hasPermission('notification.manage') && ! $user->hasPermission('master.manage')) {
            return ApiError::response('FORBIDDEN', 'Anda tidak memiliki izin untuk melihat template WA.', 403);
        }
        if (! Str::isUuid($id)) {
            return ApiError::response('NOT_FOUND', 'Template WA tidak ditemukan.', 404);
        }

        $row = DB::table('wa_templates')->where('id', $id)->first();
        if ($row === null) {
            return ApiError::response('NOT_FOUND', 'Template WA tidak ditemukan.', 404);
        }

        return $this->jsonResponse(['data' => [
            'id' => $row->id,
            'code' => $row->code,
            'name' => $row->name,
            'language' => $row->language,
            'category' => $row->category,
            'body' => $row->body,
            'variables' => is_string($row->variables) ? (json_decode($row->variables, true) ?? []) : ($row->variables ?? []),
            'provider_template_id' => $row->provider_template_id,
            'is_active' => (bool) $row->is_active,
        ]]);
    }

    // =========================================================================
    // Entity STORE implementations
    // =========================================================================

    private function storeStudent(Request $request, User $actor): JsonResponse
    {
        $data = $request->validate([
            'identity_number' => ['required', 'string', 'max:30'],
            'full_name' => ['required', 'string', 'max:120'],
            'phone_wa' => ['nullable', 'string', 'max:20'],
            'photo_path' => ['nullable', 'string', 'max:255'],
            'password' => ['nullable', 'string', 'min:6', 'max:128'],
            'classroom_id' => ['nullable', 'integer', 'exists:classrooms,id'],
            'is_active' => ['sometimes', 'boolean'],
            'guardian_user_id' => ['nullable', 'uuid', 'exists:users,id'],
            'guardian' => ['nullable', 'array'],
            'guardian.full_name' => ['required_with:guardian', 'string', 'max:120'],
            'guardian.phone_wa' => ['required_with:guardian', 'string', 'max:20'],
            'guardian.relation' => ['nullable', 'string', 'max:20'],
            'guardian.is_primary' => ['nullable', 'boolean'],
        ]);

        $identity = trim($data['identity_number']);
        if (DB::table('users')->where('identity_number', $identity)->exists()) {
            return ApiError::response('DUPLICATE_IDENTITY', 'NISN / nomor identitas sudah terdaftar.', 409);
        }

        $studentRoleId = (int) DB::table('roles')->where('name', 'siswa')->value('id');
        $guardianRoleId = (int) DB::table('roles')->where('name', 'orang_tua')->value('id');
        $phone = isset($data['phone_wa']) && trim($data['phone_wa']) !== '' ? $this->normalizePhone($data['phone_wa']) : null;
        $isActive = (bool) ($data['is_active'] ?? true);

        $studentId = DB::transaction(function () use ($data, $identity, $phone, $isActive, $studentRoleId, $guardianRoleId, $actor, $request): string {
            $id = (string) Str::uuid();
            $now = now();

            DB::table('users')->insert([
                'id' => $id,
                'identity_number' => $identity,
                'full_name' => trim($data['full_name']),
                'photo_path' => $data['photo_path'] ?? null,
                'phone_wa' => $phone,
                'password_hash' => isset($data['password']) && $data['password'] !== '' ? Hash::make($data['password']) : null,
                'is_active' => $isActive,
                'created_at' => $now,
                'updated_at' => $now,
            ]);

            DB::table('user_roles')->insert([
                'user_id' => $id,
                'role_id' => $studentRoleId,
                'assigned_at' => $now,
            ]);

            DB::table('student_profiles')->insert([
                'user_id' => $id,
                'classroom_id' => $data['classroom_id'] ?? null,
                'discipline_points' => 0,
                'created_at' => $now,
            ]);

            $linkedGuardianId = null;
            if (! empty($data['guardian_user_id'])) {
                $linkedGuardianId = $data['guardian_user_id'];
                DB::table('student_guardians')->updateOrInsert(
                    ['student_id' => $id, 'guardian_user_id' => $linkedGuardianId],
                    [
                        'relation' => $data['guardian']['relation'] ?? 'wali',
                        'is_primary' => (bool) ($data['guardian']['is_primary'] ?? true),
                    ],
                );
            } elseif (! empty($data['guardian'])) {
                $gPhone = $this->normalizePhone($data['guardian']['phone_wa']);
                $existingGuardian = DB::table('users')->where('identity_number', $gPhone)->first();
                if ($existingGuardian !== null) {
                    $linkedGuardianId = $existingGuardian->id;
                } else {
                    $linkedGuardianId = (string) Str::uuid();
                    DB::table('users')->insert([
                        'id' => $linkedGuardianId,
                        'identity_number' => $gPhone,
                        'full_name' => trim($data['guardian']['full_name']),
                        'phone_wa' => $gPhone,
                        'password_hash' => null, // 03 §2.2: orang_tua never has password
                        'is_active' => true,
                        'created_at' => $now,
                        'updated_at' => $now,
                    ]);
                    DB::table('user_roles')->insert([
                        'user_id' => $linkedGuardianId,
                        'role_id' => $guardianRoleId,
                        'assigned_at' => $now,
                    ]);
                }

                DB::table('student_guardians')->updateOrInsert(
                    ['student_id' => $id, 'guardian_user_id' => $linkedGuardianId],
                    [
                        'relation' => trim((string) ($data['guardian']['relation'] ?? 'wali')),
                        'is_primary' => (bool) ($data['guardian']['is_primary'] ?? true),
                    ],
                );
            }

            AuditLogger::record(
                $actor->id,
                'master.student.created',
                'user',
                $id,
                null,
                [
                    'identity_number' => $identity,
                    'full_name' => trim($data['full_name']),
                    'classroom_id' => $data['classroom_id'] ?? null,
                    'guardian_user_id' => $linkedGuardianId,
                    'is_active' => $isActive,
                ],
                $request,
            );

            return $id;
        });

        $response = $this->showStudent($actor, $studentId);
        $response->setStatusCode(201);

        return $response;
    }

    private function storeTeacher(Request $request, User $actor): JsonResponse
    {
        $data = $request->validate([
            'identity_number' => ['required', 'string', 'max:30'],
            'full_name' => ['required', 'string', 'max:120'],
            'phone_wa' => ['nullable', 'string', 'max:20'],
            'photo_path' => ['nullable', 'string', 'max:255'],
            'password' => ['nullable', 'string', 'min:6', 'max:128'],
            'roles' => ['sometimes', 'array', 'min:1'],
            'roles.*' => ['string', Rule::in(self::STAFF_ROLES)],
            'role' => ['sometimes', 'string', Rule::in(self::STAFF_ROLES)],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $identity = trim($data['identity_number']);
        if (DB::table('users')->where('identity_number', $identity)->exists()) {
            return ApiError::response('DUPLICATE_IDENTITY', 'NIP / nomor identitas sudah terdaftar.', 409);
        }

        $roles = $data['roles'] ?? (isset($data['role']) ? [$data['role']] : ['guru_mapel']);
        $roles = array_values(array_unique($roles));

        $roleIds = DB::table('roles')->whereIn('name', $roles)->pluck('id', 'name');
        $phone = isset($data['phone_wa']) && trim($data['phone_wa']) !== '' ? $this->normalizePhone($data['phone_wa']) : null;
        $isActive = (bool) ($data['is_active'] ?? true);
        $rawPassword = (isset($data['password']) && $data['password'] !== '') ? $data['password'] : Str::random(24);
        $passwordHash = Hash::make($rawPassword); // Argon2id per config/hashing.php

        $teacherId = DB::transaction(function () use ($data, $identity, $phone, $passwordHash, $isActive, $roles, $roleIds, $actor, $request): string {
            $id = (string) Str::uuid();
            $now = now();

            DB::table('users')->insert([
                'id' => $id,
                'identity_number' => $identity,
                'full_name' => trim($data['full_name']),
                'photo_path' => $data['photo_path'] ?? null,
                'phone_wa' => $phone,
                'password_hash' => $passwordHash,
                'is_active' => $isActive,
                'created_at' => $now,
                'updated_at' => $now,
            ]);

            foreach ($roles as $roleName) {
                DB::table('user_roles')->insert([
                    'user_id' => $id,
                    'role_id' => (int) $roleIds[$roleName],
                    'assigned_at' => $now,
                ]);
            }

            AuditLogger::record(
                $actor->id,
                'master.teacher.created',
                'user',
                $id,
                null,
                [
                    'identity_number' => $identity,
                    'full_name' => trim($data['full_name']),
                    'roles' => $roles,
                    'is_active' => $isActive,
                ],
                $request,
            );

            return $id;
        });

        $response = $this->showTeacher($actor, $teacherId);
        $response->setStatusCode(201);

        return $response;
    }

    private function storeClassroom(Request $request, User $actor): JsonResponse
    {
        $data = $request->validate([
            'academic_year_id' => ['required', 'integer', 'exists:academic_years,id'],
            'grade_level' => ['required', 'string', 'max:10'],
            'name' => ['required', 'string', 'max:50'],
            'homeroom_teacher_id' => ['nullable', 'uuid', 'exists:users,id'],
        ]);

        $name = trim($data['name']);
        $exists = DB::table('classrooms')
            ->where('academic_year_id', (int) $data['academic_year_id'])
            ->where('name', $name)
            ->exists();

        if ($exists) {
            return ApiError::response('DUPLICATE_CLASSROOM', 'Nama rombel sudah digunakan pada tahun ajaran ini.', 409);
        }

        $id = DB::transaction(function () use ($data, $name, $actor, $request): int {
            $inserted = DB::selectOne(
                'INSERT INTO classrooms (academic_year_id, grade_level, name, homeroom_teacher_id)
                 VALUES (?, ?, ?, ?) RETURNING id',
                [(int) $data['academic_year_id'], trim($data['grade_level']), $name, $data['homeroom_teacher_id'] ?? null],
            );
            $id = (int) $inserted->id;

            AuditLogger::record(
                $actor->id,
                'master.classroom.created',
                'classroom',
                (string) $id,
                null,
                [
                    'academic_year_id' => (int) $data['academic_year_id'],
                    'grade_level' => trim($data['grade_level']),
                    'name' => $name,
                    'homeroom_teacher_id' => $data['homeroom_teacher_id'] ?? null,
                ],
                $request,
            );

            return $id;
        });

        $response = $this->showClassroom($actor, (string) $id);
        $response->setStatusCode(201);

        return $response;
    }

    private function storeSubject(Request $request, User $actor): JsonResponse
    {
        $data = $request->validate([
            'code' => ['required', 'string', 'max:20'],
            'name' => ['required', 'string', 'max:100'],
        ]);

        $code = strtoupper(trim($data['code']));
        if (DB::table('subjects')->where('code', $code)->exists()) {
            return ApiError::response('DUPLICATE_SUBJECT', 'Kode mata pelajaran sudah digunakan.', 409);
        }

        $id = DB::transaction(function () use ($code, $data, $actor, $request): int {
            $inserted = DB::selectOne(
                'INSERT INTO subjects (code, name) VALUES (?, ?) RETURNING id',
                [$code, trim($data['name'])],
            );
            $id = (int) $inserted->id;

            AuditLogger::record($actor->id, 'master.subject.created', 'subject', (string) $id, null, [
                'code' => $code,
                'name' => trim($data['name']),
            ], $request);

            return $id;
        });

        return $this->jsonResponse(['data' => ['id' => $id, 'code' => $code, 'name' => trim($data['name'])]], 201);
    }

    private function storeSchedule(Request $request, User $actor): JsonResponse
    {
        $data = $request->validate([
            'semester_id' => ['required', 'integer', 'exists:semesters,id'],
            'classroom_id' => ['required', 'integer', 'exists:classrooms,id'],
            'subject_id' => ['required', 'integer', 'exists:subjects,id'],
            'teacher_id' => ['required', 'uuid', 'exists:users,id'],
            'day_of_week' => ['required', 'integer', 'between:1,6'],
            'jp_start' => ['required', 'integer', 'between:1,12'],
            'jp_end' => ['required', 'integer', 'between:1,12', 'gte:jp_start'],
            'start_time' => ['required', 'regex:/^\d{2}:\d{2}(:\d{2})?$/'],
            'end_time' => ['required', 'regex:/^\d{2}:\d{2}(:\d{2})?$/'],
            'room' => ['nullable', 'string', 'max:50'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $startTime = strlen($data['start_time']) === 5 ? $data['start_time'].':00' : $data['start_time'];
        $endTime = strlen($data['end_time']) === 5 ? $data['end_time'].':00' : $data['end_time'];
        if ($endTime <= $startTime) {
            return ApiError::response('VALIDATION_ERROR', 'Jam selesai harus lebih besar dari jam mulai.', 422);
        }

        if ($this->hasScheduleConflict(
            (int) $data['semester_id'],
            (int) $data['classroom_id'],
            $data['teacher_id'],
            (int) $data['day_of_week'],
            (int) $data['jp_start'],
            (int) $data['jp_end'],
        )) {
            return ApiError::response('SCHEDULE_CONFLICT', 'Jadwal bentrok dengan slot rombel atau guru yang sudah ada.', 409);
        }

        $isActive = (bool) ($data['is_active'] ?? true);

        $id = DB::transaction(function () use ($data, $startTime, $endTime, $isActive, $actor, $request): int {
            $inserted = DB::selectOne(
                'INSERT INTO subject_schedules
                 (semester_id, classroom_id, subject_id, teacher_id, day_of_week, jp_start, jp_end, start_time, end_time, room, is_active)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id',
                [
                    (int) $data['semester_id'],
                    (int) $data['classroom_id'],
                    (int) $data['subject_id'],
                    $data['teacher_id'],
                    (int) $data['day_of_week'],
                    (int) $data['jp_start'],
                    (int) $data['jp_end'],
                    $startTime,
                    $endTime,
                    isset($data['room']) ? trim($data['room']) : null,
                    $isActive,
                ],
            );
            $id = (int) $inserted->id;

            AuditLogger::record($actor->id, 'master.schedule.created', 'subject_schedule', (string) $id, null, [
                'semester_id' => (int) $data['semester_id'],
                'classroom_id' => (int) $data['classroom_id'],
                'subject_id' => (int) $data['subject_id'],
                'teacher_id' => $data['teacher_id'],
                'day_of_week' => (int) $data['day_of_week'],
                'jp_start' => (int) $data['jp_start'],
                'jp_end' => (int) $data['jp_end'],
                'room' => isset($data['room']) ? trim($data['room']) : null,
            ], $request);

            return $id;
        });

        $response = $this->showSchedule($actor, (string) $id);
        $response->setStatusCode(201);

        return $response;
    }

    private function storeGuardian(Request $request, User $actor): JsonResponse
    {
        $data = $request->validate([
            'full_name' => ['required', 'string', 'max:120'],
            'phone_wa' => ['required', 'string', 'max:20'],
            'is_active' => ['sometimes', 'boolean'],
            'student_id' => ['nullable', 'uuid', 'exists:users,id'],
            'student_ids' => ['nullable', 'array'],
            'student_ids.*' => ['uuid', 'exists:users,id'],
            'relation' => ['nullable', 'string', 'max:20'],
            'is_primary' => ['nullable', 'boolean'],
        ]);

        $phone = $this->normalizePhone($data['phone_wa']);
        if ($phone === '') {
            return ApiError::response('VALIDATION_ERROR', 'Nomor WhatsApp wali wajib valid.', 422);
        }

        if (DB::table('users')->where('identity_number', $phone)->exists()) {
            return ApiError::response('DUPLICATE_IDENTITY', 'Nomor WhatsApp wali sudah terdaftar.', 409);
        }

        $guardianRoleId = (int) DB::table('roles')->where('name', 'orang_tua')->value('id');
        $studentIds = array_values(array_unique(array_filter(array_merge(
            isset($data['student_id']) ? [$data['student_id']] : [],
            $data['student_ids'] ?? [],
        ))));
        $isActive = (bool) ($data['is_active'] ?? true);

        $id = DB::transaction(function () use ($data, $phone, $guardianRoleId, $studentIds, $isActive, $actor, $request): string {
            $id = (string) Str::uuid();
            $now = now();

            DB::table('users')->insert([
                'id' => $id,
                'identity_number' => $phone,
                'full_name' => trim($data['full_name']),
                'phone_wa' => $phone,
                'password_hash' => null, // 03 §2.2: orang_tua never has password
                'is_active' => $isActive,
                'created_at' => $now,
                'updated_at' => $now,
            ]);

            DB::table('user_roles')->insert([
                'user_id' => $id,
                'role_id' => $guardianRoleId,
                'assigned_at' => $now,
            ]);

            foreach ($studentIds as $sid) {
                DB::table('student_guardians')->updateOrInsert(
                    ['student_id' => $sid, 'guardian_user_id' => $id],
                    [
                        'relation' => trim((string) ($data['relation'] ?? 'wali')),
                        'is_primary' => (bool) ($data['is_primary'] ?? false),
                    ],
                );
            }

            AuditLogger::record($actor->id, 'master.guardian.created', 'user', $id, null, [
                'identity_number' => $phone,
                'full_name' => trim($data['full_name']),
                'student_ids' => $studentIds,
            ], $request);

            return $id;
        });

        $response = $this->showGuardian($actor, $id);
        $response->setStatusCode(201);

        return $response;
    }

    private function storeAcademicYear(Request $request, User $actor): JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:15'],
            'starts_on' => ['required', 'date_format:Y-m-d'],
            'ends_on' => ['required', 'date_format:Y-m-d', 'after:starts_on'],
            'is_active' => ['sometimes', 'boolean'],
            'semesters' => ['sometimes', 'array'],
            'semesters.*.name' => ['required_with:semesters', 'string', 'max:15'],
            'semesters.*.starts_on' => ['required_with:semesters', 'date_format:Y-m-d'],
            'semesters.*.ends_on' => ['required_with:semesters', 'date_format:Y-m-d'],
            'semesters.*.is_active' => ['sometimes', 'boolean'],
        ]);

        $name = trim($data['name']);
        if (DB::table('academic_years')->where('name', $name)->exists()) {
            return ApiError::response('DUPLICATE_ACADEMIC_YEAR', 'Nama tahun ajaran sudah ada.', 409);
        }

        foreach ($data['semesters'] ?? [] as $sem) {
            if ($sem['ends_on'] <= $sem['starts_on']) {
                return ApiError::response('VALIDATION_ERROR', 'Tanggal selesai semester harus lebih besar dari tanggal mulai.', 422);
            }
        }

        $isActive = (bool) ($data['is_active'] ?? false);

        $id = DB::transaction(function () use ($data, $name, $isActive, $actor, $request): int {
            if ($isActive) {
                DB::table('academic_years')->where('is_active', true)->update(['is_active' => false]);
            }

            $inserted = DB::selectOne(
                'INSERT INTO academic_years (name, starts_on, ends_on, is_active) VALUES (?, ?, ?, ?) RETURNING id',
                [$name, $data['starts_on'], $data['ends_on'], $isActive],
            );
            $id = (int) $inserted->id;

            foreach ($data['semesters'] ?? [] as $sem) {
                $semActive = (bool) ($sem['is_active'] ?? false);
                if ($semActive) {
                    DB::table('semesters')->where('is_active', true)->update(['is_active' => false]);
                }
                DB::table('semesters')->insert([
                    'academic_year_id' => $id,
                    'name' => trim($sem['name']),
                    'starts_on' => $sem['starts_on'],
                    'ends_on' => $sem['ends_on'],
                    'is_active' => $semActive,
                ]);
            }

            AuditLogger::record($actor->id, 'master.academic_year.created', 'academic_year', (string) $id, null, [
                'name' => $name,
                'starts_on' => $data['starts_on'],
                'ends_on' => $data['ends_on'],
                'is_active' => $isActive,
            ], $request);

            return $id;
        });

        $response = $this->showAcademicYear((string) $id);
        $response->setStatusCode(201);

        return $response;
    }

    private function storeSemester(Request $request, User $actor): JsonResponse
    {
        $data = $request->validate([
            'academic_year_id' => ['required', 'integer', 'exists:academic_years,id'],
            'name' => ['required', 'string', 'max:15'],
            'starts_on' => ['required', 'date_format:Y-m-d'],
            'ends_on' => ['required', 'date_format:Y-m-d', 'after:starts_on'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $name = trim($data['name']);
        $exists = DB::table('semesters')
            ->where('academic_year_id', (int) $data['academic_year_id'])
            ->where('name', $name)
            ->exists();
        if ($exists) {
            return ApiError::response('DUPLICATE_SEMESTER', 'Semester dengan nama yang sama sudah ada pada tahun ajaran ini.', 409);
        }

        $isActive = (bool) ($data['is_active'] ?? false);

        $id = DB::transaction(function () use ($data, $name, $isActive, $actor, $request): int {
            if ($isActive) {
                DB::table('semesters')->where('is_active', true)->update(['is_active' => false]);
            }

            $inserted = DB::selectOne(
                'INSERT INTO semesters (academic_year_id, name, starts_on, ends_on, is_active) VALUES (?, ?, ?, ?, ?) RETURNING id',
                [(int) $data['academic_year_id'], $name, $data['starts_on'], $data['ends_on'], $isActive],
            );
            $id = (int) $inserted->id;

            AuditLogger::record($actor->id, 'master.semester.created', 'semester', (string) $id, null, [
                'academic_year_id' => (int) $data['academic_year_id'],
                'name' => $name,
                'starts_on' => $data['starts_on'],
                'ends_on' => $data['ends_on'],
                'is_active' => $isActive,
            ], $request);

            return $id;
        });

        $response = $this->showSemester((string) $id);
        $response->setStatusCode(201);

        return $response;
    }

    private function storeViolationType(Request $request, User $actor): JsonResponse
    {
        $data = $request->validate([
            'code' => ['required', 'string', 'max:20'],
            'name' => ['required', 'string', 'max:100'],
            'points' => ['required', 'integer', 'min:1'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $code = strtoupper(trim($data['code']));
        if (DB::table('violation_types')->where('code', $code)->exists()) {
            return ApiError::response('DUPLICATE_VIOLATION_TYPE', 'Kode jenis pelanggaran sudah digunakan.', 409);
        }

        $isActive = (bool) ($data['is_active'] ?? true);

        $id = DB::transaction(function () use ($code, $data, $isActive, $actor, $request): int {
            $inserted = DB::selectOne(
                'INSERT INTO violation_types (code, name, points, is_active) VALUES (?, ?, ?, ?) RETURNING id',
                [$code, trim($data['name']), (int) $data['points'], $isActive],
            );
            $id = (int) $inserted->id;

            AuditLogger::record($actor->id, 'master.violation_type.created', 'violation_type', (string) $id, null, [
                'code' => $code,
                'name' => trim($data['name']),
                'points' => (int) $data['points'],
                'is_active' => $isActive,
            ], $request);

            return $id;
        });

        return $this->jsonResponse(['data' => [
            'id' => $id,
            'code' => $code,
            'name' => trim($data['name']),
            'points' => (int) $data['points'],
            'is_active' => $isActive,
        ]], 201);
    }

    private function storeWaTemplate(Request $request, User $actor): JsonResponse
    {
        $data = $request->validate([
            'code' => ['required', 'string', 'max:50'],
            'name' => ['required', 'string', 'max:100'],
            'language' => ['sometimes', 'string', 'max:10'],
            'category' => ['sometimes', Rule::in(['UTILITY', 'AUTHENTICATION'])],
            'body' => ['required', 'string'],
            'variables' => ['sometimes', 'array'],
            'provider_template_id' => ['nullable', 'string', 'max:100'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $code = trim($data['code']);
        if (DB::table('wa_templates')->where('code', $code)->exists()) {
            return ApiError::response('DUPLICATE_TEMPLATE', 'Kode template WA sudah digunakan.', 409);
        }

        $id = (string) Str::uuid();
        $language = trim((string) ($data['language'] ?? 'id'));
        $category = (string) ($data['category'] ?? 'UTILITY');
        $variables = $data['variables'] ?? [];
        $isActive = (bool) ($data['is_active'] ?? true);

        DB::transaction(function () use ($id, $code, $data, $language, $category, $variables, $isActive, $actor, $request): void {
            DB::table('wa_templates')->insert([
                'id' => $id,
                'code' => $code,
                'name' => trim($data['name']),
                'language' => $language,
                'category' => $category,
                'body' => $data['body'],
                'variables' => json_encode($variables, JSON_UNESCAPED_UNICODE),
                'provider_template_id' => $data['provider_template_id'] ?? null,
                'is_active' => $isActive,
                'created_at' => now(),
            ]);

            AuditLogger::record($actor->id, 'master.wa_template.created', 'wa_template', $id, null, [
                'code' => $code,
                'name' => trim($data['name']),
                'category' => $category,
                'is_active' => $isActive,
            ], $request);
        });

        return $this->jsonResponse(['data' => [
            'id' => $id,
            'code' => $code,
            'name' => trim($data['name']),
            'language' => $language,
            'category' => $category,
            'body' => $data['body'],
            'variables' => $variables,
            'provider_template_id' => $data['provider_template_id'] ?? null,
            'is_active' => $isActive,
        ]], 201);
    }

    // =========================================================================
    // Entity UPDATE implementations
    // =========================================================================

    private function updateStudent(Request $request, User $actor, string $id): JsonResponse
    {
        if (! Str::isUuid($id)) {
            return ApiError::response('NOT_FOUND', 'Siswa tidak ditemukan.', 404);
        }

        $existing = DB::table('users as u')
            ->join('user_roles as ur', 'ur.user_id', '=', 'u.id')
            ->join('roles as r', 'r.id', '=', 'ur.role_id')
            ->leftJoin('student_profiles as sp', 'sp.user_id', '=', 'u.id')
            ->where('u.id', $id)
            ->where('r.name', 'siswa')
            ->whereNull('u.deleted_at')
            ->select(['u.id', 'u.identity_number', 'u.full_name', 'u.phone_wa', 'u.photo_path', 'u.is_active', 'sp.classroom_id'])
            ->first();

        if ($existing === null) {
            return ApiError::response('NOT_FOUND', 'Siswa tidak ditemukan.', 404);
        }

        $data = $request->validate([
            'full_name' => ['sometimes', 'required', 'string', 'max:120'],
            'phone_wa' => ['sometimes', 'nullable', 'string', 'max:20'],
            'photo_path' => ['sometimes', 'nullable', 'string', 'max:255'],
            'classroom_id' => ['sometimes', 'nullable', 'integer', 'exists:classrooms,id'],
            'is_active' => ['sometimes', 'boolean'],
            'password' => ['sometimes', 'nullable', 'string', 'min:6', 'max:128'],
            'reason' => ['sometimes', 'nullable', 'string', 'max:200'],
        ]);

        $before = [
            'full_name' => $existing->full_name,
            'phone_wa' => $existing->phone_wa,
            'photo_path' => $existing->photo_path,
            'classroom_id' => $existing->classroom_id !== null ? (int) $existing->classroom_id : null,
            'is_active' => (bool) $existing->is_active,
        ];

        $userUpdates = ['updated_at' => now()];
        if (array_key_exists('full_name', $data)) {
            $userUpdates['full_name'] = trim($data['full_name']);
        }
        if (array_key_exists('phone_wa', $data)) {
            $userUpdates['phone_wa'] = $data['phone_wa'] !== null && trim($data['phone_wa']) !== ''
                ? $this->normalizePhone($data['phone_wa'])
                : null;
        }
        if (array_key_exists('photo_path', $data)) {
            $userUpdates['photo_path'] = $data['photo_path'];
        }
        if (array_key_exists('is_active', $data)) {
            $userUpdates['is_active'] = (bool) $data['is_active'];
        }
        if (! empty($data['password'])) {
            $userUpdates['password_hash'] = Hash::make($data['password']);
        }

        DB::transaction(function () use ($id, $userUpdates, $data, $before, $actor, $request): void {
            DB::table('users')->where('id', $id)->update($userUpdates);

            if (array_key_exists('classroom_id', $data)) {
                DB::table('student_profiles')->updateOrInsert(
                    ['user_id' => $id],
                    ['classroom_id' => $data['classroom_id']],
                );
            }

            if (($userUpdates['is_active'] ?? true) === false) {
                DB::table('sessions')->where('user_id', $id)->delete();
            }

            $after = [
                'full_name' => $userUpdates['full_name'] ?? $before['full_name'],
                'phone_wa' => array_key_exists('phone_wa', $userUpdates) ? $userUpdates['phone_wa'] : $before['phone_wa'],
                'photo_path' => array_key_exists('photo_path', $userUpdates) ? $userUpdates['photo_path'] : $before['photo_path'],
                'classroom_id' => array_key_exists('classroom_id', $data) ? $data['classroom_id'] : $before['classroom_id'],
                'is_active' => $userUpdates['is_active'] ?? $before['is_active'],
            ];
            if (! empty($data['reason'])) {
                $after['reason'] = trim($data['reason']);
            }

            AuditLogger::record($actor->id, 'master.student.updated', 'user', $id, $before, $after, $request);
        });

        return $this->showStudent($actor, $id);
    }

    private function updateTeacher(Request $request, User $actor, string $id): JsonResponse
    {
        if (! Str::isUuid($id)) {
            return ApiError::response('NOT_FOUND', 'Guru/staf tidak ditemukan.', 404);
        }

        $existing = DB::table('users as u')
            ->where('u.id', $id)
            ->whereNull('u.deleted_at')
            ->whereExists(function ($sub): void {
                $sub->select(DB::raw(1))
                    ->from('user_roles as ur')
                    ->join('roles as r', 'r.id', '=', 'ur.role_id')
                    ->whereColumn('ur.user_id', 'u.id')
                    ->whereIn('r.name', self::STAFF_ROLES);
            })
            ->first();

        if ($existing === null) {
            return ApiError::response('NOT_FOUND', 'Guru/staf tidak ditemukan.', 404);
        }

        $data = $request->validate([
            'full_name' => ['sometimes', 'required', 'string', 'max:120'],
            'phone_wa' => ['sometimes', 'nullable', 'string', 'max:20'],
            'photo_path' => ['sometimes', 'nullable', 'string', 'max:255'],
            'is_active' => ['sometimes', 'boolean'],
            'password' => ['sometimes', 'nullable', 'string', 'min:6', 'max:128'],
            'roles' => ['sometimes', 'array', 'min:1'],
            'roles.*' => ['string', Rule::in(self::STAFF_ROLES)],
            'reason' => ['sometimes', 'nullable', 'string', 'max:200'],
        ]);

        $oldRoles = DB::table('user_roles as ur')
            ->join('roles as r', 'r.id', '=', 'ur.role_id')
            ->where('ur.user_id', $id)
            ->pluck('r.name')
            ->all();

        $before = [
            'full_name' => $existing->full_name,
            'phone_wa' => $existing->phone_wa,
            'is_active' => (bool) $existing->is_active,
            'roles' => $oldRoles,
        ];

        $userUpdates = ['updated_at' => now()];
        if (array_key_exists('full_name', $data)) {
            $userUpdates['full_name'] = trim($data['full_name']);
        }
        if (array_key_exists('phone_wa', $data)) {
            $userUpdates['phone_wa'] = $data['phone_wa'] !== null && trim($data['phone_wa']) !== ''
                ? $this->normalizePhone($data['phone_wa'])
                : null;
        }
        if (array_key_exists('photo_path', $data)) {
            $userUpdates['photo_path'] = $data['photo_path'];
        }
        if (array_key_exists('is_active', $data)) {
            $userUpdates['is_active'] = (bool) $data['is_active'];
        }
        if (! empty($data['password'])) {
            $userUpdates['password_hash'] = Hash::make($data['password']);
        }

        DB::transaction(function () use ($id, $userUpdates, $data, $before, $actor, $request): void {
            DB::table('users')->where('id', $id)->update($userUpdates);

            $newRoles = $before['roles'];
            if (array_key_exists('roles', $data)) {
                $newRoles = array_values(array_unique($data['roles']));
                $staffRoleIds = DB::table('roles')->whereIn('name', self::STAFF_ROLES)->pluck('id')->all();
                DB::table('user_roles')
                    ->where('user_id', $id)
                    ->whereIn('role_id', $staffRoleIds)
                    ->delete();

                $assignedRoleIds = DB::table('roles')->whereIn('name', $newRoles)->pluck('id', 'name');
                foreach ($newRoles as $roleName) {
                    DB::table('user_roles')->insert([
                        'user_id' => $id,
                        'role_id' => (int) $assignedRoleIds[$roleName],
                        'assigned_at' => now(),
                    ]);
                }
            }

            if (($userUpdates['is_active'] ?? true) === false) {
                DB::table('sessions')->where('user_id', $id)->delete();
            }

            $after = [
                'full_name' => $userUpdates['full_name'] ?? $before['full_name'],
                'phone_wa' => array_key_exists('phone_wa', $userUpdates) ? $userUpdates['phone_wa'] : $before['phone_wa'],
                'is_active' => $userUpdates['is_active'] ?? $before['is_active'],
                'roles' => $newRoles,
            ];
            if (! empty($data['reason'])) {
                $after['reason'] = trim($data['reason']);
            }

            AuditLogger::record($actor->id, 'master.teacher.updated', 'user', $id, $before, $after, $request);
        });

        return $this->showTeacher($actor, $id);
    }

    private function updateClassroom(Request $request, User $actor, string $id): JsonResponse
    {
        if (! ctype_digit($id)) {
            return ApiError::response('NOT_FOUND', 'Rombel tidak ditemukan.', 404);
        }

        $existing = DB::table('classrooms')->where('id', (int) $id)->first();
        if ($existing === null) {
            return ApiError::response('NOT_FOUND', 'Rombel tidak ditemukan.', 404);
        }

        $data = $request->validate([
            'academic_year_id' => ['sometimes', 'integer', 'exists:academic_years,id'],
            'grade_level' => ['sometimes', 'required', 'string', 'max:10'],
            'name' => ['sometimes', 'required', 'string', 'max:50'],
            'homeroom_teacher_id' => ['sometimes', 'nullable', 'uuid', 'exists:users,id'],
        ]);

        $newYearId = (int) ($data['academic_year_id'] ?? $existing->academic_year_id);
        $newName = array_key_exists('name', $data) ? trim($data['name']) : $existing->name;

        $conflict = DB::table('classrooms')
            ->where('academic_year_id', $newYearId)
            ->where('name', $newName)
            ->where('id', '<>', (int) $id)
            ->exists();
        if ($conflict) {
            return ApiError::response('DUPLICATE_CLASSROOM', 'Nama rombel sudah digunakan pada tahun ajaran ini.', 409);
        }

        $before = [
            'academic_year_id' => (int) $existing->academic_year_id,
            'grade_level' => $existing->grade_level,
            'name' => $existing->name,
            'homeroom_teacher_id' => $existing->homeroom_teacher_id,
        ];
        $updates = [
            'academic_year_id' => $newYearId,
            'grade_level' => array_key_exists('grade_level', $data) ? trim($data['grade_level']) : $existing->grade_level,
            'name' => $newName,
            'homeroom_teacher_id' => array_key_exists('homeroom_teacher_id', $data) ? $data['homeroom_teacher_id'] : $existing->homeroom_teacher_id,
        ];

        DB::transaction(function () use ($id, $updates, $before, $actor, $request): void {
            DB::table('classrooms')->where('id', (int) $id)->update($updates);
            AuditLogger::record($actor->id, 'master.classroom.updated', 'classroom', $id, $before, $updates, $request);
        });

        return $this->showClassroom($actor, $id);
    }

    private function updateSubject(Request $request, User $actor, string $id): JsonResponse
    {
        if (! ctype_digit($id)) {
            return ApiError::response('NOT_FOUND', 'Mata pelajaran tidak ditemukan.', 404);
        }

        $existing = DB::table('subjects')->where('id', (int) $id)->first();
        if ($existing === null) {
            return ApiError::response('NOT_FOUND', 'Mata pelajaran tidak ditemukan.', 404);
        }

        $data = $request->validate([
            'code' => ['sometimes', 'required', 'string', 'max:20'],
            'name' => ['sometimes', 'required', 'string', 'max:100'],
        ]);

        $newCode = array_key_exists('code', $data) ? strtoupper(trim($data['code'])) : $existing->code;
        if (DB::table('subjects')->where('code', $newCode)->where('id', '<>', (int) $id)->exists()) {
            return ApiError::response('DUPLICATE_SUBJECT', 'Kode mata pelajaran sudah digunakan.', 409);
        }

        $before = ['code' => $existing->code, 'name' => $existing->name];
        $updates = ['code' => $newCode, 'name' => array_key_exists('name', $data) ? trim($data['name']) : $existing->name];

        DB::transaction(function () use ($id, $updates, $before, $actor, $request): void {
            DB::table('subjects')->where('id', (int) $id)->update($updates);
            AuditLogger::record($actor->id, 'master.subject.updated', 'subject', $id, $before, $updates, $request);
        });

        return $this->jsonResponse(['data' => ['id' => (int) $id] + $updates]);
    }

    private function updateSchedule(Request $request, User $actor, string $id): JsonResponse
    {
        if (! ctype_digit($id)) {
            return ApiError::response('NOT_FOUND', 'Jadwal tidak ditemukan.', 404);
        }

        $existing = DB::table('subject_schedules')->where('id', (int) $id)->first();
        if ($existing === null) {
            return ApiError::response('NOT_FOUND', 'Jadwal tidak ditemukan.', 404);
        }

        $data = $request->validate([
            'semester_id' => ['sometimes', 'integer', 'exists:semesters,id'],
            'classroom_id' => ['sometimes', 'integer', 'exists:classrooms,id'],
            'subject_id' => ['sometimes', 'integer', 'exists:subjects,id'],
            'teacher_id' => ['sometimes', 'uuid', 'exists:users,id'],
            'day_of_week' => ['sometimes', 'integer', 'between:1,6'],
            'jp_start' => ['sometimes', 'integer', 'between:1,12'],
            'jp_end' => ['sometimes', 'integer', 'between:1,12'],
            'start_time' => ['sometimes', 'regex:/^\d{2}:\d{2}(:\d{2})?$/'],
            'end_time' => ['sometimes', 'regex:/^\d{2}:\d{2}(:\d{2})?$/'],
            'room' => ['sometimes', 'nullable', 'string', 'max:50'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $semesterId = (int) ($data['semester_id'] ?? $existing->semester_id);
        $classroomId = (int) ($data['classroom_id'] ?? $existing->classroom_id);
        $subjectId = (int) ($data['subject_id'] ?? $existing->subject_id);
        $teacherId = (string) ($data['teacher_id'] ?? $existing->teacher_id);
        $dayOfWeek = (int) ($data['day_of_week'] ?? $existing->day_of_week);
        $jpStart = (int) ($data['jp_start'] ?? $existing->jp_start);
        $jpEnd = (int) ($data['jp_end'] ?? $existing->jp_end);
        $startTime = array_key_exists('start_time', $data)
            ? (strlen($data['start_time']) === 5 ? $data['start_time'].':00' : $data['start_time'])
            : (string) $existing->start_time;
        $endTime = array_key_exists('end_time', $data)
            ? (strlen($data['end_time']) === 5 ? $data['end_time'].':00' : $data['end_time'])
            : (string) $existing->end_time;

        if ($jpEnd < $jpStart) {
            return ApiError::response('VALIDATION_ERROR', 'JP selesai tidak boleh lebih kecil dari JP mulai.', 422);
        }
        if ($endTime <= $startTime) {
            return ApiError::response('VALIDATION_ERROR', 'Jam selesai harus lebih besar dari jam mulai.', 422);
        }

        if ($this->hasScheduleConflict($semesterId, $classroomId, $teacherId, $dayOfWeek, $jpStart, $jpEnd, (int) $id)) {
            return ApiError::response('SCHEDULE_CONFLICT', 'Jadwal bentrok dengan slot rombel atau guru yang sudah ada.', 409);
        }

        $before = [
            'semester_id' => (int) $existing->semester_id,
            'classroom_id' => (int) $existing->classroom_id,
            'subject_id' => (int) $existing->subject_id,
            'teacher_id' => $existing->teacher_id,
            'day_of_week' => (int) $existing->day_of_week,
            'jp_start' => (int) $existing->jp_start,
            'jp_end' => (int) $existing->jp_end,
            'room' => $existing->room,
            'is_active' => (bool) $existing->is_active,
        ];

        $updates = [
            'semester_id' => $semesterId,
            'classroom_id' => $classroomId,
            'subject_id' => $subjectId,
            'teacher_id' => $teacherId,
            'day_of_week' => $dayOfWeek,
            'jp_start' => $jpStart,
            'jp_end' => $jpEnd,
            'start_time' => $startTime,
            'end_time' => $endTime,
            'room' => array_key_exists('room', $data) ? ($data['room'] !== null ? trim($data['room']) : null) : $existing->room,
            'is_active' => array_key_exists('is_active', $data) ? (bool) $data['is_active'] : (bool) $existing->is_active,
        ];

        DB::transaction(function () use ($id, $updates, $before, $actor, $request): void {
            DB::table('subject_schedules')->where('id', (int) $id)->update($updates);
            AuditLogger::record($actor->id, 'master.schedule.updated', 'subject_schedule', $id, $before, $updates, $request);
        });

        return $this->showSchedule($actor, $id);
    }

    private function updateGuardian(Request $request, User $actor, string $id): JsonResponse
    {
        if (! Str::isUuid($id)) {
            return ApiError::response('NOT_FOUND', 'Orang tua/wali tidak ditemukan.', 404);
        }

        $existing = DB::table('users as u')
            ->join('user_roles as ur', 'ur.user_id', '=', 'u.id')
            ->join('roles as r', 'r.id', '=', 'ur.role_id')
            ->where('u.id', $id)
            ->where('r.name', 'orang_tua')
            ->whereNull('u.deleted_at')
            ->select(['u.id', 'u.identity_number', 'u.full_name', 'u.phone_wa', 'u.is_active'])
            ->first();

        if ($existing === null) {
            return ApiError::response('NOT_FOUND', 'Orang tua/wali tidak ditemukan.', 404);
        }

        $data = $request->validate([
            'full_name' => ['sometimes', 'required', 'string', 'max:120'],
            'phone_wa' => ['sometimes', 'required', 'string', 'max:20'],
            'is_active' => ['sometimes', 'boolean'],
            'reason' => ['sometimes', 'nullable', 'string', 'max:200'],
        ]);

        $updates = ['updated_at' => now()];
        if (array_key_exists('full_name', $data)) {
            $updates['full_name'] = trim($data['full_name']);
        }
        if (array_key_exists('phone_wa', $data)) {
            $phone = $this->normalizePhone($data['phone_wa']);
            if ($phone === '') {
                return ApiError::response('VALIDATION_ERROR', 'Nomor WhatsApp tidak valid.', 422);
            }
            if (DB::table('users')->where('identity_number', $phone)->where('id', '<>', $id)->exists()) {
                return ApiError::response('DUPLICATE_IDENTITY', 'Nomor WhatsApp sudah dipakai akun lain.', 409);
            }
            $updates['phone_wa'] = $phone;
            $updates['identity_number'] = $phone;
        }
        if (array_key_exists('is_active', $data)) {
            $updates['is_active'] = (bool) $data['is_active'];
        }

        $before = [
            'identity_number' => $existing->identity_number,
            'full_name' => $existing->full_name,
            'phone_wa' => $existing->phone_wa,
            'is_active' => (bool) $existing->is_active,
        ];

        DB::transaction(function () use ($id, $updates, $before, $data, $actor, $request): void {
            DB::table('users')->where('id', $id)->update($updates);
            $after = array_merge($before, array_diff_key($updates, ['updated_at' => true]));
            if (! empty($data['reason'])) {
                $after['reason'] = trim($data['reason']);
            }
            AuditLogger::record($actor->id, 'master.guardian.updated', 'user', $id, $before, $after, $request);
        });

        return $this->showGuardian($actor, $id);
    }

    private function updateAcademicYear(Request $request, User $actor, string $id): JsonResponse
    {
        if (! ctype_digit($id)) {
            return ApiError::response('NOT_FOUND', 'Tahun ajaran tidak ditemukan.', 404);
        }

        $existing = DB::table('academic_years')->where('id', (int) $id)->first();
        if ($existing === null) {
            return ApiError::response('NOT_FOUND', 'Tahun ajaran tidak ditemukan.', 404);
        }

        $data = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:15'],
            'starts_on' => ['sometimes', 'date_format:Y-m-d'],
            'ends_on' => ['sometimes', 'date_format:Y-m-d'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $newName = array_key_exists('name', $data) ? trim($data['name']) : $existing->name;
        $startsOn = $data['starts_on'] ?? $existing->starts_on;
        $endsOn = $data['ends_on'] ?? $existing->ends_on;

        if ($endsOn <= $startsOn) {
            return ApiError::response('VALIDATION_ERROR', 'Tanggal selesai harus lebih besar dari tanggal mulai.', 422);
        }
        if (DB::table('academic_years')->where('name', $newName)->where('id', '<>', (int) $id)->exists()) {
            return ApiError::response('DUPLICATE_ACADEMIC_YEAR', 'Nama tahun ajaran sudah ada.', 409);
        }

        $isActive = array_key_exists('is_active', $data) ? (bool) $data['is_active'] : (bool) $existing->is_active;
        $before = [
            'name' => $existing->name,
            'starts_on' => $existing->starts_on,
            'ends_on' => $existing->ends_on,
            'is_active' => (bool) $existing->is_active,
        ];
        $updates = [
            'name' => $newName,
            'starts_on' => $startsOn,
            'ends_on' => $endsOn,
            'is_active' => $isActive,
        ];

        DB::transaction(function () use ($id, $updates, $before, $isActive, $actor, $request): void {
            if ($isActive) {
                DB::table('academic_years')->where('id', '<>', (int) $id)->where('is_active', true)->update(['is_active' => false]);
            }
            DB::table('academic_years')->where('id', (int) $id)->update($updates);
            AuditLogger::record($actor->id, 'master.academic_year.updated', 'academic_year', $id, $before, $updates, $request);
        });

        return $this->showAcademicYear($id);
    }

    private function updateSemester(Request $request, User $actor, string $id): JsonResponse
    {
        if (! ctype_digit($id)) {
            return ApiError::response('NOT_FOUND', 'Semester tidak ditemukan.', 404);
        }

        $existing = DB::table('semesters')->where('id', (int) $id)->first();
        if ($existing === null) {
            return ApiError::response('NOT_FOUND', 'Semester tidak ditemukan.', 404);
        }

        $data = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:15'],
            'starts_on' => ['sometimes', 'date_format:Y-m-d'],
            'ends_on' => ['sometimes', 'date_format:Y-m-d'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $newName = array_key_exists('name', $data) ? trim($data['name']) : $existing->name;
        $startsOn = $data['starts_on'] ?? $existing->starts_on;
        $endsOn = $data['ends_on'] ?? $existing->ends_on;

        if ($endsOn <= $startsOn) {
            return ApiError::response('VALIDATION_ERROR', 'Tanggal selesai semester harus lebih besar dari tanggal mulai.', 422);
        }
        $dup = DB::table('semesters')
            ->where('academic_year_id', (int) $existing->academic_year_id)
            ->where('name', $newName)
            ->where('id', '<>', (int) $id)
            ->exists();
        if ($dup) {
            return ApiError::response('DUPLICATE_SEMESTER', 'Semester dengan nama tersebut sudah ada.', 409);
        }

        $isActive = array_key_exists('is_active', $data) ? (bool) $data['is_active'] : (bool) $existing->is_active;
        $before = [
            'name' => $existing->name,
            'starts_on' => $existing->starts_on,
            'ends_on' => $existing->ends_on,
            'is_active' => (bool) $existing->is_active,
        ];
        $updates = [
            'name' => $newName,
            'starts_on' => $startsOn,
            'ends_on' => $endsOn,
            'is_active' => $isActive,
        ];

        DB::transaction(function () use ($id, $updates, $before, $isActive, $actor, $request): void {
            if ($isActive) {
                DB::table('semesters')->where('id', '<>', (int) $id)->where('is_active', true)->update(['is_active' => false]);
            }
            DB::table('semesters')->where('id', (int) $id)->update($updates);
            AuditLogger::record($actor->id, 'master.semester.updated', 'semester', $id, $before, $updates, $request);
        });

        return $this->showSemester($id);
    }

    private function updateViolationType(Request $request, User $actor, string $id): JsonResponse
    {
        if (! ctype_digit($id)) {
            return ApiError::response('NOT_FOUND', 'Jenis pelanggaran tidak ditemukan.', 404);
        }

        $existing = DB::table('violation_types')->where('id', (int) $id)->first();
        if ($existing === null) {
            return ApiError::response('NOT_FOUND', 'Jenis pelanggaran tidak ditemukan.', 404);
        }

        $data = $request->validate([
            'code' => ['sometimes', 'required', 'string', 'max:20'],
            'name' => ['sometimes', 'required', 'string', 'max:100'],
            'points' => ['sometimes', 'integer', 'min:1'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $newCode = array_key_exists('code', $data) ? strtoupper(trim($data['code'])) : $existing->code;
        if (DB::table('violation_types')->where('code', $newCode)->where('id', '<>', (int) $id)->exists()) {
            return ApiError::response('DUPLICATE_VIOLATION_TYPE', 'Kode jenis pelanggaran sudah digunakan.', 409);
        }

        $before = [
            'code' => $existing->code,
            'name' => $existing->name,
            'points' => (int) $existing->points,
            'is_active' => (bool) $existing->is_active,
        ];
        $updates = [
            'code' => $newCode,
            'name' => array_key_exists('name', $data) ? trim($data['name']) : $existing->name,
            'points' => array_key_exists('points', $data) ? (int) $data['points'] : (int) $existing->points,
            'is_active' => array_key_exists('is_active', $data) ? (bool) $data['is_active'] : (bool) $existing->is_active,
        ];

        DB::transaction(function () use ($id, $updates, $before, $actor, $request): void {
            DB::table('violation_types')->where('id', (int) $id)->update($updates);
            AuditLogger::record($actor->id, 'master.violation_type.updated', 'violation_type', $id, $before, $updates, $request);
        });

        return $this->jsonResponse(['data' => ['id' => (int) $id] + $updates]);
    }

    private function updateWaTemplate(Request $request, User $actor, string $id): JsonResponse
    {
        if (! Str::isUuid($id)) {
            return ApiError::response('NOT_FOUND', 'Template WA tidak ditemukan.', 404);
        }

        $existing = DB::table('wa_templates')->where('id', $id)->first();
        if ($existing === null) {
            return ApiError::response('NOT_FOUND', 'Template WA tidak ditemukan.', 404);
        }

        $data = $request->validate([
            'code' => ['sometimes', 'required', 'string', 'max:50'],
            'name' => ['sometimes', 'required', 'string', 'max:100'],
            'language' => ['sometimes', 'string', 'max:10'],
            'category' => ['sometimes', Rule::in(['UTILITY', 'AUTHENTICATION'])],
            'body' => ['sometimes', 'required', 'string'],
            'variables' => ['sometimes', 'array'],
            'provider_template_id' => ['sometimes', 'nullable', 'string', 'max:100'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $newCode = array_key_exists('code', $data) ? trim($data['code']) : $existing->code;
        if (DB::table('wa_templates')->where('code', $newCode)->where('id', '<>', $id)->exists()) {
            return ApiError::response('DUPLICATE_TEMPLATE', 'Kode template WA sudah digunakan.', 409);
        }

        $before = [
            'code' => $existing->code,
            'name' => $existing->name,
            'category' => $existing->category,
            'body' => $existing->body,
            'is_active' => (bool) $existing->is_active,
        ];

        $updates = [
            'code' => $newCode,
            'name' => array_key_exists('name', $data) ? trim($data['name']) : $existing->name,
            'language' => array_key_exists('language', $data) ? trim($data['language']) : $existing->language,
            'category' => $data['category'] ?? $existing->category,
            'body' => $data['body'] ?? $existing->body,
            'variables' => array_key_exists('variables', $data)
                ? json_encode($data['variables'], JSON_UNESCAPED_UNICODE)
                : $existing->variables,
            'provider_template_id' => array_key_exists('provider_template_id', $data)
                ? $data['provider_template_id']
                : $existing->provider_template_id,
            'is_active' => array_key_exists('is_active', $data) ? (bool) $data['is_active'] : (bool) $existing->is_active,
        ];

        DB::transaction(function () use ($id, $updates, $before, $actor, $request): void {
            DB::table('wa_templates')->where('id', $id)->update($updates);
            AuditLogger::record($actor->id, 'master.wa_template.updated', 'wa_template', $id, $before, [
                'code' => $updates['code'],
                'name' => $updates['name'],
                'category' => $updates['category'],
                'is_active' => $updates['is_active'],
            ], $request);
        });

        return $this->showWaTemplate($actor, $id);
    }

    // =========================================================================
    // Bulk helpers
    // =========================================================================

    /**
     * @param  list<mixed>  $ids
     */
    private function bulkToggleActive(
        Request $request,
        User $actor,
        string $canonical,
        array $ids,
        bool $targetActive,
        string $reason,
    ): JsonResponse {
        $actionLabel = $targetActive ? 'activate' : 'deactivate';
        $auditReason = $reason !== '' ? $reason : ($targetActive ? 'Diaktifkan massal' : 'Dinonaktifkan massal');

        $isUserEntity = in_array($canonical, ['students', 'teachers', 'guardians'], true);
        $isUuidEntity = $isUserEntity || $canonical === 'documents_templates';

        if (! in_array($canonical, ['students', 'teachers', 'guardians', 'schedules', 'academic_years', 'semesters', 'violation_types', 'documents_templates'], true)) {
            return ApiError::response('VALIDATION_ERROR', 'Entitas ini tidak mendukung status aktif/nonaktif massal.', 422);
        }

        if ($isUuidEntity) {
            $normalizedIds = array_values(array_unique(array_filter($ids, static fn ($v): bool => is_string($v) && Str::isUuid($v))));
        } else {
            $normalizedIds = array_values(array_unique(array_map('intval', array_filter($ids, static fn ($v): bool => is_numeric($v)))));
        }

        if (count($normalizedIds) !== count($ids) || $normalizedIds === []) {
            return ApiError::response('VALIDATION_ERROR', 'Daftar ID tidak valid.', 422);
        }

        $table = match ($canonical) {
            'students', 'teachers', 'guardians' => 'users',
            'schedules' => 'subject_schedules',
            'academic_years' => 'academic_years',
            'semesters' => 'semesters',
            'violation_types' => 'violation_types',
            'documents_templates' => 'wa_templates',
        };

        $affected = DB::transaction(function () use ($table, $isUserEntity, $normalizedIds, $targetActive, $actor, $canonical, $actionLabel, $auditReason, $request): int {
            $updateCols = ['is_active' => $targetActive];
            if ($isUserEntity) {
                $updateCols['updated_at'] = now();
            }

            $query = DB::table($table)->whereIn('id', $normalizedIds);
            if ($isUserEntity) {
                $query->whereNull('deleted_at');
            }
            $count = $query->update($updateCols);

            if ($isUserEntity && ! $targetActive) {
                DB::table('sessions')->whereIn('user_id', $normalizedIds)->delete();
            }

            AuditLogger::record(
                $actor->id,
                "master.{$canonical}.bulk_{$actionLabel}",
                $table,
                null,
                null,
                [
                    'is_active' => $targetActive,
                    'ids' => $normalizedIds,
                    'affected_count' => $count,
                    'reason' => $auditReason,
                ],
                $request,
            );

            return $count;
        });

        return $this->jsonResponse([
            'data' => [
                'action' => $actionLabel,
                'entity' => $canonical,
                'affected_count' => $affected,
                'ids' => $normalizedIds,
            ],
        ]);
    }

    private function bulkExportCsv(Request $request, User $actor, string $canonical): Response
    {
        $ids = is_array($request->input('ids')) ? $request->input('ids') : [];
        $handle = fopen('php://temp', 'r+');
        assert($handle !== false);

        $exportedCount = 0;

        if ($canonical === 'students') {
            $canConsent = $this->canViewConsent($actor);
            $canEnroll = $this->canViewEnrollment($actor);
            $headers = ['identity_number', 'full_name', 'phone_wa', 'classroom', 'grade_level', 'is_active'];
            if ($canConsent) {
                $headers[] = 'biometric_consent';
            }
            if ($canEnroll) {
                $headers[] = 'face_embedding_count';
            }
            fputcsv($handle, $headers);

            $query = DB::table('users as u')
                ->join('user_roles as ur', 'ur.user_id', '=', 'u.id')
                ->join('roles as r', 'r.id', '=', 'ur.role_id')
                ->leftJoin('student_profiles as sp', 'sp.user_id', '=', 'u.id')
                ->leftJoin('classrooms as c', 'c.id', '=', 'sp.classroom_id')
                ->where('r.name', 'siswa')
                ->whereNull('u.deleted_at');

            $uuidIds = array_values(array_filter($ids, static fn ($v): bool => is_string($v) && Str::isUuid($v)));
            if ($uuidIds !== []) {
                $query->whereIn('u.id', $uuidIds);
            }

            $rows = $query
                ->select(['u.id', 'u.identity_number', 'u.full_name', 'u.phone_wa', 'u.photo_path', 'u.is_active', 'u.created_at', 'sp.classroom_id', 'sp.discipline_points', 'c.name as classroom_name', 'c.grade_level', 'c.academic_year_id'])
                ->orderBy('u.full_name')
                ->get();

            $hydrated = $this->hydrateStudents($rows->all(), $canConsent, $canEnroll);
            foreach ($hydrated as $item) {
                $csvRow = [
                    $item['identity_number'],
                    $item['full_name'],
                    $item['phone_wa'] ?? '',
                    $item['classroom_name'] ?? '',
                    $item['grade_level'] ?? '',
                    $item['is_active'] ? 'active' : 'inactive',
                ];
                if ($canConsent) {
                    $csvRow[] = $item['biometric_consent'] ? 'granted' : 'missing';
                }
                if ($canEnroll) {
                    $csvRow[] = (string) $item['face_embedding_count'];
                }
                fputcsv($handle, $csvRow);
                $exportedCount++;
            }
        } elseif ($canonical === 'teachers') {
            fputcsv($handle, ['identity_number', 'full_name', 'phone_wa', 'roles', 'is_active']);
            $query = DB::table('users as u')
                ->whereNull('u.deleted_at')
                ->whereExists(function ($sub): void {
                    $sub->select(DB::raw(1))
                        ->from('user_roles as ur')
                        ->join('roles as r', 'r.id', '=', 'ur.role_id')
                        ->whereColumn('ur.user_id', 'u.id')
                        ->whereIn('r.name', self::STAFF_ROLES);
                });
            $uuidIds = array_values(array_filter($ids, static fn ($v): bool => is_string($v) && Str::isUuid($v)));
            if ($uuidIds !== []) {
                $query->whereIn('u.id', $uuidIds);
            }
            $rows = $query->select(['u.id', 'u.identity_number', 'u.full_name', 'u.phone_wa', 'u.photo_path', 'u.is_active', 'u.created_at'])->orderBy('u.full_name')->get();
            foreach ($this->hydrateTeachers($rows->all(), false) as $item) {
                fputcsv($handle, [
                    $item['identity_number'],
                    $item['full_name'],
                    $item['phone_wa'] ?? '',
                    implode(';', $item['roles']),
                    $item['is_active'] ? 'active' : 'inactive',
                ]);
                $exportedCount++;
            }
        } elseif ($canonical === 'classrooms') {
            fputcsv($handle, ['id', 'grade_level', 'name', 'academic_year']);
            $rows = DB::table('classrooms as c')
                ->join('academic_years as ay', 'ay.id', '=', 'c.academic_year_id')
                ->when($ids !== [], fn ($q) => $q->whereIn('c.id', array_map('intval', $ids)))
                ->orderBy('c.name')
                ->get(['c.id', 'c.grade_level', 'c.name', 'ay.name as ay_name']);
            foreach ($rows as $row) {
                fputcsv($handle, [$row->id, $row->grade_level, $row->name, $row->ay_name]);
                $exportedCount++;
            }
        } elseif ($canonical === 'subjects') {
            fputcsv($handle, ['code', 'name']);
            $rows = DB::table('subjects')
                ->when($ids !== [], fn ($q) => $q->whereIn('id', array_map('intval', $ids)))
                ->orderBy('code')
                ->get(['code', 'name']);
            foreach ($rows as $row) {
                fputcsv($handle, [$row->code, $row->name]);
                $exportedCount++;
            }
        } else {
            fputcsv($handle, ['entity', 'exported_at']);
            fputcsv($handle, [$canonical, now()->toIso8601String()]);
        }

        rewind($handle);
        $csv = (string) stream_get_contents($handle);
        fclose($handle);

        AuditLogger::record($actor->id, "master.{$canonical}.exported_csv", $canonical, null, null, [
            'exported_count' => $exportedCount,
        ], $request);

        return response($csv, 200, [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Content-Disposition' => "attachment; filename=\"master-{$canonical}.csv\"",
            'Cache-Control' => 'no-store',
        ]);
    }

    // =========================================================================
    // Hydration & Query Helpers
    // =========================================================================

    /**
     * @param  list<object>  $rows
     * @return list<array<string, mixed>>
     */
    private function hydrateStudents(array $rows, bool $includeConsent, bool $includeEnrollment): array
    {
        if ($rows === []) {
            return [];
        }

        $ids = array_map(static fn (object $r): string => $r->id, $rows);

        $guardiansByStudent = DB::table('student_guardians as sg')
            ->join('users as gu', 'gu.id', '=', 'sg.guardian_user_id')
            ->whereIn('sg.student_id', $ids)
            ->whereNull('gu.deleted_at')
            ->select(['sg.student_id', 'gu.id', 'gu.full_name', 'gu.phone_wa', 'sg.relation', 'sg.is_primary'])
            ->get()
            ->groupBy('student_id');

        $consentsByUser = $includeConsent
            ? DB::table('consents')
                ->whereIn('user_id', $ids)
                ->whereNull('revoked_at')
                ->get(['user_id', 'type'])
                ->groupBy('user_id')
            : collect();

        $embeddingsByUser = $includeEnrollment
            ? DB::table('face_embeddings')
                ->whereIn('user_id', $ids)
                ->where('is_active', true)
                ->groupBy('user_id')
                ->selectRaw('user_id, COUNT(*)::int as cnt, MAX(model_version) as model_version')
                ->get()
                ->keyBy('user_id')
            : collect();

        $items = [];
        foreach ($rows as $row) {
            $guardians = ($guardiansByStudent[$row->id] ?? collect())->map(static fn ($g): array => [
                'id' => $g->id,
                'full_name' => $g->full_name,
                'phone_wa' => $g->phone_wa,
                'relation' => $g->relation,
                'is_primary' => (bool) $g->is_primary,
            ])->values()->all();

            $item = [
                'id' => $row->id,
                'identity_number' => $row->identity_number,
                'full_name' => $row->full_name,
                'phone_wa' => $row->phone_wa,
                'photo_path' => $row->photo_path,
                'is_active' => (bool) $row->is_active,
                'classroom_id' => $row->classroom_id !== null ? (int) $row->classroom_id : null,
                'classroom_name' => $row->classroom_name,
                'grade_level' => $row->grade_level,
                'academic_year_id' => $row->academic_year_id !== null ? (int) $row->academic_year_id : null,
                'discipline_points' => (int) ($row->discipline_points ?? 0),
                'guardians' => $guardians,
                'created_at' => $row->created_at,
            ];

            if ($includeConsent) {
                $activeTypes = ($consentsByUser[$row->id] ?? collect())->pluck('type')->all();
                $item['biometric_consent'] = in_array('BIOMETRIC', $activeTypes, true);
                $item['consents'] = [
                    'BIOMETRIC' => in_array('BIOMETRIC', $activeTypes, true),
                    'WA_NOTIFICATION' => in_array('WA_NOTIFICATION', $activeTypes, true),
                    'PHOTO_CAPTURE' => in_array('PHOTO_CAPTURE', $activeTypes, true),
                ];
            }

            if ($includeEnrollment) {
                $emb = $embeddingsByUser[$row->id] ?? null;
                $count = $emb !== null ? (int) $emb->cnt : 0;
                $item['face_embedding_count'] = $count;
                $item['is_enrolled'] = $count > 0;
                $item['model_version'] = $emb?->model_version;
            }

            $items[] = $item;
        }

        return $items;
    }

    /**
     * @param  list<object>  $rows
     * @return list<array<string, mixed>>
     */
    private function hydrateTeachers(array $rows, bool $includeEnrollment): array
    {
        if ($rows === []) {
            return [];
        }

        $ids = array_map(static fn (object $r): string => $r->id, $rows);

        $rolesByUser = DB::table('user_roles as ur')
            ->join('roles as r', 'r.id', '=', 'ur.role_id')
            ->whereIn('ur.user_id', $ids)
            ->orderBy('r.name')
            ->get(['ur.user_id', 'r.name'])
            ->groupBy('user_id');

        $scheduleCounts = DB::table('subject_schedules')
            ->whereIn('teacher_id', $ids)
            ->where('is_active', true)
            ->groupBy('teacher_id')
            ->selectRaw('teacher_id, COUNT(*)::int as cnt')
            ->pluck('cnt', 'teacher_id');

        $homerooms = DB::table('classrooms')
            ->whereIn('homeroom_teacher_id', $ids)
            ->get(['id', 'name', 'homeroom_teacher_id'])
            ->groupBy('homeroom_teacher_id');

        $embeddingsByUser = $includeEnrollment
            ? DB::table('face_embeddings')
                ->whereIn('user_id', $ids)
                ->where('is_active', true)
                ->groupBy('user_id')
                ->selectRaw('user_id, COUNT(*)::int as cnt, MAX(model_version) as model_version')
                ->get()
                ->keyBy('user_id')
            : collect();

        $items = [];
        foreach ($rows as $row) {
            $item = [
                'id' => $row->id,
                'identity_number' => $row->identity_number,
                'full_name' => $row->full_name,
                'phone_wa' => $row->phone_wa,
                'photo_path' => $row->photo_path,
                'is_active' => (bool) $row->is_active,
                'roles' => ($rolesByUser[$row->id] ?? collect())->pluck('name')->values()->all(),
                'schedule_count' => (int) ($scheduleCounts[$row->id] ?? 0),
                'homeroom_classrooms' => ($homerooms[$row->id] ?? collect())->map(static fn ($c): array => [
                    'id' => (int) $c->id,
                    'name' => $c->name,
                ])->values()->all(),
                'created_at' => $row->created_at,
            ];

            if ($includeEnrollment) {
                $emb = $embeddingsByUser[$row->id] ?? null;
                $count = $emb !== null ? (int) $emb->cnt : 0;
                $item['face_embedding_count'] = $count;
                $item['is_enrolled'] = $count > 0;
                $item['model_version'] = $emb?->model_version;
            }

            $items[] = $item;
        }

        return $items;
    }

    /**
     * @param  list<int>|null  $scopedClassroomIds
     * @return list<string>
     */
    private function duplicateSuspectUserIds(?array $scopedClassroomIds): array
    {
        $base = DB::table('users as u')
            ->join('user_roles as ur', 'ur.user_id', '=', 'u.id')
            ->join('roles as r', 'r.id', '=', 'ur.role_id')
            ->leftJoin('student_profiles as sp', 'sp.user_id', '=', 'u.id')
            ->where('r.name', 'siswa')
            ->where('u.is_active', true)
            ->whereNull('u.deleted_at');

        if ($scopedClassroomIds !== null) {
            if ($scopedClassroomIds === []) {
                return [];
            }
            $base->whereIn('sp.classroom_id', $scopedClassroomIds);
        }

        $students = $base->select(['u.id', 'u.full_name', 'u.phone_wa'])->get();

        $byName = [];
        $byPhone = [];
        foreach ($students as $s) {
            $normName = strtolower(trim((string) preg_replace('/\s+/', ' ', (string) $s->full_name)));
            if ($normName !== '') {
                $byName[$normName][] = $s->id;
            }
            $normPhone = $this->normalizePhone((string) ($s->phone_wa ?? ''));
            if ($normPhone !== '') {
                $byPhone[$normPhone][] = $s->id;
            }
        }

        $suspects = [];
        foreach ($byName as $ids) {
            if (count($ids) > 1) {
                foreach ($ids as $id) {
                    $suspects[$id] = true;
                }
            }
        }
        foreach ($byPhone as $ids) {
            if (count($ids) > 1) {
                foreach ($ids as $id) {
                    $suspects[$id] = true;
                }
            }
        }

        return array_keys($suspects);
    }

    /**
     * @param  list<int>|null  $scopedClassroomIds
     */
    private function countDuplicateSuspects(?array $scopedClassroomIds): int
    {
        return count($this->duplicateSuspectUserIds($scopedClassroomIds));
    }

    private function hasScheduleConflict(
        int $semesterId,
        int $classroomId,
        string $teacherId,
        int $dayOfWeek,
        int $jpStart,
        int $jpEnd,
        ?int $ignoreId = null,
    ): bool {
        $query = DB::table('subject_schedules')
            ->where('semester_id', $semesterId)
            ->where('day_of_week', $dayOfWeek)
            ->where('jp_start', '<=', $jpEnd)
            ->where('jp_end', '>=', $jpStart)
            ->where(function ($sub) use ($classroomId, $teacherId): void {
                $sub->where('classroom_id', $classroomId)
                    ->orWhere('teacher_id', $teacherId);
            });

        if ($ignoreId !== null) {
            $query->where('id', '<>', $ignoreId);
        }

        return $query->exists();
    }

    private function resolveEntity(string $entity): ?string
    {
        return self::ENTITY_MAP[strtolower(trim($entity))] ?? null;
    }

    private function canReadMaster(User $user): bool
    {
        return $user->hasPermission('master.manage') || $user->hasPermission('master.view');
    }

    private function canViewConsent(User $user): bool
    {
        return $user->hasPermission('consent.manage') || $user->hasPermission('consent.view');
    }

    private function canViewEnrollment(User $user): bool
    {
        return $user->hasPermission('enrollment.manage') || $user->hasPermission('enrollment.view');
    }

    /**
     * Returns null for school-wide roles; otherwise an explicit list of allowed classroom IDs (11 §3).
     *
     * @return list<int>|null
     */
    private function scopedClassroomIds(User $user): ?array
    {
        if ($user->hasPermission('master.manage')
            || $user->hasRole('kepala_sekolah')
            || $user->hasRole('guru_piket')
            || $user->hasRole('guru_bk')) {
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
        }

        if ($user->hasRole('guru_mapel') || $user->hasRole('wali_kelas')) {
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

    private function applyActiveStatusFilter(object $query, string $column, mixed $status): void
    {
        if (! is_string($status) || trim($status) === '') {
            return;
        }

        $normalized = strtolower(trim($status));
        if (in_array($normalized, ['active', 'aktif', 'true', '1'], true)) {
            $query->where($column, true);
        } elseif (in_array($normalized, ['inactive', 'nonaktif', 'false', '0'], true)) {
            $query->where($column, false);
        }
    }

    /**
     * @param  array<string, string>  $allowlist
     * @return array{0: string, 1: string}
     */
    private function resolveSort(Request $request, array $allowlist, string $defaultCol, string $defaultDir): array
    {
        $sort = strtolower(trim((string) $request->query('sort', '')));
        $dir = strtolower(trim((string) $request->query('dir', $defaultDir)));

        $col = $allowlist[$sort] ?? $defaultCol;
        $direction = $dir === 'desc' ? 'desc' : 'asc';

        return [$col, $direction];
    }

    private function escapeLike(string $value): string
    {
        return str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $value);
    }

    private function normalizePhone(string $raw): string
    {
        $digits = (string) preg_replace('/[^0-9]/', '', $raw);
        if ($digits === '') {
            return '';
        }
        if (str_starts_with($digits, '0')) {
            $digits = '62'.substr($digits, 1);
        }

        return substr($digits, 0, 20);
    }

    /**
     * @param  list<array<string, mixed>>  $items
     */
    private function paginatedResponse(string $entity, array $items, int $page, int $perPage, int $total): JsonResponse
    {
        return $this->jsonResponse([
            'data' => $items,
            'meta' => [
                'entity' => $entity,
                'page' => $page,
                'per_page' => $perPage,
                'total' => $total,
                'last_page' => max(1, (int) ceil($total / $perPage)),
            ],
        ]);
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
