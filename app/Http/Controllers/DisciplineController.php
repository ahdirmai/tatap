<?php

namespace App\Http\Controllers;

use App\Services\AuditLogger;
use App\Support\ApiError;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

/**
 * Early warning radar (D-05), violation ledger, bolos follow-ups, and SP 1-3 issuance
 * (F-18, F-20, F-22; EW-01, BOLOS-01, SP-01, PR-02).
 */
class DisciplineController extends Controller
{
    public function earlyWarning(Request $request): JsonResponse
    {
        $user = $request->user();

        $validated = $request->validate([
            'classroom_id' => ['sometimes', 'integer', 'min:1'],
            'from' => ['sometimes', 'date_format:Y-m-d'],
            'to' => ['sometimes', 'date_format:Y-m-d'],
            'alpha_threshold' => ['sometimes', 'integer', 'min:1', 'max:100'],
            'late_threshold' => ['sometimes', 'integer', 'min:1', 'max:100'],
            'bolos_threshold' => ['sometimes', 'integer', 'min:1', 'max:100'],
            'points_threshold' => ['sometimes', 'integer', 'min:1', 'max:500'],
        ]);

        // Per D-05: kepala_sekolah and guru_bk get school-wide read-only mode;
        // wali_kelas stays strictly scoped to homeroom classrooms.
        $isSchoolWide = $user->hasRole('kepala_sekolah') || $user->hasRole('guru_bk');
        $readOnly = $isSchoolWide && ! $user->hasRole('wali_kelas');

        $allowedClassroomIds = null;
        if (! $isSchoolWide) {
            $allowedClassroomIds = DB::table('classrooms')
                ->where('homeroom_teacher_id', $user->id)
                ->pluck('id')
                ->map(static fn ($id): int => (int) $id)
                ->all();

            if (isset($validated['classroom_id']) && ! in_array((int) $validated['classroom_id'], $allowedClassroomIds, true)) {
                return ApiError::response('FORBIDDEN', 'Rombel berada di luar scope perwalian Anda.', 403);
            }
        }

        $tz = $this->schoolTimezone();
        $activeSemester = DB::table('semesters')->where('is_active', true)->first();
        $from = $validated['from'] ?? ($activeSemester !== null ? (string) $activeSemester->starts_on : now($tz)->subDays(30)->toDateString());
        $to = $validated['to'] ?? ($activeSemester !== null ? (string) $activeSemester->ends_on : now($tz)->toDateString());

        $alphaThreshold = (int) ($validated['alpha_threshold'] ?? 3);
        $lateThreshold = (int) ($validated['late_threshold'] ?? 5);
        $bolosThreshold = (int) ($validated['bolos_threshold'] ?? 1);
        $pointsThreshold = (int) ($validated['points_threshold'] ?? 25);

        $studentsQuery = DB::table('student_profiles as sp')
            ->join('users as u', 'u.id', '=', 'sp.user_id')
            ->leftJoin('classrooms as c', 'c.id', '=', 'sp.classroom_id')
            ->where('u.is_active', true)
            ->whereNull('u.deleted_at');

        if ($allowedClassroomIds !== null) {
            if ($allowedClassroomIds === []) {
                $studentsQuery->whereRaw('1 = 0');
            } else {
                $studentsQuery->whereIn('sp.classroom_id', $allowedClassroomIds);
            }
        }
        if (isset($validated['classroom_id'])) {
            $studentsQuery->where('sp.classroom_id', (int) $validated['classroom_id']);
        }

        $students = $studentsQuery
            ->select([
                'u.id as student_id',
                'u.identity_number',
                'u.full_name',
                'sp.classroom_id',
                'c.name as classroom_name',
                'c.grade_level',
                'sp.discipline_points',
            ])
            ->get();

        $studentIds = $students->pluck('student_id')->all();
        if ($studentIds === []) {
            return response()->json([
                'data' => [],
                'meta' => [
                    'scope' => $isSchoolWide ? 'SCHOOL' : 'HOMEROOM',
                    'read_only' => $readOnly,
                    'from' => $from,
                    'to' => $to,
                    'thresholds' => [
                        'alpha' => $alphaThreshold,
                        'late' => $lateThreshold,
                        'bolos' => $bolosThreshold,
                        'discipline_points' => $pointsThreshold,
                    ],
                    'total' => 0,
                ],
            ])->header('Cache-Control', 'no-store');
        }

        $attCounts = DB::table('attendance_days')
            ->whereIn('user_id', $studentIds)
            ->whereBetween('attendance_date', [$from, $to])
            ->whereIn('day_status', ['ALPHA', 'TERLAMBAT'])
            ->select('user_id', 'day_status', DB::raw('COUNT(*) as total'))
            ->groupBy('user_id', 'day_status')
            ->get();

        $alphaByStudent = [];
        $lateByStudent = [];
        foreach ($attCounts as $row) {
            if ($row->day_status === 'ALPHA') {
                $alphaByStudent[$row->user_id] = (int) $row->total;
            } elseif ($row->day_status === 'TERLAMBAT') {
                $lateByStudent[$row->user_id] = (int) $row->total;
            }
        }

        $bolosByStudent = DB::table('lesson_attendances as la')
            ->join('teaching_sessions as ts', 'ts.id', '=', 'la.session_id')
            ->whereIn('la.student_id', $studentIds)
            ->whereBetween('ts.session_date', [$from, $to])
            ->where('la.status', 'BOLOS_JP')
            ->select('la.student_id', DB::raw('COUNT(*) as total'))
            ->groupBy('la.student_id')
            ->pluck('total', 'la.student_id')
            ->all();

        $latestSpByStudent = DB::table('warning_letters')
            ->whereIn('student_id', $studentIds)
            ->select('student_id', DB::raw('MAX(level) as max_level'))
            ->groupBy('student_id')
            ->pluck('max_level', 'student_id')
            ->all();

        $flagged = [];
        foreach ($students as $s) {
            $alpha = (int) ($alphaByStudent[$s->student_id] ?? 0);
            $late = (int) ($lateByStudent[$s->student_id] ?? 0);
            $bolos = (int) ($bolosByStudent[$s->student_id] ?? 0);
            $points = (int) $s->discipline_points;

            $triggers = [];
            if ($alpha >= $alphaThreshold) {
                $triggers[] = 'ALPHA';
            }
            if ($late >= $lateThreshold) {
                $triggers[] = 'LATE';
            }
            if ($bolos >= $bolosThreshold) {
                $triggers[] = 'BOLOS_JP';
            }
            if ($points >= $pointsThreshold) {
                $triggers[] = 'DISCIPLINE_POINTS';
            }

            if ($triggers === []) {
                continue;
            }

            if ($points >= 75 || $alpha >= 6 || $bolos >= 3) {
                $severity = 'CRITICAL';
                $severityRank = 3;
            } elseif ($points >= 50 || $alpha >= 5 || $bolos >= 2) {
                $severity = 'HIGH';
                $severityRank = 2;
            } else {
                $severity = 'WARNING';
                $severityRank = 1;
            }

            $flagged[] = [
                'student_id' => $s->student_id,
                'identity_number' => $s->identity_number,
                'full_name' => $s->full_name,
                'classroom_id' => $s->classroom_id !== null ? (int) $s->classroom_id : null,
                'classroom_name' => $s->classroom_name,
                'grade_level' => $s->grade_level,
                'severity' => $severity,
                '_rank' => $severityRank,
                'triggers' => $triggers,
                'breakdown' => [
                    'alpha_count' => $alpha,
                    'late_count' => $late,
                    'bolos_count' => $bolos,
                    'discipline_points' => $points,
                ],
                'latest_sp_level' => (int) ($latestSpByStudent[$s->student_id] ?? 0),
            ];
        }

        usort($flagged, static function (array $a, array $b): int {
            return ($b['_rank'] <=> $a['_rank'])
                ?: ($b['breakdown']['discipline_points'] <=> $a['breakdown']['discipline_points'])
                ?: ($b['breakdown']['bolos_count'] <=> $a['breakdown']['bolos_count'])
                ?: ($b['breakdown']['alpha_count'] <=> $a['breakdown']['alpha_count']);
        });

        $flagged = array_map(static function (array $item): array {
            unset($item['_rank']);

            return $item;
        }, $flagged);

        return response()->json([
            'data' => $flagged,
            'meta' => [
                'scope' => $isSchoolWide ? 'SCHOOL' : 'HOMEROOM',
                'read_only' => $readOnly,
                'from' => $from,
                'to' => $to,
                'thresholds' => [
                    'alpha' => $alphaThreshold,
                    'late' => $lateThreshold,
                    'bolos' => $bolosThreshold,
                    'discipline_points' => $pointsThreshold,
                ],
                'total' => count($flagged),
            ],
        ])->header('Cache-Control', 'no-store');
    }

