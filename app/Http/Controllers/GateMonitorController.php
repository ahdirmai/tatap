<?php

namespace App\Http\Controllers;

use App\Services\AuditLogger;
use App\Support\ApiError;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Live gate monitor, late reasons, and late follow-up tracking (F-13, MON-01, RBAC-03).
 */
class GateMonitorController extends Controller
{
    public function feed(Request $request): JsonResponse
    {
        $user = $request->user();

        $validated = $request->validate([
            'date' => ['sometimes', 'date_format:Y-m-d'],
            'classroom_id' => ['sometimes', 'integer', 'min:1'],
            'limit' => ['sometimes', 'integer', 'min:1', 'max:100'],
        ]);

        $tz = $this->schoolTimezone();
        $date = $validated['date'] ?? now($tz)->toDateString();
        $limit = (int) ($validated['limit'] ?? 20);
        $classroomId = isset($validated['classroom_id']) ? (int) $validated['classroom_id'] : null;

        $isSatpamMinimal = $user->hasRole('satpam')
            && ! $user->hasRole('kepala_sekolah')
            && ! $user->hasRole('guru_piket')
            && ! $user->hasRole('guru_bk')
            && ! $user->hasRole('operator_tu')
            && ! $user->hasRole('wali_kelas');

        $hasSchoolWide = $user->hasRole('kepala_sekolah')
            || $user->hasRole('guru_piket')
            || $user->hasRole('guru_bk')
            || $user->hasRole('operator_tu')
            || $user->hasRole('satpam');

        $allowedClassroomIds = null;
        if (! $hasSchoolWide && $user->hasRole('wali_kelas')) {
            $allowedClassroomIds = DB::table('classrooms')
                ->where('homeroom_teacher_id', $user->id)
                ->pluck('id')
                ->map(static fn ($id): int => (int) $id)
                ->all();

            if ($classroomId !== null && ! in_array($classroomId, $allowedClassroomIds, true)) {
                return ApiError::response('FORBIDDEN', 'Anda tidak memiliki akses ke rombel tersebut.', 403);
            }
        }

        // 1. Live gate events for target date.
        $eventsQuery = DB::table('gate_events as ge')
            ->join('users as u', 'u.id', '=', 'ge.user_id')
            ->leftJoin('student_profiles as sp', 'sp.user_id', '=', 'u.id')
            ->leftJoin('classrooms as c', 'c.id', '=', 'sp.classroom_id')
            ->leftJoin('devices as d', 'd.id', '=', 'ge.device_id')
            ->where('ge.attended_on', $date);

        if ($allowedClassroomIds !== null) {
            if ($allowedClassroomIds === []) {
                $eventsQuery->whereRaw('1 = 0');
            } else {
                $eventsQuery->whereIn('sp.classroom_id', $allowedClassroomIds);
            }
        }
        if ($classroomId !== null) {
            $eventsQuery->where('sp.classroom_id', $classroomId);
        }

        $events = $eventsQuery
            ->orderByDesc('ge.occurred_at')
            ->limit($limit)
            ->select([
                'ge.id',
                'ge.user_id',
                'ge.direction',
                'ge.method',
                'ge.status',
                'ge.gate_pass_id',
                'ge.occurred_at',
                'ge.synced_offline',
                'u.full_name',
                'c.id as classroom_id',
                'c.name as classroom_name',
                'd.code as device_code',
                'd.name as device_name',
            ])
            ->get()
            ->map(static function (object $e) use ($isSatpamMinimal): array {
                $base = [
                    'id' => $e->id,
                    'user_id' => $e->user_id,
                    'full_name' => $e->full_name,
                    'classroom_name' => $e->classroom_name,
                    'direction' => $e->direction,
                    'method' => $e->method,
                    'status' => $e->status,
                    'device_code' => $e->device_code,
                    'occurred_at' => Carbon::parse($e->occurred_at)->toIso8601String(),
                ];

                if (! $isSatpamMinimal) {
                    $base['classroom_id'] = $e->classroom_id !== null ? (int) $e->classroom_id : null;
                    $base['device_name'] = $e->device_name;
                    $base['gate_pass_id'] = $e->gate_pass_id;
                    $base['synced_offline'] = (bool) $e->synced_offline;
                }

                return $base;
            })
            ->values()
            ->all();

        // 2. Summary counts from attendance_days + BOLOS_JP from lesson_attendances.
        $summary = [
            'HADIR' => 0,
            'TERLAMBAT' => 0,
            'BELUM_HADIR' => 0,
            'IZIN' => 0,
            'SAKIT' => 0,
            'ALPHA' => 0,
            'DISPENSASI' => 0,
            'BOLOS_JP' => 0,
        ];

        $attQuery = DB::table('attendance_days as ad')
            ->join('users as u', 'u.id', '=', 'ad.user_id')
            ->leftJoin('student_profiles as sp', 'sp.user_id', '=', 'u.id')
            ->where('ad.attendance_date', $date)
            ->where('u.is_active', true)
            ->whereNull('u.deleted_at');

        if ($allowedClassroomIds !== null) {
            if ($allowedClassroomIds === []) {
                $attQuery->whereRaw('1 = 0');
            } else {
                $attQuery->whereIn(DB::raw('COALESCE(ad.classroom_id, sp.classroom_id)'), $allowedClassroomIds);
            }
        }
        if ($classroomId !== null) {
            $attQuery->whereRaw('COALESCE(ad.classroom_id, sp.classroom_id) = ?', [$classroomId]);
        }

        $grouped = (clone $attQuery)
            ->select('ad.day_status', DB::raw('COUNT(*) as total'))
            ->groupBy('ad.day_status')
            ->pluck('total', 'day_status');

        $recordedCount = 0;
        foreach ($grouped as $status => $count) {
            if (array_key_exists($status, $summary)) {
                $summary[$status] = (int) $count;
                $recordedCount += (int) $count;
            }
        }

        // Count active students in scope who don't yet have an attendance_days row as BELUM_HADIR.
        $studentCountQuery = DB::table('student_profiles as sp')
            ->join('users as u', 'u.id', '=', 'sp.user_id')
            ->where('u.is_active', true)
            ->whereNull('u.deleted_at');

        if ($allowedClassroomIds !== null) {
            if ($allowedClassroomIds === []) {
                $studentCountQuery->whereRaw('1 = 0');
            } else {
                $studentCountQuery->whereIn('sp.classroom_id', $allowedClassroomIds);
            }
        }
        if ($classroomId !== null) {
            $studentCountQuery->where('sp.classroom_id', $classroomId);
        }

        $totalActiveStudents = $studentCountQuery->count();
        if ($totalActiveStudents > $recordedCount) {
            $summary['BELUM_HADIR'] += ($totalActiveStudents - $recordedCount);
        }

        // Distinct students with BOLOS_JP today.
        $bolosQuery = DB::table('lesson_attendances as la')
            ->join('teaching_sessions as ts', 'ts.id', '=', 'la.session_id')
            ->join('subject_schedules as ss', 'ss.id', '=', 'ts.schedule_id')
            ->where('ts.session_date', $date)
            ->where('la.status', 'BOLOS_JP');

        if ($allowedClassroomIds !== null) {
            if ($allowedClassroomIds === []) {
                $bolosQuery->whereRaw('1 = 0');
            } else {
                $bolosQuery->whereIn('ss.classroom_id', $allowedClassroomIds);
            }
        }
        if ($classroomId !== null) {
            $bolosQuery->where('ss.classroom_id', $classroomId);
        }

        $summary['BOLOS_JP'] = (int) $bolosQuery->distinct('la.student_id')->count('la.student_id');

        // 3. Late students list (strictly stripped for satpam per 11 §3 & RBAC-03).
        $lateQuery = DB::table('attendance_days as ad')
            ->join('users as u', 'u.id', '=', 'ad.user_id')
            ->leftJoin('student_profiles as sp', 'sp.user_id', '=', 'u.id')
            ->leftJoin('classrooms as c', 'c.id', '=', DB::raw('COALESCE(ad.classroom_id, sp.classroom_id)'))
            ->where('ad.attendance_date', $date)
            ->where('ad.day_status', 'TERLAMBAT');

        if ($allowedClassroomIds !== null) {
            if ($allowedClassroomIds === []) {
                $lateQuery->whereRaw('1 = 0');
            } else {
                $lateQuery->whereIn(DB::raw('COALESCE(ad.classroom_id, sp.classroom_id)'), $allowedClassroomIds);
            }
        }
        if ($classroomId !== null) {
            $lateQuery->whereRaw('COALESCE(ad.classroom_id, sp.classroom_id) = ?', [$classroomId]);
        }

        $lateStudents = $lateQuery
            ->orderByDesc('ad.late_minutes')
            ->orderBy('u.full_name')
            ->select([
                'ad.id as attendance_day_id',
                'ad.user_id',
                'u.full_name',
                'c.id as classroom_id',
                'c.name as classroom_name',
                'ad.day_status',
                'ad.first_in_at',
                'ad.late_minutes',
                'ad.late_reason',
                'ad.late_reason_by',
                'ad.late_handled_at',
                'ad.late_handled_by',
                'sp.discipline_points',
            ])
            ->get()
            ->map(static function (object $row) use ($isSatpamMinimal): array {
                $base = [
                    'attendance_day_id' => $row->attendance_day_id,
                    'user_id' => $row->user_id,
                    'full_name' => $row->full_name,
                    'classroom_name' => $row->classroom_name,
                    'day_status' => $row->day_status,
                    'first_in_at' => $row->first_in_at !== null ? Carbon::parse($row->first_in_at)->toIso8601String() : null,
                    'late_minutes' => (int) $row->late_minutes,
                ];

                if (! $isSatpamMinimal) {
                    $base['classroom_id'] = $row->classroom_id !== null ? (int) $row->classroom_id : null;
                    $base['late_reason'] = $row->late_reason;
                    $base['late_reason_by'] = $row->late_reason_by;
                    $base['late_handled_at'] = $row->late_handled_at !== null ? Carbon::parse($row->late_handled_at)->toIso8601String() : null;
                    $base['late_handled_by'] = $row->late_handled_by;
                    $base['discipline_points'] = (int) ($row->discipline_points ?? 0);
                }

                return $base;
            })
            ->values()
            ->all();

        return response()->json([
            'data' => [
                'date' => $date,
                'generated_at' => now()->toIso8601String(),
                'minimal_view' => $isSatpamMinimal,
                'summary' => $summary,
                'events' => $events,
                'late_students' => $lateStudents,
            ],
        ])->header('Cache-Control', 'no-store');
    }

