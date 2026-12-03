<?php

namespace App\Http\Controllers;

use App\Services\AttendanceDateResolver;
use App\Services\AuditLogger;
use App\Support\ApiError;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

/**
 * Teaching sessions, lesson attendance, auto anti-bolos detection, and journal closing
 * (F-16, F-17, F-18; US-09/US-10; SESSION-01/02, ATT-01, BOLOS-01/02, INVAL-01).
 */
class TeachingSessionController extends Controller
{
    public function __construct(
        private readonly AttendanceDateResolver $resolver,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        if ($user === null || (! $user->hasPermission('session.open') && ! $user->hasPermission('session.view'))) {
            return ApiError::response('FORBIDDEN', 'Anda tidak memiliki izin untuk melihat sesi mengajar.', 403);
        }

        $validated = $request->validate([
            'date' => ['sometimes', 'date_format:Y-m-d'],
            'classroom_id' => ['sometimes', 'integer', 'min:1'],
            'teacher_id' => ['sometimes', 'uuid'],
        ]);

        $tz = $this->schoolTimezone();
        $date = $validated['date'] ?? now($tz)->toDateString();
        $dayOfWeek = Carbon::createFromFormat('Y-m-d', $date)->dayOfWeekIso;

        $semesterId = DB::table('semesters')
            ->where('starts_on', '<=', $date)
            ->where('ends_on', '>=', $date)
            ->value('id')
            ?? DB::table('semesters')->where('is_active', true)->value('id');

        $hasSchoolWide = $user->hasRole('kepala_sekolah')
            || $user->hasRole('operator_tu')
            || $user->hasRole('guru_piket');

        $query = DB::table('subject_schedules as ss')
            ->join('subjects as subj', 'subj.id', '=', 'ss.subject_id')
            ->join('classrooms as c', 'c.id', '=', 'ss.classroom_id')
            ->join('users as orig_t', 'orig_t.id', '=', 'ss.teacher_id')
            ->leftJoin('schedule_substitutions as sub', function ($join) use ($date): void {
                $join->on('sub.schedule_id', '=', 'ss.id')
                    ->where('sub.date', '=', $date);
            })
            ->leftJoin('users as sub_t', 'sub_t.id', '=', 'sub.substitute_teacher_id')
            ->leftJoin('teaching_sessions as ts', function ($join) use ($date): void {
                $join->on('ts.schedule_id', '=', 'ss.id')
                    ->where('ts.session_date', '=', $date);
            })
            ->leftJoin('users as exec_t', 'exec_t.id', '=', 'ts.teacher_id')
            ->where('ss.is_active', true)
            ->where('ss.day_of_week', $dayOfWeek);

        if ($semesterId !== null) {
            $query->where('ss.semester_id', $semesterId);
        }

        if (! $hasSchoolWide) {
            $homeroomIds = DB::table('classrooms')
                ->where('homeroom_teacher_id', $user->id)
                ->pluck('id')
                ->all();

            $query->where(function ($q) use ($user, $homeroomIds): void {
                $q->where('ss.teacher_id', $user->id)
                    ->orWhere('sub.substitute_teacher_id', $user->id)
                    ->orWhere('ts.teacher_id', $user->id);

                if ($homeroomIds !== []) {
                    $q->orWhereIn('ss.classroom_id', $homeroomIds);
                }
            });
        }

        if (isset($validated['classroom_id'])) {
            $query->where('ss.classroom_id', (int) $validated['classroom_id']);
        }
        if (isset($validated['teacher_id'])) {
            $tid = $validated['teacher_id'];
            $query->where(function ($q) use ($tid): void {
                $q->where('ss.teacher_id', $tid)
                    ->orWhere('sub.substitute_teacher_id', $tid);
            });
        }

        $schedules = $query
            ->orderBy('ss.jp_start')
            ->orderBy('c.name')
            ->select([
                'ss.id as schedule_id',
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
                'orig_t.id as teacher_id',
                'orig_t.full_name as teacher_name',
                'sub.id as substitution_id',
                'sub.substitute_teacher_id',
                'sub_t.full_name as substitute_teacher_name',
                'sub.reason as substitution_reason',
                'ts.id as session_id',
                'ts.teacher_id as session_teacher_id',
                'exec_t.full_name as session_teacher_name',
                'ts.substitute_for_teacher_id',
                'ts.opened_at',
                'ts.closed_at',
                'ts.teaching_journal',
                'ts.verification_method',
            ])
            ->get()
            ->map(static function (object $r) use ($user, $date): array {
                $isSubstitute = $r->substitute_teacher_id === $user->id;

                return [
                    'schedule_id' => (int) $r->schedule_id,
                    'date' => $date,
                    'day_of_week' => (int) $r->day_of_week,
                    'jp_start' => (int) $r->jp_start,
                    'jp_end' => (int) $r->jp_end,
                    'start_time' => substr((string) $r->start_time, 0, 5),
                    'end_time' => substr((string) $r->end_time, 0, 5),
                    'room' => $r->room,
                    'subject' => [
                        'id' => (int) $r->subject_id,
                        'code' => $r->subject_code,
                        'name' => $r->subject_name,
                    ],
                    'classroom' => [
                        'id' => (int) $r->classroom_id,
                        'name' => $r->classroom_name,
                    ],
                    'teacher' => [
                        'id' => $r->teacher_id,
                        'full_name' => $r->teacher_name,
                    ],
                    'is_substitute_assignment' => $isSubstitute,
                    'substitution' => $r->substitution_id !== null ? [
                        'id' => $r->substitution_id,
                        'substitute_teacher_id' => $r->substitute_teacher_id,
                        'substitute_teacher_name' => $r->substitute_teacher_name,
                        'reason' => $r->substitution_reason,
                    ] : null,
                    'session' => $r->session_id !== null ? [
                        'id' => $r->session_id,
                        'teacher_id' => $r->session_teacher_id,
                        'teacher_name' => $r->session_teacher_name,
                        'substitute_for_teacher_id' => $r->substitute_for_teacher_id,
                        'opened_at' => Carbon::parse($r->opened_at)->toIso8601String(),
                        'closed_at' => $r->closed_at !== null ? Carbon::parse($r->closed_at)->toIso8601String() : null,
                        'teaching_journal' => $r->teaching_journal,
                        'verification_method' => $r->verification_method,
                    ] : null,
                ];
            })
            ->values()
            ->all();

        $openedSessions = array_values(array_filter(
            array_map(static fn (array $s): ?array => $s['session'], $schedules),
            static fn (?array $s): bool => $s !== null,
        ));

        return response()->json([
            'data' => $schedules,
            'sessions' => $openedSessions,
            'calendar' => $this->resolver->resolve($date),
        ])->header('Cache-Control', 'no-store');
    }

