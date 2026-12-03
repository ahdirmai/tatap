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
 * Audited attendance corrections with server-enforced date windows (F-14, CORR-01/02).
 */
class AttendanceCorrectionController extends Controller
{
    private const DAY_STATUSES = ['BELUM_HADIR', 'HADIR', 'TERLAMBAT', 'IZIN', 'SAKIT', 'ALPHA', 'DISPENSASI'];

    private const LESSON_STATUSES = ['HADIR', 'SAKIT', 'IZIN', 'ALPHA', 'BOLOS_JP', 'DISPENSASI'];

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        if ($user === null
            || (! $user->hasPermission('attendance.correct.today')
                && ! $user->hasPermission('attendance.correct.history')
                && ! $user->hasPermission('audit.view'))) {
            return ApiError::response('FORBIDDEN', 'Anda tidak memiliki izin untuk melihat koreksi presensi.', 403);
        }

        $validated = $request->validate([
            'date' => ['sometimes', 'date_format:Y-m-d'],
            'from' => ['sometimes', 'date_format:Y-m-d'],
            'to' => ['sometimes', 'date_format:Y-m-d'],
            'student_id' => ['sometimes', 'uuid'],
            'target_type' => ['sometimes', 'string', Rule::in(['ATTENDANCE_DAY', 'LESSON_ATTENDANCE', 'GATE_EVENT'])],
        ]);

        $tz = $this->schoolTimezone();
        $date = $validated['date'] ?? now($tz)->toDateString();

        $hasSchoolWide = $user->hasRole('kepala_sekolah')
            || $user->hasRole('guru_piket')
            || $user->hasRole('operator_tu')
            || $user->hasRole('super_admin');

        $homeroomIds = null;
        if (! $hasSchoolWide && $user->hasRole('wali_kelas')) {
            $homeroomIds = DB::table('classrooms')
                ->where('homeroom_teacher_id', $user->id)
                ->pluck('id')
                ->map(static fn ($id): int => (int) $id)
                ->all();
        }

        $corrQuery = DB::table('attendance_corrections as ac')
            ->join('users as actor', 'actor.id', '=', 'ac.corrected_by')
            ->leftJoin('attendance_days as ad', function ($join): void {
                $join->on('ad.id', '=', 'ac.target_id')
                    ->where('ac.target_type', '=', 'ATTENDANCE_DAY');
            })
            ->leftJoin('lesson_attendances as la', function ($join): void {
                $join->on('la.id', '=', 'ac.target_id')
                    ->where('ac.target_type', '=', 'LESSON_ATTENDANCE');
            })
            ->leftJoin('teaching_sessions as ts', 'ts.id', '=', 'la.session_id')
            ->leftJoin('users as stu', 'stu.id', '=', DB::raw('COALESCE(ad.user_id, la.student_id)'))
            ->leftJoin('student_profiles as sp', 'sp.user_id', '=', 'stu.id')
            ->leftJoin('classrooms as c', 'c.id', '=', DB::raw('COALESCE(ad.classroom_id, sp.classroom_id)'));

        if ($homeroomIds !== null) {
            if ($homeroomIds === []) {
                $corrQuery->whereRaw('1 = 0');
            } else {
                $corrQuery->whereIn(DB::raw('COALESCE(ad.classroom_id, sp.classroom_id)'), $homeroomIds);
            }
        }

        if (isset($validated['target_type'])) {
            $corrQuery->where('ac.target_type', $validated['target_type']);
        }
        if (isset($validated['student_id'])) {
            $corrQuery->whereRaw('COALESCE(ad.user_id, la.student_id) = ?', [$validated['student_id']]);
        }
        if (isset($validated['from'])) {
            $corrQuery->whereRaw('COALESCE(ad.attendance_date, ts.session_date) >= ?', [$validated['from']]);
        }
        if (isset($validated['to'])) {
            $corrQuery->whereRaw('COALESCE(ad.attendance_date, ts.session_date) <= ?', [$validated['to']]);
        }