    public function violationsIndex(Request $request): JsonResponse
    {
        $user = $request->user();
        if ($user === null || (! $user->hasPermission('violation.view') && ! $user->hasPermission('violation.manage'))) {
            return ApiError::response('FORBIDDEN', 'Anda tidak memiliki izin untuk melihat data pelanggaran.', 403);
        }

        $validated = $request->validate([
            'student_id' => ['sometimes', 'uuid'],
            'classroom_id' => ['sometimes', 'integer', 'min:1'],
            'include_voided' => ['sometimes', 'boolean'],
        ]);

        $allowedClassroomIds = $this->allowedDisciplineClassroomIds($user);
        if ($allowedClassroomIds !== null && isset($validated['classroom_id']) && ! in_array((int) $validated['classroom_id'], $allowedClassroomIds, true)) {
            return ApiError::response('FORBIDDEN', 'Rombel berada di luar scope Anda.', 403);
        }

        $query = DB::table('violations as v')
            ->join('violation_types as vt', 'vt.id', '=', 'v.violation_type_id')
            ->join('users as stu', 'stu.id', '=', 'v.student_id')
            ->join('users as rec', 'rec.id', '=', 'v.recorded_by')
            ->leftJoin('users as voider', 'voider.id', '=', 'v.voided_by')
            ->leftJoin('student_profiles as sp', 'sp.user_id', '=', 'stu.id')
            ->leftJoin('classrooms as c', 'c.id', '=', 'sp.classroom_id');

        if ($allowedClassroomIds !== null) {
            if ($allowedClassroomIds === []) {
                $query->whereRaw('1 = 0');
            } else {
                $query->whereIn('sp.classroom_id', $allowedClassroomIds);
            }
        }
        if (isset($validated['student_id'])) {
            $query->where('v.student_id', $validated['student_id']);
        }
        if (isset($validated['classroom_id'])) {
            $query->where('sp.classroom_id', (int) $validated['classroom_id']);
        }
        if (array_key_exists('include_voided', $validated) && ! $validated['include_voided']) {
            $query->whereNull('v.voided_at');
        }

        $violations = $query
            ->orderByDesc('v.occurred_at')
            ->limit(200)
            ->select([
                'v.id',
                'v.student_id',
                'v.violation_type_id',
                'v.source_type',
                'v.source_id',
                'v.points',
                'v.occurred_at',
                'v.note',
                'v.recorded_by',
                'v.voided_at',
                'v.voided_by',
                'v.created_at',
                'vt.code as violation_code',
                'vt.name as violation_name',
                'stu.full_name as student_name',
                'stu.identity_number as student_identity',
                'c.id as classroom_id',
                'c.name as classroom_name',
                'rec.full_name as recorded_by_name',
                'voider.full_name as voided_by_name',
            ])
            ->get()
            ->map(static fn (object $r): array => [
                'id' => $r->id,
                'student_id' => $r->student_id,
                'student_name' => $r->student_name,
                'student_identity' => $r->student_identity,
                'classroom_id' => $r->classroom_id !== null ? (int) $r->classroom_id : null,
                'classroom_name' => $r->classroom_name,
                'violation_type_id' => (int) $r->violation_type_id,
                'violation_code' => $r->violation_code,
                'violation_name' => $r->violation_name,
                'source_type' => $r->source_type,
                'source_id' => $r->source_id,
                'points' => (int) $r->points,
                'occurred_at' => Carbon::parse($r->occurred_at)->toIso8601String(),
                'note' => $r->note,
                'recorded_by' => $r->recorded_by,
                'recorded_by_name' => $r->recorded_by_name,
                'is_voided' => $r->voided_at !== null,
                'voided_at' => $r->voided_at !== null ? Carbon::parse($r->voided_at)->toIso8601String() : null,
                'voided_by' => $r->voided_by,
                'voided_by_name' => $r->voided_by_name,
                'created_at' => Carbon::parse($r->created_at)->toIso8601String(),
            ])
            ->values()
            ->all();

        $violationTypes = DB::table('violation_types')
            ->where('is_active', true)
            ->orderBy('points')
            ->orderBy('name')
            ->get()
            ->map(static fn (object $vt): array => [
                'id' => (int) $vt->id,
                'code' => $vt->code,
                'name' => $vt->name,
                'points' => (int) $vt->points,
            ])
            ->values()
            ->all();

        $totalsQuery = DB::table('student_profiles as sp')
            ->join('users as u', 'u.id', '=', 'sp.user_id')
            ->leftJoin('classrooms as c', 'c.id', '=', 'sp.classroom_id')
            ->where('u.is_active', true)
            ->whereNull('u.deleted_at');

        if ($allowedClassroomIds !== null) {
            if ($allowedClassroomIds === []) {
                $totalsQuery->whereRaw('1 = 0');
            } else {
                $totalsQuery->whereIn('sp.classroom_id', $allowedClassroomIds);
            }
        }
        if (isset($validated['student_id'])) {
            $totalsQuery->where('sp.user_id', $validated['student_id']);
        } else {
            $totalsQuery->where('sp.discipline_points', '>', 0);
        }

        $studentTotals = $totalsQuery
            ->orderByDesc('sp.discipline_points')
            ->limit(100)
            ->select('u.id as student_id', 'u.full_name as student_name', 'c.name as classroom_name', 'sp.discipline_points')
            ->get()
            ->map(static fn (object $s): array => [
                'student_id' => $s->student_id,
                'student_name' => $s->student_name,
                'classroom_name' => $s->classroom_name,
                'discipline_points' => (int) $s->discipline_points,
            ])
            ->values()
            ->all();

        return response()->json([
            'data' => $violations,
            'violation_types' => $violationTypes,
            'student_totals' => $studentTotals,
        ])->header('Cache-Control', 'no-store');
    }