    public function checkIn(Request $request): JsonResponse
    {
        $user = $request->user();

        if (! $request->filled('method') && $request->filled('verification_method')) {
            $request->merge(['method' => $request->input('verification_method')]);
        }

        $validated = $request->validate([
            'schedule_id' => ['required', 'integer', 'min:1'],
            'method' => ['required', 'string', Rule::in(['FACE_REC', 'DYNAMIC_QR', 'MANUAL'])],
            'session_date' => ['sometimes', 'date_format:Y-m-d'],
            'client_event_id' => ['sometimes', 'uuid'],
        ]);

        $tz = $this->schoolTimezone();
        $sessionDate = $validated['session_date'] ?? now($tz)->toDateString();

        $schedule = DB::table('subject_schedules')
            ->where('id', (int) $validated['schedule_id'])
            ->where('is_active', true)
            ->first();

        if ($schedule === null) {
            return ApiError::response('SCHEDULE_NOT_FOUND', 'Jadwal pelajaran aktif tidak ditemukan.', 404);
        }

        $sub = DB::table('schedule_substitutions')
            ->where('schedule_id', $schedule->id)
            ->where('date', $sessionDate)
            ->first();

        if (! $this->canOpenSchedule($user, $schedule, $sub)) {
            return ApiError::response('FORBIDDEN', 'Anda tidak ditugaskan pada jadwal pelajaran ini.', 403);
        }

        $now = now();
        $expiresAt = $now->copy()->addMinutes(15);
        $token = 'tchk_'.bin2hex(random_bytes(24));

        Cache::put('teacher_checkin:'.$token, [
            'teacher_id' => $user->id,
            'schedule_id' => (int) $schedule->id,
            'session_date' => $sessionDate,
            'verification_method' => $validated['method'],
            'check_in_at' => $now->toIso8601String(),
        ], $expiresAt);

        AuditLogger::record(
            $user->id,
            'teacher.check_in',
            'subject_schedules',
            (string) $schedule->id,
            null,
            [
                'schedule_id' => (int) $schedule->id,
                'session_date' => $sessionDate,
                'verification_method' => $validated['method'],
                'check_in_at' => $now->toIso8601String(),
            ],
            $request,
        );

        return response()->json([
            'data' => [
                'verification_token' => $token,
                'schedule_id' => (int) $schedule->id,
                'session_date' => $sessionDate,
                'teacher_id' => $user->id,
                'verification_method' => $validated['method'],
                'check_in_at' => $now->toIso8601String(),
                'expires_at' => $expiresAt->toIso8601String(),
            ],
        ])->header('Cache-Control', 'no-store');
    }

