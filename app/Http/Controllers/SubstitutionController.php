<?php

namespace App\Http\Controllers;

use App\Services\AuditLogger;
use App\Support\ApiError;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Substitute teacher (inval) assignments (F-05, INVAL-01/02, RBAC-02).
 */
class SubstitutionController extends Controller
{
    private const STAFF_TEACHER_ROLES = ['guru_mapel', 'wali_kelas', 'guru_piket', 'guru_bk', 'kepala_sekolah'];

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        if ($user === null || (! $user->hasPermission('inval.view') && ! $user->hasPermission('inval.manage'))) {
            return ApiError::response('FORBIDDEN', 'Anda tidak memiliki izin untuk melihat daftar guru pengganti.', 403);
        }

        $validated = $request->validate([
            'date' => ['sometimes', 'date_format:Y-m-d'],
            'from' => ['sometimes', 'date_format:Y-m-d'],
            'to' => ['sometimes', 'date_format:Y-m-d'],
            'classroom_id' => ['sometimes', 'integer', 'min:1'],
            'teacher_id' => ['sometimes', 'uuid'],
            'substitute_teacher_id' => ['sometimes', 'uuid'],
        ]);

        $query = DB::table('schedule_substitutions as sub')
            ->join('subject_schedules as ss', 'ss.id', '=', 'sub.schedule_id')
            ->join('subjects as subj', 'subj.id', '=', 'ss.subject_id')
            ->join('classrooms as c', 'c.id', '=', 'ss.classroom_id')
            ->join('users as orig_t', 'orig_t.id', '=', 'ss.teacher_id')
            ->join('users as sub_t', 'sub_t.id', '=', 'sub.substitute_teacher_id')
            ->join('users as creator', 'creator.id', '=', 'sub.created_by')
            ->leftJoin('teaching_sessions as ts', function ($join): void {
                $join->on('ts.schedule_id', '=', 'sub.schedule_id')
                    ->on('ts.session_date', '=', 'sub.date');
            });

        // Row-level scoping (11 §3): operator_tu, guru_piket, kepala_sekolah see school-wide;
        // wali_kelas and guru_mapel see homeroom or own schedules/substitutions.
        $hasSchoolWide = $user->hasRole('operator_tu')
            || $user->hasRole('guru_piket')
            || $user->hasRole('kepala_sekolah');

        if (! $hasSchoolWide) {
            $homeroomIds = DB::table('classrooms')
                ->where('homeroom_teacher_id', $user->id)
                ->pluck('id')
                ->all();

            $query->where(function ($q) use ($user, $homeroomIds): void {
                $q->where('ss.teacher_id', $user->id)
                    ->orWhere('sub.substitute_teacher_id', $user->id);

                if ($homeroomIds !== []) {
                    $q->orWhereIn('ss.classroom_id', $homeroomIds);
                }
            });
        }

        if (isset($validated['date'])) {
            $query->where('sub.date', $validated['date']);
        } else {
            if (isset($validated['from'])) {
                $query->where('sub.date', '>=', $validated['from']);
            }
            if (isset($validated['to'])) {
                $query->where('sub.date', '<=', $validated['to']);
            }
        }

        if (isset($validated['classroom_id'])) {
            $query->where('ss.classroom_id', (int) $validated['classroom_id']);
        }
        if (isset($validated['teacher_id'])) {
            $query->where('ss.teacher_id', $validated['teacher_id']);
        }
        if (isset($validated['substitute_teacher_id'])) {
            $query->where('sub.substitute_teacher_id', $validated['substitute_teacher_id']);
        }