    public function storeViolation(Request $request): JsonResponse
    {
        $user = $request->user();

        $validated = $request->validate([
            'student_id' => ['required', 'uuid'],
            'violation_type_id' => ['required', 'integer', 'min:1'],
            'source_type' => ['sometimes', 'string', Rule::in(['GATE_EVENT', 'LESSON_ATTENDANCE', 'MANUAL'])],
            'source_id' => ['sometimes', 'nullable', 'uuid'],
            'occurred_at' => ['sometimes', 'date'],
            'note' => ['sometimes', 'nullable', 'string', 'max:1000'],
        ]);

        $student = DB::table('users as u')
            ->join('user_roles as ur', 'ur.user_id', '=', 'u.id')
            ->join('roles as r', 'r.id', '=', 'ur.role_id')
            ->where('u.id', $validated['student_id'])
            ->where('u.is_active', true)
            ->whereNull('u.deleted_at')
            ->where('r.name', 'siswa')
            ->select('u.id', 'u.full_name')
            ->first();

        if ($student === null) {
            return ApiError::response('STUDENT_NOT_FOUND', 'Siswa aktif tidak ditemukan.', 404);
        }

        $vt = DB::table('violation_types')
            ->where('id', (int) $validated['violation_type_id'])
            ->where('is_active', true)
            ->first();

        if ($vt === null) {
            return ApiError::response('VIOLATION_TYPE_NOT_FOUND', 'Jenis pelanggaran aktif tidak ditemukan.', 404);
        }

        $id = (string) Str::uuid();
        $now = now();
        $occurredAt = isset($validated['occurred_at']) ? Carbon::parse($validated['occurred_at']) : $now;
        $sourceType = $validated['source_type'] ?? 'MANUAL';
        $points = (int) $vt->points;
        $newTotalPoints = 0;

        DB::transaction(function () use (
            $id,
            $student,
            $vt,
            $sourceType,
            $validated,
            $points,
            $occurredAt,
            $now,
            $user,
            $request,
            &$newTotalPoints
        ): void {
            DB::table('violations')->insert([
                'id' => $id,
                'student_id' => $student->id,
                'violation_type_id' => $vt->id,
                'source_type' => $sourceType,
                'source_id' => $validated['source_id'] ?? null,
                'points' => $points,
                'occurred_at' => $occurredAt,
                'note' => isset($validated['note']) ? trim((string) $validated['note']) : null,
                'recorded_by' => $user->id,
                'created_at' => $now,
            ]);

            $affected = DB::table('student_profiles')
                ->where('user_id', $student->id)
                ->increment('discipline_points', $points);

            if ($affected === 0) {
                DB::table('student_profiles')->insert([
                    'user_id' => $student->id,
                    'classroom_id' => null,
                    'discipline_points' => $points,
                    'created_at' => $now,
                ]);
            }

            $newTotalPoints = (int) DB::table('student_profiles')
                ->where('user_id', $student->id)
                ->value('discipline_points');

            AuditLogger::record(
                $user->id,
                'violation.create',
                'violations',
                $id,
                null,
                [
                    'id' => $id,
                    'student_id' => $student->id,
                    'violation_type_id' => (int) $vt->id,
                    'violation_code' => $vt->code,
                    'points' => $points,
                    'student_discipline_points' => $newTotalPoints,
                    'note' => $validated['note'] ?? null,
                ],
                $request,
            );
        });

        return response()->json([
            'data' => [
                'id' => $id,
                'student_id' => $student->id,
                'student_name' => $student->full_name,
                'violation_type_id' => (int) $vt->id,
                'violation_code' => $vt->code,
                'violation_name' => $vt->name,
                'source_type' => $sourceType,
                'source_id' => $validated['source_id'] ?? null,
                'points' => $points,
                'occurred_at' => $occurredAt->toIso8601String(),
                'note' => isset($validated['note']) ? trim((string) $validated['note']) : null,
                'recorded_by' => $user->id,
                'is_voided' => false,
                'student_discipline_points' => $newTotalPoints,
            ],
        ], 201)->header('Cache-Control', 'no-store');
    }