    public function storeLateReason(Request $request): JsonResponse
    {
        $user = $request->user();

        if (! $request->filled('late_reason') && $request->filled('reason')) {
            $request->merge(['late_reason' => $request->input('reason')]);
        }

        $validated = $request->validate([
            'attendance_day_id' => ['required_without:student_id', 'uuid'],
            'student_id' => ['required_without:attendance_day_id', 'uuid'],
            'date' => ['sometimes', 'date_format:Y-m-d'],
            'late_reason' => ['required', 'string', 'min:5', 'max:120'],
        ]);

        $tz = $this->schoolTimezone();
        $today = now($tz)->toDateString();

        $row = isset($validated['attendance_day_id'])
            ? DB::table('attendance_days')->where('id', $validated['attendance_day_id'])->first()
            : DB::table('attendance_days')
                ->where('user_id', $validated['student_id'])
                ->where('attendance_date', $validated['date'] ?? $today)
                ->first();

        if ($row === null) {
            return ApiError::response('ATTENDANCE_NOT_FOUND', 'Data presensi harian tidak ditemukan.', 404);
        }

        if ((string) $row->attendance_date !== $today && ! $user->hasPermission('attendance.correct.history')) {
            return ApiError::response(
                'CORRECTION_WINDOW_EXCEEDED',
                'Pencatatan alasan keterlambatan hanya diperbolehkan untuk tanggal hari ini.',
                403,
            );
        }

        if (! $this->canActOnStudent($user, $row->user_id, $row->classroom_id)) {
            return ApiError::response('FORBIDDEN', 'Siswa berada di luar scope rombel Anda.', 403);
        }

        if ($row->day_status !== 'TERLAMBAT' && (int) $row->late_minutes <= 0) {
            return ApiError::response('NOT_LATE_ATTENDANCE', 'Alasan keterlambatan hanya dapat dicatat pada status TERLAMBAT.', 422);
        }

        $before = [
            'late_reason' => $row->late_reason,
            'late_reason_by' => $row->late_reason_by,
        ];

        $now = now();
        DB::table('attendance_days')->where('id', $row->id)->update([
            'late_reason' => trim($validated['late_reason']),
            'late_reason_by' => $user->id,
            'updated_at' => $now,
        ]);

        $after = [
            'late_reason' => trim($validated['late_reason']),
            'late_reason_by' => $user->id,
        ];

        AuditLogger::record(
            $user->id,
            'gate.late_reason',
            'attendance_days',
            $row->id,
            $before,
            $after,
            $request,
        );

        return response()->json([
            'data' => [
                'id' => $row->id,
                'user_id' => $row->user_id,
                'attendance_date' => (string) $row->attendance_date,
                'day_status' => $row->day_status,
                'late_minutes' => (int) $row->late_minutes,
                'late_reason' => $after['late_reason'],
                'late_reason_by' => $after['late_reason_by'],
                'late_handled_at' => $row->late_handled_at !== null ? Carbon::parse($row->late_handled_at)->toIso8601String() : null,
                'late_handled_by' => $row->late_handled_by,
            ],
        ])->header('Cache-Control', 'no-store');
    }