        $rows = $query
            ->orderByDesc('sub.date')
            ->orderBy('ss.jp_start')
            ->select([
                'sub.id',
                'sub.schedule_id',
                'sub.date',
                'sub.reason',
                'sub.created_at',
                'ss.day_of_week',
                'ss.jp_start',
                'ss.jp_end',
                'ss.start_time',
                'ss.end_time',
                'ss.room',
                'subj.id as subject_id',
                'subj.code as subject_code',
                'subj.name as subject_name',
                'c.id as classroom_id',
                'c.name as classroom_name',
                'orig_t.id as original_teacher_id',
                'orig_t.full_name as original_teacher_name',
                'sub_t.id as substitute_teacher_id',
                'sub_t.full_name as substitute_teacher_name',
                'creator.id as created_by_id',
                'creator.full_name as created_by_name',
                'ts.id as session_id',
                'ts.opened_at as session_opened_at',
                'ts.closed_at as session_closed_at',
            ])
            ->get()
            ->map(fn (object $r): array => $this->formatRow($r))
            ->values()
            ->all();

        return response()->json(['data' => $rows])
            ->header('Cache-Control', 'no-store');
    }

    public function store(Request $request): JsonResponse
    {
        $user = $request->user();

        $validated = $request->validate([
            'schedule_id' => ['required', 'integer', 'min:1'],
            'date' => ['required', 'date_format:Y-m-d'],
            'substitute_teacher_id' => ['required', 'uuid'],
            'reason' => ['nullable', 'string', 'max:500'],
        ]);

        $schedule = DB::table('subject_schedules')
            ->where('id', (int) $validated['schedule_id'])
            ->where('is_active', true)
            ->first();

        if ($schedule === null) {
            return ApiError::response('SCHEDULE_NOT_FOUND', 'Jadwal pelajaran aktif tidak ditemukan.', 404);
        }

        $date = $validated['date'];
        $dayOfWeek = Carbon::createFromFormat('Y-m-d', $date)->dayOfWeekIso;
        if ($dayOfWeek !== (int) $schedule->day_of_week) {
            return ApiError::response(
                'SCHEDULE_DAY_MISMATCH',
                'Tanggal yang dipilih tidak sesuai dengan hari jadwal pelajaran.',
                422,
            );
        }

        $subTeacherId = $validated['substitute_teacher_id'];
        if ($subTeacherId === $schedule->teacher_id) {
            return ApiError::response('SAME_TEACHER', 'Guru pengganti tidak boleh sama dengan guru pengampu asli.', 422);
        }

        $subTeacher = DB::table('users')
            ->where('id', $subTeacherId)
            ->where('is_active', true)
            ->whereNull('deleted_at')
            ->first();

        if ($subTeacher === null) {
            return ApiError::response('INVALID_SUBSTITUTE_TEACHER', 'Guru pengganti tidak ditemukan atau tidak aktif.', 422);
        }

        $hasTeacherRole = DB::table('user_roles')
            ->join('roles', 'roles.id', '=', 'user_roles.role_id')
            ->where('user_roles.user_id', $subTeacherId)
            ->whereIn('roles.name', self::STAFF_TEACHER_ROLES)
            ->exists();

        if (! $hasTeacherRole) {
            return ApiError::response('INVALID_SUBSTITUTE_TEACHER', 'Pengguna yang dipilih bukan guru/staf pengajar.', 422);
        }

        if (DB::table('schedule_substitutions')->where('schedule_id', $schedule->id)->where('date', $date)->exists()) {
            return ApiError::response('SUBSTITUTION_EXISTS', 'Penugasan guru pengganti untuk jadwal dan tanggal ini sudah ada.', 409);
        }

        if (DB::table('teaching_sessions')->where('schedule_id', $schedule->id)->where('session_date', $date)->exists()) {
            return ApiError::response('SESSION_ALREADY_OPENED', 'Sesi mengajar untuk jadwal ini sudah dibuka pada tanggal tersebut.', 409);
        }

        // Double-booking check (INVAL-02): check substitute's own schedules & other substitutions on same date/slot.
        if ($this->hasTeacherConflict($subTeacherId, $schedule, $date)) {
            return ApiError::response(
                'TEACHER_SCHEDULE_CONFLICT',
                'Guru pengganti bentrok dengan jadwal mengajar atau penugasan inval lain pada jam yang sama.',
                409,
            );
        }

        $id = (string) Str::uuid();
        DB::table('schedule_substitutions')->insert([
            'id' => $id,
            'schedule_id' => $schedule->id,
            'date' => $date,
            'substitute_teacher_id' => $subTeacherId,
            'reason' => $validated['reason'] ?? null,
            'created_by' => $user->id,
            'created_at' => now(),
        ]);

        $joined = $this->findJoinedById($id);

        AuditLogger::record(
            $user->id,
            'substitution.create',
            'schedule_substitutions',
            $id,
            null,
            $joined,
            $request,
        );

        return response()->json(['data' => $joined], 201)
            ->header('Cache-Control', 'no-store');
    }

    public function destroy(Request $request, string $id): JsonResponse|Response
    {
        if (! Str::isUuid($id)) {
            return ApiError::response('SUBSTITUTION_NOT_FOUND', 'Penugasan inval tidak ditemukan.', 404);
        }

        $existing = DB::table('schedule_substitutions')->where('id', $id)->first();
        if ($existing === null) {
            return ApiError::response('SUBSTITUTION_NOT_FOUND', 'Penugasan inval tidak ditemukan.', 404);
        }

        $closedSession = DB::table('teaching_sessions')
            ->where('schedule_id', $existing->schedule_id)
            ->where('session_date', $existing->date)
            ->whereNotNull('closed_at')
            ->exists();

        if ($closedSession) {
            return ApiError::response(
                'SESSION_ALREADY_CLOSED',
                'Penugasan inval tidak dapat dicabut karena sesi mengajar sudah ditutup.',
                409,
            );
        }

        $before = $this->findJoinedById($id);
        DB::table('schedule_substitutions')->where('id', $id)->delete();

        AuditLogger::record(
            $request->user()->id,
            'substitution.revoke',
            'schedule_substitutions',
            $id,
            $before,
            null,
            $request,
        );

        return response()->noContent()->header('Cache-Control', 'no-store');
    }

    private function hasTeacherConflict(string $teacherId, object $targetSchedule, string $date): bool
    {
        // 1. Check teacher's own schedules in the same semester & day_of_week overlapping JP or time
        //    (unless that schedule is already substituted away on $date).
        $ownSchedules = DB::table('subject_schedules as ss')
            ->leftJoin('schedule_substitutions as out_sub', function ($join) use ($date): void {
                $join->on('out_sub.schedule_id', '=', 'ss.id')
                    ->where('out_sub.date', '=', $date);
            })
            ->where('ss.semester_id', $targetSchedule->semester_id)
            ->where('ss.day_of_week', $targetSchedule->day_of_week)
            ->where('ss.teacher_id', $teacherId)
            ->where('ss.is_active', true)
            ->whereNull('out_sub.id')
            ->select('ss.jp_start', 'ss.jp_end', 'ss.start_time', 'ss.end_time')
            ->get();

        foreach ($ownSchedules as $s) {
            if ($this->slotsOverlap($targetSchedule, $s)) {
                return true;
            }
        }

        // 2. Check other substitutions already assigned to this teacher on the same date.
        $otherSubs = DB::table('schedule_substitutions as sub')
            ->join('subject_schedules as ss', 'ss.id', '=', 'sub.schedule_id')
            ->where('sub.date', $date)
            ->where('sub.substitute_teacher_id', $teacherId)
            ->select('ss.jp_start', 'ss.jp_end', 'ss.start_time', 'ss.end_time')
            ->get();

        foreach ($otherSubs as $s) {
            if ($this->slotsOverlap($targetSchedule, $s)) {
                return true;
            }
        }

        return false;
    }

    private function slotsOverlap(object $a, object $b): bool
    {
        $jpOverlap = (int) $a->jp_start <= (int) $b->jp_end && (int) $b->jp_start <= (int) $a->jp_end;
        $aStart = substr((string) $a->start_time, 0, 5);
        $aEnd = substr((string) $a->end_time, 0, 5);
        $bStart = substr((string) $b->start_time, 0, 5);
        $bEnd = substr((string) $b->end_time, 0, 5);
        $timeOverlap = $aStart < $bEnd && $bStart < $aEnd;

        return $jpOverlap || $timeOverlap;
    }

    /**
     * @return array<string, mixed>|null
     */
    private function findJoinedById(string $id): ?array
    {
        $row = DB::table('schedule_substitutions as sub')
            ->join('subject_schedules as ss', 'ss.id', '=', 'sub.schedule_id')
            ->join('subjects as subj', 'subj.id', '=', 'ss.subject_id')
            ->join('classrooms as c', 'c.id', '=', 'ss.classroom_id')
            ->join('users as orig_t', 'orig_t.id', '=', 'ss.teacher_id')
            ->join('users as sub_t', 'sub_t.id', '=', 'sub.substitute_teacher_id')
            ->join('users as creator', 'creator.id', '=', 'sub.created_by')
            ->leftJoin('teaching_sessions as ts', function ($join): void {
                $join->on('ts.schedule_id', '=', 'sub.schedule_id')
                    ->on('ts.session_date', '=', 'sub.date');
            })
            ->where('sub.id', $id)
            ->select([
                'sub.id',
                'sub.schedule_id',
                'sub.date',
                'sub.reason',
                'sub.created_at',
                'ss.day_of_week',
                'ss.jp_start',
                'ss.jp_end',
                'ss.start_time',
                'ss.end_time',
                'ss.room',
                'subj.id as subject_id',
                'subj.code as subject_code',
                'subj.name as subject_name',
                'c.id as classroom_id',
                'c.name as classroom_name',
                'orig_t.id as original_teacher_id',
                'orig_t.full_name as original_teacher_name',
                'sub_t.id as substitute_teacher_id',
                'sub_t.full_name as substitute_teacher_name',
                'creator.id as created_by_id',
                'creator.full_name as created_by_name',
                'ts.id as session_id',
                'ts.opened_at as session_opened_at',
                'ts.closed_at as session_closed_at',
            ])
            ->first();

        return $row !== null ? $this->formatRow($row) : null;
    }

    /**
     * @return array<string, mixed>
     */
    private function formatRow(object $r): array
    {
        return [
            'id' => $r->id,
            'schedule_id' => (int) $r->schedule_id,
            'date' => (string) $r->date,
            'reason' => $r->reason,
            'created_at' => Carbon::parse($r->created_at)->toIso8601String(),
            'schedule' => [
                'id' => (int) $r->schedule_id,
                'day_of_week' => (int) $r->day_of_week,
                'jp_start' => (int) $r->jp_start,
                'jp_end' => (int) $r->jp_end,
                'start_time' => substr((string) $r->start_time, 0, 5),
                'end_time' => substr((string) $r->end_time, 0, 5),
                'room' => $r->room,
            ],
            'subject' => [
                'id' => (int) $r->subject_id,
                'code' => $r->subject_code,
                'name' => $r->subject_name,
            ],
            'classroom' => [
                'id' => (int) $r->classroom_id,
                'name' => $r->classroom_name,
            ],
            'original_teacher' => [
                'id' => $r->original_teacher_id,
                'full_name' => $r->original_teacher_name,
            ],
            'substitute_teacher' => [
                'id' => $r->substitute_teacher_id,
                'full_name' => $r->substitute_teacher_name,
            ],
            'created_by' => [
                'id' => $r->created_by_id,
                'full_name' => $r->created_by_name,
            ],
            'session' => $r->session_id !== null ? [
                'id' => $r->session_id,
                'opened_at' => Carbon::parse($r->session_opened_at)->toIso8601String(),
                'closed_at' => $r->session_closed_at !== null ? Carbon::parse($r->session_closed_at)->toIso8601String() : null,
            ] : null,
        ];
    }
}