    public function voidViolation(Request $request, string $id): JsonResponse
    {
        if (! Str::isUuid($id)) {
            return ApiError::response('VIOLATION_NOT_FOUND', 'Data pelanggaran tidak ditemukan.', 404);
        }

        $user = $request->user();

        $validated = $request->validate([
            'reason' => ['sometimes', 'nullable', 'string', 'max:500'],
        ]);

        $result = DB::transaction(function () use ($id, $user, $validated, $request): array {
            $violation = DB::table('violations')->where('id', $id)->lockForUpdate()->first();
            if ($violation === null) {
                return ['error' => ApiError::response('VIOLATION_NOT_FOUND', 'Data pelanggaran tidak ditemukan.', 404)];
            }

            if ($violation->voided_at !== null) {
                return ['error' => ApiError::response('VIOLATION_ALREADY_VOIDED', 'Pelanggaran sudah dibatalkan (void) sebelumnya.', 409)];
            }

            $now = now();
            $before = [
                'voided_at' => null,
                'voided_by' => null,
                'points' => (int) $violation->points,
            ];

            // Never hard-delete violations; mark voided_at/voided_by and decrement cached points.
            DB::table('violations')->where('id', $violation->id)->update([
                'voided_at' => $now,
                'voided_by' => $user->id,
            ]);

            DB::statement(
                'UPDATE student_profiles SET discipline_points = GREATEST(0, discipline_points - ?) WHERE user_id = ?',
                [(int) $violation->points, $violation->student_id],
            );

            $updatedPoints = (int) (DB::table('student_profiles')
                ->where('user_id', $violation->student_id)
                ->value('discipline_points') ?? 0);

            $after = [
                'voided_at' => $now->toIso8601String(),
                'voided_by' => $user->id,
                'void_reason' => $validated['reason'] ?? null,
                'student_discipline_points' => $updatedPoints,
            ];

            AuditLogger::record(
                $user->id,
                'violation.void',
                'violations',
                $violation->id,
                $before,
                $after,
                $request,
            );

            return [
                'data' => [
                    'id' => $violation->id,
                    'student_id' => $violation->student_id,
                    'points' => (int) $violation->points,
                    'is_voided' => true,
                    'voided_at' => $now->toIso8601String(),
                    'voided_by' => $user->id,
                    'student_discipline_points' => $updatedPoints,
                ],
            ];
        });

        if (isset($result['error'])) {
            return $result['error'];
        }

        return response()->json(['data' => $result['data']])
            ->header('Cache-Control', 'no-store');
    }