    public function open(Request $request): JsonResponse
    {
        $user = $request->user();

        $validated = $request->validate([
            'schedule_id' => ['required', 'integer', 'min:1'],
            'session_date' => ['sometimes', 'date_format:Y-m-d'],
            'verification_method' => ['sometimes', 'string', Rule::in(['FACE_REC', 'DYNAMIC_QR', 'MANUAL'])],
            'verification_token' => ['sometimes', 'nullable', 'string', 'max:128'],
        ]);

        $tz = $this->schoolTimezone();
        $sessionDate = $validated['session_date'] ?? now($tz)->toDateString();
        $verificationMethod = $validated['verification_method'] ?? 'MANUAL';

        $schedule = DB::table('subject_schedules')
            ->where('id', (int) $validated['schedule_id'])
            ->where('is_active', true)
            ->first();

        if ($schedule === null) {
            return ApiError::response('SCHEDULE_NOT_FOUND', 'Jadwal pelajaran aktif tidak ditemukan.', 404);
        }

        $calendar = $this->resolver->resolve($sessionDate);
        if ($calendar['type'] === 'HOLIDAY') {
            return ApiError::response('HOLIDAY_NO_SESSION', 'Sesi mengajar tidak dapat dibuka pada hari libur.', 422);
        }

        $dayOfWeek = Carbon::createFromFormat('Y-m-d', $sessionDate)->dayOfWeekIso;
        if ($dayOfWeek !== (int) $schedule->day_of_week) {
            return ApiError::response('SCHEDULE_DAY_MISMATCH', 'Tanggal sesi tidak sesuai dengan hari jadwal pelajaran.', 422);
        }

        $sub = DB::table('schedule_substitutions')
            ->where('schedule_id', $schedule->id)
            ->where('date', $sessionDate)
            ->first();

        if (! $this->canOpenSchedule($user, $schedule, $sub)) {
            return ApiError::response('NOT_SCHEDULE_TEACHER', 'Hanya guru pengampu, guru pengganti inval, atau guru piket yang boleh membuka sesi ini.', 403);
        }

        if (! empty($validated['verification_token'])) {
            $stamp = Cache::get('teacher_checkin:'.$validated['verification_token']);
            if (! is_array($stamp)
                || ($stamp['teacher_id'] ?? null) !== $user->id
                || (int) ($stamp['schedule_id'] ?? 0) !== (int) $schedule->id
                || ($stamp['session_date'] ?? null) !== $sessionDate) {
                return ApiError::response('INVALID_CHECKIN_TOKEN', 'Token verifikasi check-in guru tidak valid atau kedaluwarsa.', 422);
            }
            $verificationMethod = (string) ($stamp['verification_method'] ?? $verificationMethod);
        }

        if (DB::table('teaching_sessions')->where('schedule_id', $schedule->id)->where('session_date', $sessionDate)->exists()) {
            return ApiError::response('SESSION_ALREADY_EXISTS', 'Sesi mengajar untuk jadwal dan tanggal ini sudah dibuka.', 409);
        }

        $sessionId = (string) Str::uuid();
        $now = now();
        $substituteFor = $user->id !== $schedule->teacher_id ? $schedule->teacher_id : null;

        try {
            DB::table('teaching_sessions')->insert([
                'id' => $sessionId,
                'schedule_id' => $schedule->id,
                'teacher_id' => $user->id,
                'substitute_for_teacher_id' => $substituteFor,
                'session_date' => $sessionDate,
                'opened_at' => $now,
                'verification_method' => $verificationMethod,
            ]);
        } catch (QueryException $e) {
            if ($e->getCode() === '23505') {
                return ApiError::response('SESSION_ALREADY_EXISTS', 'Sesi mengajar untuk jadwal dan tanggal ini sudah dibuka.', 409);
            }
            throw $e;
        }

        $roster = $this->buildPrepopulatedRoster($schedule, $sessionDate, $tz);

        AuditLogger::record(
            $user->id,
            'teaching_session.open',
            'teaching_sessions',
            $sessionId,
            null,
            [
                'id' => $sessionId,
                'schedule_id' => (int) $schedule->id,
                'classroom_id' => (int) $schedule->classroom_id,
                'teacher_id' => $user->id,
                'substitute_for_teacher_id' => $substituteFor,
                'session_date' => $sessionDate,
                'verification_method' => $verificationMethod,
            ],
            $request,
        );

        return response()->json([
            'data' => [
                'session' => [
                    'id' => $sessionId,
                    'schedule_id' => (int) $schedule->id,
                    'classroom_id' => (int) $schedule->classroom_id,
                    'subject_id' => (int) $schedule->subject_id,
                    'teacher_id' => $user->id,
                    'substitute_for_teacher_id' => $substituteFor,
                    'session_date' => $sessionDate,
                    'opened_at' => $now->toIso8601String(),
                    'closed_at' => null,
                    'teaching_journal' => null,
                    'verification_method' => $verificationMethod,
                ],
                'roster' => $roster,
            ],
        ], 201)->header('Cache-Control', 'no-store');
    }