        $corrections = $corrQuery
            ->orderByDesc('ac.corrected_at')
            ->limit(100)
            ->select([
                'ac.id',
                'ac.target_type',
                'ac.target_id',
                'ac.old_value',
                'ac.new_value',
                'ac.reason',
                'ac.corrected_by',
                'ac.corrected_at',
                'actor.full_name as corrected_by_name',
                'stu.id as student_id',
                'stu.full_name as student_name',
                'c.name as classroom_name',
                DB::raw('COALESCE(ad.attendance_date, ts.session_date) as target_date'),
            ])
            ->get()
            ->map(static fn (object $r): array => [
                'id' => $r->id,
                'target_type' => $r->target_type,
                'target_id' => $r->target_id,
                'student_id' => $r->student_id,
                'student_name' => $r->student_name,
                'classroom_name' => $r->classroom_name,
                'target_date' => $r->target_date,
                'old_value' => is_string($r->old_value) ? json_decode($r->old_value, true) : $r->old_value,
                'new_value' => is_string($r->new_value) ? json_decode($r->new_value, true) : $r->new_value,
                'reason' => $r->reason,
                'corrected_by' => $r->corrected_by,
                'corrected_by_name' => $r->corrected_by_name,
                'corrected_at' => Carbon::parse($r->corrected_at)->toIso8601String(),
            ])
            ->values()
            ->all();

        $daysQuery = DB::table('attendance_days as ad')
            ->join('users as u', 'u.id', '=', 'ad.user_id')
            ->leftJoin('student_profiles as sp', 'sp.user_id', '=', 'u.id')
            ->leftJoin('classrooms as c', 'c.id', '=', DB::raw('COALESCE(ad.classroom_id, sp.classroom_id)'))
            ->where('ad.attendance_date', $date);

        if ($homeroomIds !== null) {
            if ($homeroomIds === []) {
                $daysQuery->whereRaw('1 = 0');
            } else {
                $daysQuery->whereIn(DB::raw('COALESCE(ad.classroom_id, sp.classroom_id)'), $homeroomIds);
            }
        }
        if (isset($validated['student_id'])) {
            $daysQuery->where('ad.user_id', $validated['student_id']);
        }

        $correctableDays = $daysQuery
            ->orderBy('c.name')
            ->orderBy('u.full_name')
            ->limit(100)
            ->select([
                'ad.id',
                'ad.user_id as student_id',
                'u.full_name as student_name',
                'c.id as classroom_id',
                'c.name as classroom_name',
                'ad.attendance_date',
                'ad.day_status',
                'ad.departure_status',
                'ad.first_in_at',
                'ad.last_out_at',
                'ad.late_minutes',
            ])
            ->get()
            ->map(static fn (object $d): array => [
                'id' => $d->id,
                'student_id' => $d->student_id,
                'student_name' => $d->student_name,
                'classroom_id' => $d->classroom_id !== null ? (int) $d->classroom_id : null,
                'classroom_name' => $d->classroom_name,
                'attendance_date' => (string) $d->attendance_date,
                'day_status' => $d->day_status,
                'departure_status' => $d->departure_status,
                'first_in_at' => $d->first_in_at !== null ? Carbon::parse($d->first_in_at)->toIso8601String() : null,
                'last_out_at' => $d->last_out_at !== null ? Carbon::parse($d->last_out_at)->toIso8601String() : null,
                'late_minutes' => (int) $d->late_minutes,
            ])
            ->values()
            ->all();