    public function storeBolosFollowup(Request $request): JsonResponse
    {
        $user = $request->user();

        $validated = $request->validate([
            'lesson_attendance_id' => ['required', 'uuid'],
            'action' => ['sometimes', 'string', 'max:60'],
            'note' => ['required', 'string', 'min:5', 'max:1000'],
            'violation_type_id' => ['sometimes', 'nullable', 'integer', 'min:1'],
        ]);

        $la = DB::table('lesson_attendances as la')
            ->join('teaching_sessions as ts', 'ts.id', '=', 'la.session_id')
            ->where('la.id', $validated['lesson_attendance_id'])
            ->select('la.*', 'ts.session_date')
            ->first();

        if ($la === null) {
            return ApiError::response('LESSON_ATTENDANCE_NOT_FOUND', 'Data presensi JP tidak ditemukan.', 404);
        }

        if ($la->status !== 'BOLOS_JP') {
            return ApiError::response('NOT_BOLOS_CASE', 'Tindak lanjut hanya berlaku untuk kasus berstatus BOLOS_JP.', 422);
        }

        $actionType = $validated['action'] ?? 'KONSELING_TINDAK_LANJUT';
        $note = trim($validated['note']);
        $now = now();
        $createdViolationId = null;

        DB::transaction(function () use (
            $la,
            $actionType,
            $note,
            $validated,
            $now,
            $user,
            $request,
            &$createdViolationId
        ): void {
            $before = ['note' => $la->note];
            $appendedNote = $la->note !== null && trim((string) $la->note) !== ''
                ? trim((string) $la->note).' | ['.$actionType.'] '.$note
                : '['.$actionType.'] '.$note;

            DB::table('lesson_attendances')->where('id', $la->id)->update([
                'note' => $appendedNote,
            ]);

            if (! empty($validated['violation_type_id'])) {
                $vt = DB::table('violation_types')
                    ->where('id', (int) $validated['violation_type_id'])
                    ->where('is_active', true)
                    ->first();

                if ($vt !== null) {
                    $createdViolationId = (string) Str::uuid();
                    DB::table('violations')->insert([
                        'id' => $createdViolationId,
                        'student_id' => $la->student_id,
                        'violation_type_id' => $vt->id,
                        'source_type' => 'LESSON_ATTENDANCE',
                        'source_id' => $la->id,
                        'points' => (int) $vt->points,
                        'occurred_at' => $now,
                        'note' => $note,
                        'recorded_by' => $user->id,
                        'created_at' => $now,
                    ]);

                    DB::table('student_profiles')
                        ->where('user_id', $la->student_id)
                        ->increment('discipline_points', (int) $vt->points);
                }
            }

            AuditLogger::record(
                $user->id,
                'bolos.followup',
                'bolos_followup',
                $la->id,
                $before,
                [
                    'lesson_attendance_id' => $la->id,
                    'student_id' => $la->student_id,
                    'session_date' => (string) $la->session_date,
                    'action' => $actionType,
                    'note' => $note,
                    'violation_id' => $createdViolationId,
                ],
                $request,
            );
        });

        return response()->json([
            'data' => [
                'lesson_attendance_id' => $la->id,
                'student_id' => $la->student_id,
                'action' => $actionType,
                'note' => $note,
                'violation_id' => $createdViolationId,
                'followed_up_by' => $user->id,
                'followed_up_at' => $now->toIso8601String(),
            ],
        ], 201)->header('Cache-Control', 'no-store');
    }