    public function saveAttendance(Request $request, string $id): JsonResponse
    {
        if (! Str::isUuid($id)) {
            return ApiError::response('SESSION_NOT_FOUND', 'Sesi mengajar tidak ditemukan.', 404);
        }

        $user = $request->user();

        $session = DB::table('teaching_sessions as ts')
            ->join('subject_schedules as ss', 'ss.id', '=', 'ts.schedule_id')
            ->join('subjects as subj', 'subj.id', '=', 'ss.subject_id')
            ->join('classrooms as c', 'c.id', '=', 'ss.classroom_id')
            ->where('ts.id', $id)
            ->select([
                'ts.*',
                'ss.classroom_id',
                'ss.subject_id',
                'ss.jp_start',
                'ss.jp_end',
                'ss.start_time',
                'ss.end_time',
                'subj.name as subject_name',
                'c.name as classroom_name',
            ])
            ->first();

        if ($session === null) {
            return ApiError::response('SESSION_NOT_FOUND', 'Sesi mengajar tidak ditemukan.', 404);
        }

        if ($session->closed_at !== null) {
            return ApiError::response('SESSION_CLOSED', 'Sesi mengajar sudah ditutup dan presensi tidak dapat diubah langsung.', 409);
        }

        if (! $this->isSessionOwnerOrSubstitute($user->id, $session)) {
            return ApiError::response('NOT_SESSION_OWNER', 'Hanya guru pemilik sesi atau pengganti inval yang dapat mengisi presensi kelas.', 403);
        }

        // Normalize payload aliases.
        if (! $request->has('attendances')) {
            if ($request->has('lesson_attendances')) {
                $request->merge(['attendances' => $request->input('lesson_attendances')]);
            } elseif ($request->has('records')) {
                $request->merge(['attendances' => $request->input('records')]);
            }
        }

        $validated = $request->validate([
            'attendances' => ['required', 'array', 'min:1'],
            'attendances.*.student_id' => ['required', 'uuid'],
            'attendances.*.status' => ['required', 'string', Rule::in(['HADIR', 'SAKIT', 'IZIN', 'ALPHA', 'BOLOS_JP', 'DISPENSASI'])],
            'attendances.*.note' => ['sometimes', 'nullable', 'string', 'max:500'],
        ]);

        $rosterStudentIds = DB::table('student_profiles as sp')
            ->join('users as u', 'u.id', '=', 'sp.user_id')
            ->where('sp.classroom_id', (int) $session->classroom_id)
            ->where('u.is_active', true)
            ->whereNull('u.deleted_at')
            ->pluck('u.id')
            ->all();

        foreach ($validated['attendances'] as $entry) {
            if (! in_array($entry['student_id'], $rosterStudentIds, true)) {
                return ApiError::response('STUDENT_NOT_IN_CLASSROOM', 'Siswa tidak terdaftar pada rombel sesi ini.', 422);
            }
        }

        $tz = $this->schoolTimezone();
        $sessionDate = (string) $session->session_date;
        $sessionStart = Carbon::parse($sessionDate.' '.substr((string) $session->start_time, 0, 8), $tz);
        $sessionEnd = Carbon::parse($sessionDate.' '.substr((string) $session->end_time, 0, 8), $tz);
        $now = now();

        // Auto-expire overdue gate passes before evaluating BOLOS_JP eligibility.
        DB::table('gate_passes')
            ->where('status', 'ACTIVE')
            ->where('valid_until', '<=', $now)
            ->update(['status' => 'EXPIRED']);

        $bolosViolationType = DB::table('violation_types')
            ->where('code', 'BOLOS_JP')
            ->where('is_active', true)
            ->first();

        $savedRecords = [];
        $bolosDetected = [];

        DB::transaction(function () use (
            $validated,
            $session,
            $sessionDate,
            $sessionStart,
            $sessionEnd,
            $now,
            $user,
            $bolosViolationType,
            $request,
            &$savedRecords,
            &$bolosDetected
        ): void {
            foreach ($validated['attendances'] as $entry) {
                $studentId = $entry['student_id'];
                $requestedStatus = $entry['status'];
                $note = $entry['note'] ?? null;
                $leaveRequestId = null;
                $autoUpgraded = false;
                $finalStatus = $requestedStatus;

                // Evaluate gate check-in, approved leave, and covering gate pass.
                $attDay = DB::table('attendance_days')
                    ->where('user_id', $studentId)
                    ->where('attendance_date', $sessionDate)
                    ->first();

                $checkedInAtGate = ($attDay !== null && (in_array($attDay->day_status, ['HADIR', 'TERLAMBAT'], true) || $attDay->first_in_at !== null))
                    || DB::table('gate_events')
                        ->where('user_id', $studentId)
                        ->where('attended_on', $sessionDate)
                        ->where('direction', 'IN')
                        ->whereIn('status', ['ON_TIME', 'LATE'])
                        ->exists();

                $approvedLeave = DB::table('leave_requests')
                    ->where('student_id', $studentId)
                    ->where('status', 'APPROVED')
                    ->where('start_date', '<=', $sessionDate)
                    ->where('end_date', '>=', $sessionDate)
                    ->first();

                $hasCoveringGatePass = $this->hasCoveringGatePass($studentId, $sessionStart, $sessionEnd, $now);

                // Core Anti-Bolos Rules (US-10, BOLOS-01 & BOLOS-02):
                if (in_array($requestedStatus, ['ALPHA', 'BOLOS_JP'], true)) {
                    if ($approvedLeave !== null) {
                        // BOLOS-02: Approved leave prevents BOLOS_JP classification.
                        $finalStatus = $approvedLeave->leave_type;
                        $leaveRequestId = $approvedLeave->id;
                    } elseif ($hasCoveringGatePass) {
                        // BOLOS-02: Active/valid covering Gate Pass prevents BOLOS_JP classification.
                        $finalStatus = 'IZIN';
                        if ($note === null || $note === '') {
                            $note = 'Gate Pass aktif';
                        }
                    } elseif ($checkedInAtGate) {
                        // BOLOS-01: Entered gate today without approved leave or covering gate pass -> BOLOS_JP!
                        $finalStatus = 'BOLOS_JP';
                        $autoUpgraded = $requestedStatus !== 'BOLOS_JP';
                    } else {
                        // Never entered gate today -> cannot be mid-day BOLOS_JP, keep ALPHA.
                        $finalStatus = 'ALPHA';
                    }
                } elseif (in_array($requestedStatus, ['SAKIT', 'IZIN', 'DISPENSASI'], true) && $approvedLeave !== null) {
                    $leaveRequestId = $approvedLeave->id;
                }

                $existing = DB::table('lesson_attendances')
                    ->where('session_id', $session->id)
                    ->where('student_id', $studentId)
                    ->first();

                if ($existing === null) {
                    $lessonAttId = (string) Str::uuid();
                    DB::table('lesson_attendances')->insert([
                        'id' => $lessonAttId,
                        'session_id' => $session->id,
                        'student_id' => $studentId,
                        'status' => $finalStatus,
                        'leave_request_id' => $leaveRequestId,
                        'note' => $note,
                        'recorded_by' => $user->id,
                        'recorded_at' => $now,
                    ]);
                } else {
                    $lessonAttId = $existing->id;
                    DB::table('lesson_attendances')->where('id', $lessonAttId)->update([
                        'status' => $finalStatus,
                        'leave_request_id' => $leaveRequestId,
                        'note' => $note,
                        'recorded_by' => $user->id,
                        'recorded_at' => $now,
                    ]);
                }

                $violationId = null;
                $outboxDedupeKey = null;

                if ($finalStatus === 'BOLOS_JP') {
                    // Auto-create violation if BOLOS_JP violation_type is configured.
                    if ($bolosViolationType !== null) {
                        $existingViolation = DB::table('violations')
                            ->where('source_type', 'LESSON_ATTENDANCE')
                            ->where('source_id', $lessonAttId)
                            ->whereNull('voided_at')
                            ->first();

                        if ($existingViolation === null) {
                            $violationId = (string) Str::uuid();
                            DB::table('violations')->insert([
                                'id' => $violationId,
                                'student_id' => $studentId,
                                'violation_type_id' => $bolosViolationType->id,
                                'source_type' => 'LESSON_ATTENDANCE',
                                'source_id' => $lessonAttId,
                                'points' => (int) $bolosViolationType->points,
                                'occurred_at' => $now,
                                'note' => sprintf(
                                    'Terdeteksi bolos JP %d-%d (%s, %s)',
                                    $session->jp_start,
                                    $session->jp_end,
                                    $session->subject_name,
                                    $session->classroom_name,
                                ),
                                'recorded_by' => $user->id,
                                'created_at' => $now,
                            ]);

                            DB::table('student_profiles')
                                ->where('user_id', $studentId)
                                ->increment('discipline_points', (int) $bolosViolationType->points);
                        } else {
                            $violationId = $existingViolation->id;
                        }
                    }

                    // Queue PENDING WA alert with idempotent dedupe key bolos:{session_id}:{student_id}.
                    $outboxDedupeKey = 'bolos:'.$session->id.':'.$studentId;
                    $recipient = $this->resolveBolosAlertRecipient($studentId);

                    DB::table('notifications_outbox')->insertOrIgnore([
                        'id' => (string) Str::uuid(),
                        'channel' => 'WA',
                        'provider' => 'WAHA',
                        'recipient' => $recipient,
                        'template' => 'BOLOS_JP_ALERT',
                        'payload' => json_encode([
                            'session_id' => $session->id,
                            'lesson_attendance_id' => $lessonAttId,
                            'student_id' => $studentId,
                            'session_date' => $sessionDate,
                            'classroom_name' => $session->classroom_name,
                            'subject_name' => $session->subject_name,
                            'jp_start' => (int) $session->jp_start,
                            'jp_end' => (int) $session->jp_end,
                        ], JSON_UNESCAPED_UNICODE),
                        'status' => 'PENDING',
                        'dedupe_key' => $outboxDedupeKey,
                        'scheduled_at' => $now,
                        'created_at' => $now,
                    ]);

                    $bolosDetected[] = [
                        'lesson_attendance_id' => $lessonAttId,
                        'student_id' => $studentId,
                        'auto_upgraded' => $autoUpgraded,
                        'violation_id' => $violationId,
                        'outbox_dedupe_key' => $outboxDedupeKey,
                    ];
                }

                $savedRecords[] = [
                    'id' => $lessonAttId,
                    'session_id' => $session->id,
                    'student_id' => $studentId,
                    'requested_status' => $requestedStatus,
                    'status' => $finalStatus,
                    'auto_upgraded_to_bolos' => $autoUpgraded,
                    'leave_request_id' => $leaveRequestId,
                    'note' => $note,
                    'recorded_by' => $user->id,
                    'recorded_at' => $now->toIso8601String(),
                ];
            }

            AuditLogger::record(
                $user->id,
                'teaching_session.attendance_saved',
                'teaching_sessions',
                $session->id,
                null,
                [
                    'saved_count' => count($savedRecords),
                    'bolos_count' => count($bolosDetected),
                    'bolos_student_ids' => array_column($bolosDetected, 'student_id'),
                ],
                $request,
            );
        });

        return response()->json([
            'data' => $savedRecords,
            'bolos_detected' => $bolosDetected,
        ])->header('Cache-Control', 'no-store');
    }