    public function markLateFollowup(Request $request, string $id): JsonResponse
    {
        if (! Str::isUuid($id)) {
            return ApiError::response('ATTENDANCE_NOT_FOUND', 'Data presensi harian tidak ditemukan.', 404);
        }

        $user = $request->user();

        $validated = $request->validate([
            'late_reason' => ['sometimes', 'nullable', 'string', 'min:5', 'max:120'],
        ]);

        $row = DB::table('attendance_days')->where('id', $id)->first();
        if ($row === null) {
            return ApiError::response('ATTENDANCE_NOT_FOUND', 'Data presensi harian tidak ditemukan.', 404);
        }

        $tz = $this->schoolTimezone();
        $today = now($tz)->toDateString();

        if ((string) $row->attendance_date !== $today && ! $user->hasPermission('attendance.correct.history')) {
            return ApiError::response(
                'CORRECTION_WINDOW_EXCEEDED',
                'Tindak lanjut keterlambatan hanya diperbolehkan untuk tanggal hari ini.',
                403,
            );
        }

        if (! $this->canActOnStudent($user, $row->user_id, $row->classroom_id)) {
            return ApiError::response('FORBIDDEN', 'Siswa berada di luar scope rombel Anda.', 403);
        }

        $before = [
            'late_reason' => $row->late_reason,
            'late_handled_at' => $row->late_handled_at,
            'late_handled_by' => $row->late_handled_by,
        ];

        $now = now();
        $patch = [
            'late_handled_at' => $now,
            'late_handled_by' => $user->id,
            'updated_at' => $now,
        ];

        if (isset($validated['late_reason'])) {
            $patch['late_reason'] = trim($validated['late_reason']);
            $patch['late_reason_by'] = $user->id;
        }

        DB::table('attendance_days')->where('id', $row->id)->update($patch);

        $fresh = DB::table('attendance_days')->where('id', $row->id)->first();
        $after = [
            'late_reason' => $fresh->late_reason,
            'late_handled_at' => Carbon::parse($fresh->late_handled_at)->toIso8601String(),
            'late_handled_by' => $fresh->late_handled_by,
        ];

        AuditLogger::record(
            $user->id,
            'attendance.late_followup',
            'attendance_days',
            $row->id,
            $before,
            $after,
            $request,
        );

        return response()->json([
            'data' => [
                'id' => $fresh->id,
                'user_id' => $fresh->user_id,
                'attendance_date' => (string) $fresh->attendance_date,
                'day_status' => $fresh->day_status,
                'late_minutes' => (int) $fresh->late_minutes,
                'late_reason' => $fresh->late_reason,
                'late_reason_by' => $fresh->late_reason_by,
                'late_handled_at' => Carbon::parse($fresh->late_handled_at)->toIso8601String(),
                'late_handled_by' => $fresh->late_handled_by,
            ],
        ])->header('Cache-Control', 'no-store');
    }

    private function canActOnStudent(object $user, string $studentId, ?int $snapshotClassroomId): bool
    {
        if ($user->hasRole('guru_piket') || $user->hasRole('kepala_sekolah')) {
            return true;
        }

        $classroomId = $snapshotClassroomId
            ?? DB::table('student_profiles')->where('user_id', $studentId)->value('classroom_id');

        if ($classroomId === null) {
            return false;
        }

        return DB::table('classrooms')
            ->where('id', (int) $classroomId)
            ->where('homeroom_teacher_id', $user->id)
            ->exists();
    }

    private function schoolTimezone(): string
    {
        return (string) (DB::table('school_settings')->where('id', 1)->value('timezone') ?: 'Asia/Jakarta');
    }
}