    public function warningLettersIndex(Request $request): JsonResponse
    {
        $user = $request->user();
        if ($user === null
            || (! $user->hasPermission('violation.view')
                && ! $user->hasPermission('sp.issue')
                && ! $user->hasPermission('violation.manage'))) {
            return ApiError::response('FORBIDDEN', 'Anda tidak memiliki izin untuk melihat daftar Surat Peringatan.', 403);
        }

        $validated = $request->validate([
            'student_id' => ['sometimes', 'uuid'],
            'level' => ['sometimes', 'integer', 'in:1,2,3'],
        ]);

        $allowedClassroomIds = $this->allowedDisciplineClassroomIds($user);

        $query = DB::table('warning_letters as wl')
            ->join('users as stu', 'stu.id', '=', 'wl.student_id')
            ->join('users as issuer', 'issuer.id', '=', 'wl.issued_by')
            ->leftJoin('student_profiles as sp', 'sp.user_id', '=', 'stu.id')
            ->leftJoin('classrooms as c', 'c.id', '=', 'sp.classroom_id');

        if ($allowedClassroomIds !== null) {
            if ($allowedClassroomIds === []) {
                $query->whereRaw('1 = 0');
            } else {
                $query->whereIn('sp.classroom_id', $allowedClassroomIds);
            }
        }
        if (isset($validated['student_id'])) {
            $query->where('wl.student_id', $validated['student_id']);
        }
        if (isset($validated['level'])) {
            $query->where('wl.level', (int) $validated['level']);
        }

        $rows = $query
            ->orderByDesc('wl.issued_at')
            ->select([
                'wl.id',
                'wl.student_id',
                'wl.level',
                'wl.issued_at',
                'wl.pdf_path',
                'wl.verification_code',
                'wl.issued_by',
                'stu.full_name as student_name',
                'stu.identity_number as student_identity',
                'c.id as classroom_id',
                'c.name as classroom_name',
                'sp.discipline_points',
                'issuer.full_name as issued_by_name',
            ])
            ->get()
            ->map(static fn (object $r): array => [
                'id' => $r->id,
                'student_id' => $r->student_id,
                'student_name' => $r->student_name,
                'student_identity' => $r->student_identity,
                'classroom_id' => $r->classroom_id !== null ? (int) $r->classroom_id : null,
                'classroom_name' => $r->classroom_name,
                'discipline_points' => (int) ($r->discipline_points ?? 0),
                'level' => (int) $r->level,
                'issued_at' => Carbon::parse($r->issued_at)->toIso8601String(),
                'verification_code' => $r->verification_code,
                'verify_url' => url('/verify/'.$r->verification_code),
                'issued_by' => $r->issued_by,
                'issued_by_name' => $r->issued_by_name,
            ])
            ->values()
            ->all();

        return response()->json(['data' => $rows])
            ->header('Cache-Control', 'no-store');
    }