    public function close(Request $request, string $id): JsonResponse
    {
        if (! Str::isUuid($id)) {
            return ApiError::response('SESSION_NOT_FOUND', 'Sesi mengajar tidak ditemukan.', 404);
        }

        $user = $request->user();

        $session = DB::table('teaching_sessions')->where('id', $id)->first();
        if ($session === null) {
            return ApiError::response('SESSION_NOT_FOUND', 'Sesi mengajar tidak ditemukan.', 404);
        }

        // Strict session owner/substitute check (SPEC-01 / M3):
        // Even if wali_kelas holds session.journal, they CANNOT close a session they do not own!
        if (! $this->isSessionOwnerOrSubstitute($user->id, $session)) {
            return ApiError::response(
                'NOT_SESSION_OWNER',
                'Hanya guru pemilik sesi atau guru pengganti inval yang dapat mengisi jurnal dan menutup sesi.',
                403,
            );
        }

        if ($session->closed_at !== null) {
            return ApiError::response('SESSION_ALREADY_CLOSED', 'Sesi mengajar sudah ditutup sebelumnya.', 409);
        }

        $validated = $request->validate([
            'teaching_journal' => ['required', 'string', 'min:10', 'max:2000'],
        ]);

        $now = now();
        $before = [
            'closed_at' => null,
            'teaching_journal' => $session->teaching_journal,
        ];

        $journal = trim($validated['teaching_journal']);
        DB::table('teaching_sessions')->where('id', $session->id)->update([
            'teaching_journal' => $journal,
            'closed_at' => $now,
        ]);

        $after = [
            'closed_at' => $now->toIso8601String(),
            'teaching_journal' => $journal,
        ];

        AuditLogger::record(
            $user->id,
            'teaching_session.close',
            'teaching_sessions',
            $session->id,
            $before,
            $after,
            $request,
        );

        return response()->json([
            'data' => [
                'id' => $session->id,
                'schedule_id' => (int) $session->schedule_id,
                'teacher_id' => $session->teacher_id,
                'substitute_for_teacher_id' => $session->substitute_for_teacher_id,
                'session_date' => (string) $session->session_date,
                'opened_at' => Carbon::parse($session->opened_at)->toIso8601String(),
                'closed_at' => $now->toIso8601String(),
                'teaching_journal' => $journal,
                'verification_method' => $session->verification_method,
            ],
        ])->header('Cache-Control', 'no-store');
    }