        return response()->json([
            'data' => $corrections,
            'correctable_days' => $correctableDays,
            'meta' => [
                'date' => $date,
                'can_correct_history' => $user->hasPermission('attendance.correct.history'),
            ],
        ])->header('Cache-Control', 'no-store');
    }

    public function store(Request $request): JsonResponse
    {
        $user = $request->user();
        $canToday = $user !== null && $user->hasPermission('attendance.correct.today');
        $canHistory = $user !== null && $user->hasPermission('attendance.correct.history');

        if (! $canToday && ! $canHistory) {
            return ApiError::response('FORBIDDEN', 'Anda tidak memiliki izin untuk mengoreksi presensi.', 403);
        }

        // Normalize helpful aliases.
        if (! $request->filled('target_id') && $request->filled('attendance_day_id')) {
            $request->merge(['target_id' => $request->input('attendance_day_id')]);
        }
        if (! $request->filled('new_status')) {
            if ($request->filled('day_status')) {
                $request->merge(['new_status' => $request->input('day_status')]);
            } elseif ($request->filled('status')) {
                $request->merge(['new_status' => $request->input('status')]);
            }
        }

        $targetType = (string) $request->input('target_type', 'ATTENDANCE_DAY');

        $validated = $request->validate([
            'target_type' => ['sometimes', 'string', Rule::in(['ATTENDANCE_DAY', 'LESSON_ATTENDANCE'])],
            'target_id' => ['required', 'uuid'],
            'new_status' => [
                'required',
                'string',
                Rule::in($targetType === 'LESSON_ATTENDANCE' ? self::LESSON_STATUSES : self::DAY_STATUSES),
            ],
            'departure_status' => ['sometimes', 'string', Rule::in(['NONE', 'NORMAL', 'EARLY'])],
            'late_minutes' => ['sometimes', 'integer', 'min:0', 'max:600'],
            'reason' => ['required', 'string', 'min:5', 'max:500'],
        ]);

        $targetType = $validated['target_type'] ?? 'ATTENDANCE_DAY';
        $targetId = $validated['target_id'];
        $reason = trim($validated['reason']);

        if ($targetType === 'ATTENDANCE_DAY') {
            $target = DB::table('attendance_days')->where('id', $targetId)->first();
            if ($target === null) {
                return ApiError::response('TARGET_NOT_FOUND', 'Data presensi harian tidak ditemukan.', 404);
            }
            $targetDate = (string) $target->attendance_date;
            $studentId = $target->user_id;
            $classroomId = $target->classroom_id !== null ? (int) $target->classroom_id : null;
        } else {
            $target = DB::table('lesson_attendances as la')
                ->join('teaching_sessions as ts', 'ts.id', '=', 'la.session_id')
                ->join('subject_schedules as ss', 'ss.id', '=', 'ts.schedule_id')
                ->where('la.id', $targetId)
                ->select('la.*', 'ts.session_date', 'ss.classroom_id')
                ->first();
            if ($target === null) {
                return ApiError::response('TARGET_NOT_FOUND', 'Data presensi JP tidak ditemukan.', 404);
            }
            $targetDate = (string) $target->session_date;
            $studentId = $target->student_id;
            $classroomId = (int) $target->classroom_id;
        }

        // Row-level scope check (11 §3).
        if (! $user->hasRole('kepala_sekolah') && ! $user->hasRole('guru_piket')) {
            $resolvedClassroomId = $classroomId
                ?? DB::table('student_profiles')->where('user_id', $studentId)->value('classroom_id');

            $isHomeroom = $resolvedClassroomId !== null && DB::table('classrooms')
                ->where('id', (int) $resolvedClassroomId)
                ->where('homeroom_teacher_id', $user->id)
                ->exists();

            if (! $isHomeroom) {
                return ApiError::response('FORBIDDEN', 'Siswa berada di luar scope rombel Anda.', 403);
            }
        }

        // Server-enforced date window (CORR-01 / CORR-02, 03 §2.1, 11 §6):
        // attendance.correct.today (without attendance.correct.history) can ONLY correct today's date;
        // attendance.correct.history (kepala_sekolah) is required for any past date.
        $tz = $this->schoolTimezone();
        $today = Carbon::now($tz)->startOfDay();
        $targetDay = Carbon::createFromFormat('Y-m-d', $targetDate, $tz)->startOfDay();
        $daysAgo = (int) $targetDay->diffInDays($today, false);

        if ($daysAgo < 0) {
            return ApiError::response('INVALID_CORRECTION_DATE', 'Tidak dapat mengoreksi tanggal presensi di masa depan.', 422);
        }

        if ($daysAgo > 0 && ! $canHistory) {
            return ApiError::response(
                'CORRECTION_WINDOW_EXCEEDED',
                'Koreksi tanggal lampau memerlukan izin attendance.correct.history (Kepala Sekolah).',
                403,
            );
        }

        $correctionId = (string) Str::uuid();
        $now = now();

        [$oldValue, $newValue] = DB::transaction(function () use (
            $targetType,
            $target,
            $targetId,
            $validated,
            $reason,
            $user,
            $correctionId,
            $now,
            $studentId,
            $targetDate,
            $request
        ): array {
            if ($targetType === 'ATTENDANCE_DAY') {
                $old = [
                    'day_status' => $target->day_status,
                    'departure_status' => $target->departure_status,
                    'late_minutes' => (int) $target->late_minutes,
                ];

                $patch = [
                    'day_status' => $validated['new_status'],
                    'updated_at' => $now,
                ];
                if (isset($validated['departure_status'])) {
                    $patch['departure_status'] = $validated['departure_status'];
                }
                if (array_key_exists('late_minutes', $validated)) {
                    $patch['late_minutes'] = (int) $validated['late_minutes'];
                }

                DB::table('attendance_days')->where('id', $targetId)->update($patch);

                $new = [
                    'day_status' => $patch['day_status'],
                    'departure_status' => $patch['departure_status'] ?? $target->departure_status,
                    'late_minutes' => $patch['late_minutes'] ?? (int) $target->late_minutes,
                ];
                $entityTable = 'attendance_days';
            } else {
                $old = [
                    'status' => $target->status,
                    'note' => $target->note,
                ];

                DB::table('lesson_attendances')->where('id', $targetId)->update([
                    'status' => $validated['new_status'],
                    'recorded_by' => $user->id,
                    'recorded_at' => $now,
                ]);

                $new = [
                    'status' => $validated['new_status'],
                    'note' => $target->note,
                ];
                $entityTable = 'lesson_attendances';
            }

            DB::table('attendance_corrections')->insert([
                'id' => $correctionId,
                'target_type' => $targetType,
                'target_id' => $targetId,
                'old_value' => json_encode($old, JSON_UNESCAPED_UNICODE),
                'new_value' => json_encode($new, JSON_UNESCAPED_UNICODE),
                'reason' => $reason,
                'corrected_by' => $user->id,
                'corrected_at' => $now,
            ]);

            AuditLogger::record(
                $user->id,
                'attendance.correct',
                $entityTable,
                $targetId,
                $old,
                array_merge($new, ['reason' => $reason, 'correction_id' => $correctionId]),
                $request,
            );

            // Queue guardian WA alert if status changed and WA consent + phone exist (CORR-01 / PRIV-02).
            $statusChanged = ($old['day_status'] ?? $old['status'] ?? null) !== ($new['day_status'] ?? $new['status'] ?? null);
            if ($statusChanged) {
                $hasWaConsent = DB::table('consents')
                    ->where('user_id', $studentId)
                    ->where('type', 'WA_NOTIFICATION')
                    ->whereNull('revoked_at')
                    ->exists();

                if ($hasWaConsent) {
                    $guardianPhone = DB::table('student_guardians as sg')
                        ->join('users as g', 'g.id', '=', 'sg.guardian_user_id')
                        ->where('sg.student_id', $studentId)
                        ->whereNotNull('g.phone_wa')
                        ->orderByDesc('sg.is_primary')
                        ->value('g.phone_wa');

                    if (is_string($guardianPhone) && $guardianPhone !== '') {
                        DB::table('notifications_outbox')->insertOrIgnore([
                            'id' => (string) Str::uuid(),
                            'channel' => 'WA',
                            'provider' => 'WAHA',
                            'recipient' => $guardianPhone,
                            'template' => 'ATTENDANCE_CORRECTED',
                            'payload' => json_encode([
                                'student_id' => $studentId,
                                'date' => $targetDate,
                                'old_status' => $old['day_status'] ?? $old['status'],
                                'new_status' => $new['day_status'] ?? $new['status'],
                                'reason' => $reason,
                            ], JSON_UNESCAPED_UNICODE),
                            'status' => 'PENDING',
                            'dedupe_key' => 'corr:'.$correctionId,
                            'scheduled_at' => $now,
                            'created_at' => $now,
                        ]);
                    }
                }
            }

            return [$old, $new];
        });

        return response()->json([
            'data' => [
                'id' => $correctionId,
                'target_type' => $targetType,
                'target_id' => $targetId,
                'target_date' => $targetDate,
                'old_value' => $oldValue,
                'new_value' => $newValue,
                'reason' => $reason,
                'corrected_by' => $user->id,
                'corrected_at' => $now->toIso8601String(),
            ],
        ], 201)->header('Cache-Control', 'no-store');
    }

    private function schoolTimezone(): string
    {
        return (string) (DB::table('school_settings')->where('id', 1)->value('timezone') ?: 'Asia/Jakarta');
    }
}