    public function storeWarningLetter(Request $request): JsonResponse
    {
        $user = $request->user();

        $validated = $request->validate([
            'student_id' => ['required', 'uuid'],
            'level' => ['required', 'integer', 'in:1,2,3'],
            'note' => ['sometimes', 'nullable', 'string', 'max:1000'],
        ]);

        $student = DB::table('users as u')
            ->join('user_roles as ur', 'ur.user_id', '=', 'u.id')
            ->join('roles as r', 'r.id', '=', 'ur.role_id')
            ->leftJoin('student_profiles as sp', 'sp.user_id', '=', 'u.id')
            ->leftJoin('classrooms as c', 'c.id', '=', 'sp.classroom_id')
            ->where('u.id', $validated['student_id'])
            ->where('u.is_active', true)
            ->whereNull('u.deleted_at')
            ->where('r.name', 'siswa')
            ->select([
                'u.id',
                'u.full_name',
                'u.identity_number',
                'c.id as classroom_id',
                'c.name as classroom_name',
                'sp.discipline_points',
            ])
            ->first();

        if ($student === null) {
            return ApiError::response('STUDENT_NOT_FOUND', 'Siswa aktif tidak ditemukan.', 404);
        }

        $id = (string) Str::uuid();
        $level = (int) $validated['level'];
        $verificationCode = 'TATAP-SP-'.strtoupper((string) Str::ulid());
        $now = now();

        $settings = DB::table('school_settings')->where('id', 1)->first();
        $schoolName = (string) ($settings?->school_name ?: 'TATAP School');
        $principalName = $settings?->principal_name;

        DB::transaction(function () use (
            $id,
            $student,
            $level,
            $verificationCode,
            $now,
            $user,
            $validated,
            $request
        ): void {
            DB::table('warning_letters')->insert([
                'id' => $id,
                'student_id' => $student->id,
                'level' => $level,
                'issued_at' => $now,
                'verification_code' => $verificationCode,
                'issued_by' => $user->id,
            ]);

            $recipient = DB::table('student_guardians as sg')
                ->join('users as g', 'g.id', '=', 'sg.guardian_user_id')
                ->where('sg.student_id', $student->id)
                ->whereNotNull('g.phone_wa')
                ->orderByDesc('sg.is_primary')
                ->value('g.phone_wa') ?: 'guardian-unassigned';

            DB::table('notifications_outbox')->insertOrIgnore([
                'id' => (string) Str::uuid(),
                'channel' => 'WA',
                'provider' => 'WAHA',
                'recipient' => (string) $recipient,
                'template' => 'SP_ISSUED',
                'payload' => json_encode([
                    'warning_letter_id' => $id,
                    'student_id' => $student->id,
                    'level' => $level,
                    'verification_code' => $verificationCode,
                    'issued_at' => $now->toIso8601String(),
                ], JSON_UNESCAPED_UNICODE),
                'status' => 'PENDING',
                'dedupe_key' => 'sp_issued:'.$id,
                'scheduled_at' => $now,
                'created_at' => $now,
            ]);

            AuditLogger::record(
                $user->id,
                'warning_letter.issue',
                'warning_letters',
                $id,
                null,
                [
                    'id' => $id,
                    'student_id' => $student->id,
                    'level' => $level,
                    'verification_code' => $verificationCode,
                    'discipline_points' => (int) ($student->discipline_points ?? 0),
                    'note' => $validated['note'] ?? null,
                ],
                $request,
            );
        });

        $verifyUrl = url('/verify/'.$verificationCode);

        return response()->json([
            'data' => [
                'id' => $id,
                'student_id' => $student->id,
                'student_name' => $student->full_name,
                'classroom_name' => $student->classroom_name,
                'level' => $level,
                'issued_at' => $now->toIso8601String(),
                'verification_code' => $verificationCode,
                'verify_url' => $verifyUrl,
                'issued_by' => $user->id,
                'printable' => [
                    'template' => 'PR-02',
                    'school_name' => $schoolName,
                    'principal_name' => $principalName,
                    'letter_title' => 'Surat Peringatan '.$level.' (SP-'.$level.')',
                    'student_name' => $student->full_name,
                    'student_identity' => $student->identity_number,
                    'classroom_name' => $student->classroom_name,
                    'discipline_points' => (int) ($student->discipline_points ?? 0),
                    'level' => $level,
                    'note' => $validated['note'] ?? null,
                    'issued_at' => $now->toIso8601String(),
                    'issued_by_name' => $user->full_name,
                    'verification_code' => $verificationCode,
                    'verify_url' => $verifyUrl,
                ],
            ],
        ], 201)->header('Cache-Control', 'no-store');
    }

    /**
     * @return list<int>|null null means school-wide
     */
    private function allowedDisciplineClassroomIds(object $user): ?array
    {
        if ($user->hasRole('guru_bk')
            || $user->hasRole('kepala_sekolah')
            || $user->hasRole('guru_piket')
            || $user->hasRole('operator_tu')) {
            return null;
        }

        return DB::table('classrooms')
            ->where('homeroom_teacher_id', $user->id)
            ->pluck('id')
            ->map(static fn ($id): int => (int) $id)
            ->all();
    }

    private function schoolTimezone(): string
    {
        return (string) (DB::table('school_settings')->where('id', 1)->value('timezone') ?: 'Asia/Jakarta');
    }
}