    public function attendanceList(Request $request): JsonResponse
    {
        $user = $request->user();
        if ($user === null || (! $user->hasPermission('bolos.view') && ! $user->hasPermission('attendance.view'))) {
            return ApiError::response('FORBIDDEN', 'Anda tidak memiliki izin untuk melihat data presensi.', 403);
        }

        $validated = $request->validate([
            'filter' => ['sometimes', 'string', Rule::in(['bolos', 'all'])],
            'date' => ['sometimes', 'date_format:Y-m-d'],
            'classroom_id' => ['sometimes', 'integer', 'min:1'],
        ]);

        $tz = $this->schoolTimezone();
        $date = $validated['date'] ?? now($tz)->toDateString();
        $filter = $validated['filter'] ?? 'all';
        $classroomId = isset($validated['classroom_id']) ? (int) $validated['classroom_id'] : null;

        $allowedClassroomIds = $this->allowedAttendanceClassroomIds($user);
        if ($allowedClassroomIds !== null && $classroomId !== null && ! in_array($classroomId, $allowedClassroomIds, true)) {
            return ApiError::response('FORBIDDEN', 'Rombel berada di luar scope akses Anda.', 403);
        }

        if ($filter === 'bolos') {
            if (! $user->hasPermission('bolos.view')) {
                return ApiError::response('FORBIDDEN', 'Anda tidak memiliki izin melihat daftar bolos JP.', 403);
            }

            $query = DB::table('lesson_attendances as la')
                ->join('teaching_sessions as ts', 'ts.id', '=', 'la.session_id')
                ->join('subject_schedules as ss', 'ss.id', '=', 'ts.schedule_id')
                ->join('subjects as subj', 'subj.id', '=', 'ss.subject_id')
                ->join('classrooms as c', 'c.id', '=', 'ss.classroom_id')
                ->join('users as stu', 'stu.id', '=', 'la.student_id')
                ->join('users as t', 't.id', '=', 'ts.teacher_id')
                ->leftJoin('attendance_days as ad', function ($join): void {
                    $join->on('ad.user_id', '=', 'la.student_id')
                        ->on('ad.attendance_date', '=', 'ts.session_date');
                })
                ->where('la.status', 'BOLOS_JP')
                ->where('ts.session_date', $date);

            if ($allowedClassroomIds !== null) {
                if ($allowedClassroomIds === []) {
                    $query->whereRaw('1 = 0');
                } else {
                    $query->whereIn('ss.classroom_id', $allowedClassroomIds);
                }
            }
            if ($classroomId !== null) {
                $query->where('ss.classroom_id', $classroomId);
            }

            $rows = $query
                ->orderByDesc('la.recorded_at')
                ->select([
                    'la.id as lesson_attendance_id',
                    'la.session_id',
                    'la.student_id',
                    'la.status',
                    'la.note',
                    'la.recorded_at',
                    'stu.identity_number as student_identity',
                    'stu.full_name as student_name',
                    'c.id as classroom_id',
                    'c.name as classroom_name',
                    'subj.id as subject_id',
                    'subj.name as subject_name',
                    't.id as teacher_id',
                    't.full_name as teacher_name',
                    'ts.session_date',
                    'ss.jp_start',
                    'ss.jp_end',
                    'ad.day_status as gate_day_status',
                    'ad.first_in_at as gate_first_in_at',
                ])
                ->get();

            $ids = $rows->pluck('lesson_attendance_id')->all();
            $followupCounts = $ids === []
                ? collect()
                : DB::table('audit_logs')
                    ->where('entity_type', 'bolos_followup')
                    ->whereIn('entity_id', $ids)
                    ->select('entity_id', DB::raw('COUNT(*) as total'))
                    ->groupBy('entity_id')
                    ->pluck('total', 'entity_id');

            $data = $rows->map(static function (object $r) use ($followupCounts): array {
                $count = (int) ($followupCounts[$r->lesson_attendance_id] ?? 0);

                return [
                    'lesson_attendance_id' => $r->lesson_attendance_id,
                    'session_id' => $r->session_id,
                    'student_id' => $r->student_id,
                    'student_identity' => $r->student_identity,
                    'student_name' => $r->student_name,
                    'classroom_id' => (int) $r->classroom_id,
                    'classroom_name' => $r->classroom_name,
                    'subject_id' => (int) $r->subject_id,
                    'subject_name' => $r->subject_name,
                    'teacher_id' => $r->teacher_id,
                    'teacher_name' => $r->teacher_name,
                    'session_date' => (string) $r->session_date,
                    'jp_start' => (int) $r->jp_start,
                    'jp_end' => (int) $r->jp_end,
                    'status' => $r->status,
                    'note' => $r->note,
                    'gate_day_status' => $r->gate_day_status,
                    'gate_first_in_at' => $r->gate_first_in_at !== null ? Carbon::parse($r->gate_first_in_at)->toIso8601String() : null,
                    'followup_status' => $count > 0 ? 'FOLLOWED_UP' : 'OPEN',
                    'followup_count' => $count,
                    'recorded_at' => Carbon::parse($r->recorded_at)->toIso8601String(),
                ];
            })->values()->all();

            return response()->json([
                'data' => $data,
                'meta' => ['filter' => 'bolos', 'date' => $date, 'total' => count($data)],
            ])->header('Cache-Control', 'no-store');
        }

        $query = DB::table('attendance_days as ad')
            ->join('users as u', 'u.id', '=', 'ad.user_id')
            ->leftJoin('student_profiles as sp', 'sp.user_id', '=', 'u.id')
            ->leftJoin('classrooms as c', 'c.id', '=', DB::raw('COALESCE(ad.classroom_id, sp.classroom_id)'))
            ->where('ad.attendance_date', $date);

        if ($allowedClassroomIds !== null) {
            if ($allowedClassroomIds === []) {
                $query->whereRaw('1 = 0');
            } else {
                $query->whereIn(DB::raw('COALESCE(ad.classroom_id, sp.classroom_id)'), $allowedClassroomIds);
            }
        }
        if ($classroomId !== null) {
            $query->whereRaw('COALESCE(ad.classroom_id, sp.classroom_id) = ?', [$classroomId]);
        }

        $rows = $query
            ->orderBy('c.name')
            ->orderBy('u.full_name')
            ->select([
                'ad.id',
                'ad.user_id as student_id',
                'u.identity_number as student_identity',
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
            ->map(static fn (object $r): array => [
                'id' => $r->id,
                'student_id' => $r->student_id,
                'student_identity' => $r->student_identity,
                'student_name' => $r->student_name,
                'classroom_id' => $r->classroom_id !== null ? (int) $r->classroom_id : null,
                'classroom_name' => $r->classroom_name,
                'attendance_date' => (string) $r->attendance_date,
                'day_status' => $r->day_status,
                'departure_status' => $r->departure_status,
                'first_in_at' => $r->first_in_at !== null ? Carbon::parse($r->first_in_at)->toIso8601String() : null,
                'last_out_at' => $r->last_out_at !== null ? Carbon::parse($r->last_out_at)->toIso8601String() : null,
                'late_minutes' => (int) $r->late_minutes,
            ])
            ->values()
            ->all();

        return response()->json([
            'data' => $rows,
            'meta' => ['filter' => 'all', 'date' => $date, 'total' => count($rows)],
        ])->header('Cache-Control', 'no-store');
    }

    private function canOpenSchedule(object $user, object $schedule, ?object $substitution): bool
    {
        if ($user->hasRole('guru_piket')) {
            return true;
        }

        if ($substitution !== null) {
            return $substitution->substitute_teacher_id === $user->id;
        }

        return $schedule->teacher_id === $user->id;
    }

    private function isSessionOwnerOrSubstitute(string $userId, object $session): bool
    {
        if ($session->teacher_id === $userId) {
            return true;
        }

        return DB::table('schedule_substitutions')
            ->where('schedule_id', $session->schedule_id)
            ->where('date', $session->session_date)
            ->where('substitute_teacher_id', $userId)
            ->exists();
    }

    /**
     * @return list<array<string, mixed>>
     */
    private function buildPrepopulatedRoster(object $schedule, string $sessionDate, string $tz): array
    {
        $sessionStart = Carbon::parse($sessionDate.' '.substr((string) $schedule->start_time, 0, 8), $tz);
        $sessionEnd = Carbon::parse($sessionDate.' '.substr((string) $schedule->end_time, 0, 8), $tz);
        $now = now();

        DB::table('gate_passes')
            ->where('status', 'ACTIVE')
            ->where('valid_until', '<=', $now)
            ->update(['status' => 'EXPIRED']);

        $students = DB::table('student_profiles as sp')
            ->join('users as u', 'u.id', '=', 'sp.user_id')
            ->leftJoin('attendance_days as ad', function ($join) use ($sessionDate): void {
                $join->on('ad.user_id', '=', 'u.id')
                    ->where('ad.attendance_date', '=', $sessionDate);
            })
            ->where('sp.classroom_id', (int) $schedule->classroom_id)
            ->where('u.is_active', true)
            ->whereNull('u.deleted_at')
            ->orderBy('u.full_name')
            ->select([
                'u.id as student_id',
                'u.identity_number',
                'u.full_name',
                'u.photo_path',
                'ad.day_status',
                'ad.first_in_at',
            ])
            ->get();

        $studentIds = $students->pluck('student_id')->all();
        if ($studentIds === []) {
            return [];
        }

        $leaves = DB::table('leave_requests')
            ->whereIn('student_id', $studentIds)
            ->where('status', 'APPROVED')
            ->where('start_date', '<=', $sessionDate)
            ->where('end_date', '>=', $sessionDate)
            ->get()
            ->keyBy('student_id');

        $passes = DB::table('gate_passes')
            ->whereIn('student_id', $studentIds)
            ->whereIn('status', ['ACTIVE', 'RETURNED'])
            ->where(function ($q) use ($sessionStart, $sessionEnd, $now): void {
                $q->where(function ($w) use ($sessionStart, $sessionEnd): void {
                    $w->where('valid_from', '<=', $sessionEnd)
                        ->where('valid_until', '>=', $sessionStart);
                })->orWhere(function ($w) use ($now): void {
                    $w->where('status', 'ACTIVE')
                        ->where('valid_from', '<=', $now)
                        ->where('valid_until', '>=', $now);
                });
            })
            ->get()
            ->keyBy('student_id');

        return $students->map(static function (object $s) use ($leaves, $passes): array {
            $leave = $leaves->get($s->student_id);
            $pass = $passes->get($s->student_id);
            $gateStatus = $s->day_status ?? 'BELUM_HADIR';
            $checkedIn = in_array($gateStatus, ['HADIR', 'TERLAMBAT'], true) || $s->first_in_at !== null;

            if ($leave !== null) {
                $suggested = $leave->leave_type;
            } elseif ($pass !== null) {
                $suggested = 'IZIN';
            } elseif ($checkedIn) {
                $suggested = 'HADIR';
            } elseif (in_array($gateStatus, ['SAKIT', 'IZIN', 'DISPENSASI'], true)) {
                $suggested = $gateStatus;
            } else {
                $suggested = 'ALPHA';
            }

            return [
                'student_id' => $s->student_id,
                'identity_number' => $s->identity_number,
                'full_name' => $s->full_name,
                'photo_path' => $s->photo_path,
                'gate_status' => $gateStatus,
                'first_in_at' => $s->first_in_at !== null ? Carbon::parse($s->first_in_at)->toIso8601String() : null,
                'approved_leave' => $leave !== null ? [
                    'id' => $leave->id,
                    'leave_type' => $leave->leave_type,
                    'start_date' => (string) $leave->start_date,
                    'end_date' => (string) $leave->end_date,
                ] : null,
                'active_gate_pass' => $pass !== null ? [
                    'id' => $pass->id,
                    'reason' => $pass->reason,
                    'valid_from' => Carbon::parse($pass->valid_from)->toIso8601String(),
                    'valid_until' => Carbon::parse($pass->valid_until)->toIso8601String(),
                    'status' => $pass->status,
                ] : null,
                'suggested_status' => $suggested,
                'bolos_risk' => $checkedIn && $leave === null && $pass === null,
            ];
        })->values()->all();
    }

    private function hasCoveringGatePass(string $studentId, Carbon $sessionStart, Carbon $sessionEnd, Carbon $now): bool
    {
        return DB::table('gate_passes')
            ->where('student_id', $studentId)
            ->whereIn('status', ['ACTIVE', 'RETURNED'])
            ->where(function ($q) use ($sessionStart, $sessionEnd, $now): void {
                $q->where(function ($w) use ($sessionStart, $sessionEnd): void {
                    $w->where('valid_from', '<=', $sessionEnd)
                        ->where('valid_until', '>=', $sessionStart);
                })->orWhere(function ($w) use ($now): void {
                    $w->where('status', 'ACTIVE')
                        ->where('valid_from', '<=', $now)
                        ->where('valid_until', '>=', $now);
                });
            })
            ->exists();
    }

    private function resolveBolosAlertRecipient(string $studentId): string
    {
        $guardianPhone = DB::table('student_guardians as sg')
            ->join('users as g', 'g.id', '=', 'sg.guardian_user_id')
            ->where('sg.student_id', $studentId)
            ->whereNotNull('g.phone_wa')
            ->orderByDesc('sg.is_primary')
            ->value('g.phone_wa');

        if (is_string($guardianPhone) && $guardianPhone !== '') {
            return $guardianPhone;
        }

        $bkPhone = DB::table('users as u')
            ->join('user_roles as ur', 'ur.user_id', '=', 'u.id')
            ->join('roles as r', 'r.id', '=', 'ur.role_id')
            ->whereIn('r.name', ['guru_bk', 'guru_piket'])
            ->where('u.is_active', true)
            ->whereNotNull('u.phone_wa')
            ->value('u.phone_wa');

        return is_string($bkPhone) && $bkPhone !== '' ? $bkPhone : 'piket-bk';
    }

    /**
     * @return list<int>|null null means school-wide
     */
    private function allowedAttendanceClassroomIds(object $user): ?array
    {
        if ($user->hasRole('kepala_sekolah')
            || $user->hasRole('operator_tu')
            || $user->hasRole('guru_piket')
            || $user->hasRole('guru_bk')) {
            return null;
        }

        $ids = [];

        if ($user->hasRole('wali_kelas')) {
            $ids = array_merge($ids, DB::table('classrooms')
                ->where('homeroom_teacher_id', $user->id)
                ->pluck('id')
                ->map(static fn ($id): int => (int) $id)
                ->all());
        }

        if ($user->hasRole('guru_mapel') || $user->hasRole('wali_kelas')) {
            $ids = array_merge($ids, DB::table('subject_schedules')
                ->where('teacher_id', $user->id)
                ->where('is_active', true)
                ->distinct()
                ->pluck('classroom_id')
                ->map(static fn ($id): int => (int) $id)
                ->all());

            $ids = array_merge($ids, DB::table('schedule_substitutions as sub')
                ->join('subject_schedules as ss', 'ss.id', '=', 'sub.schedule_id')
                ->where('sub.substitute_teacher_id', $user->id)
                ->distinct()
                ->pluck('ss.classroom_id')
                ->map(static fn ($id): int => (int) $id)
                ->all());
        }

        return array_values(array_unique($ids));
    }

    private function schoolTimezone(): string
    {
        return (string) (DB::table('school_settings')->where('id', 1)->value('timezone') ?: 'Asia/Jakarta');
    }
}
