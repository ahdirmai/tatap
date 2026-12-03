<?php

namespace App\Http\Controllers;

use App\Services\AttendanceDateResolver;
use App\Services\AuditLogger;
use App\Support\ApiError;
use App\Support\PortalSession;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

/**
 * Student & Parent leave request submission, listing, and homeroom approval (F-19, F-26, LEAVE-01).
 */
class LeaveRequestController extends Controller
{
    private const LEAVE_TYPES = ['SAKIT', 'IZIN', 'DISPENSASI'];

    private const STATUSES = ['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'];

    public function __construct(
        private readonly AttendanceDateResolver $resolver,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        if ($user === null
            || (! $user->hasPermission('leave.view')
                && ! $user->hasPermission('leave.approve')
                && ! $user->hasPermission('leave.submit'))) {
            return ApiError::response('FORBIDDEN', 'Anda tidak memiliki izin untuk melihat pengajuan izin.', 403);
        }

        $validated = $request->validate([
            'status' => ['sometimes', 'string', Rule::in(self::STATUSES)],
            'leave_type' => ['sometimes', 'string', Rule::in(self::LEAVE_TYPES)],
            'classroom_id' => ['sometimes', 'integer', 'min:1'],
            'date' => ['sometimes', 'date_format:Y-m-d'],
        ]);

        $hasSchoolWide = $user->hasRole('kepala_sekolah')
            || $user->hasRole('operator_tu')
            || $user->hasRole('guru_piket')
            || $user->hasRole('guru_bk');

        $isStudentOnly = $user->hasRole('siswa') && ! $hasSchoolWide && ! $user->hasRole('wali_kelas');

        $query = $this->baseQuery();

        if ($isStudentOnly) {
            $query->where('lr.student_id', $user->id);
        } elseif (! $hasSchoolWide && $user->hasRole('wali_kelas')) {
            $homeroomIds = DB::table('classrooms')
                ->where('homeroom_teacher_id', $user->id)
                ->pluck('id')
                ->map(static fn ($id): int => (int) $id)
                ->all();

            if (isset($validated['classroom_id']) && ! in_array((int) $validated['classroom_id'], $homeroomIds, true)) {
                return ApiError::response('FORBIDDEN', 'Rombel berada di luar perwalian Anda.', 403);
            }

            if ($homeroomIds === []) {
                $query->whereRaw('1 = 0');
            } else {
                $query->whereIn('sp.classroom_id', $homeroomIds);
            }
        }

        if (isset($validated['status'])) {
            $query->where('lr.status', $validated['status']);
        }
        if (isset($validated['leave_type'])) {
            $query->where('lr.leave_type', $validated['leave_type']);
        }
        if (! $isStudentOnly && isset($validated['classroom_id'])) {
            $query->where('sp.classroom_id', (int) $validated['classroom_id']);
        }
        if (isset($validated['date'])) {
            $query->where('lr.start_date', '<=', $validated['date'])
                ->where('lr.end_date', '>=', $validated['date']);
        }

        $rows = $query
            ->orderByDesc('lr.created_at')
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
            'leave_type' => ['required', 'string', Rule::in(self::LEAVE_TYPES)],
            'start_date' => ['required', 'date_format:Y-m-d'],
            'end_date' => ['required', 'date_format:Y-m-d', 'after_or_equal:start_date'],
            'reason' => ['required', 'string', 'min:5', 'max:1000'],
            'attachment_path' => ['sometimes', 'nullable', 'string', 'max:255'],
            'attachment' => ['sometimes', 'file', 'mimes:jpg,jpeg,png,pdf', 'max:5120'],
        ]);

        // Student submission is strictly bound to authenticated user; client student_id is ignored.
        return $this->createLeaveRequest($user->id, $user->id, $validated, 'leave_request.submit', $request);
    }

    public function portalIndex(Request $request): JsonResponse
    {
        // Bound strictly to server-side portal child session; client student_id is ignored.
        $studentId = (string) $request->session()->get(PortalSession::STUDENT_ID);

        $rows = $this->baseQuery()
            ->where('lr.student_id', $studentId)
            ->orderByDesc('lr.created_at')
            ->get()
            ->map(fn (object $r): array => $this->formatRow($r))
            ->values()
            ->all();

        return response()->json(['data' => $rows])
            ->header('Cache-Control', 'no-store');
    }

    public function portalStore(Request $request): JsonResponse
    {
        // Bound strictly to server-side portal child session; client student_id is ignored.
        $parentId = (string) $request->session()->get(PortalSession::PARENT_USER_ID);
        $studentId = (string) $request->session()->get(PortalSession::STUDENT_ID);

        $validated = $request->validate([
            'leave_type' => ['required', 'string', Rule::in(self::LEAVE_TYPES)],
            'start_date' => ['required', 'date_format:Y-m-d'],
            'end_date' => ['required', 'date_format:Y-m-d', 'after_or_equal:start_date'],
            'reason' => ['required', 'string', 'min:5', 'max:1000'],
            'attachment_path' => ['sometimes', 'nullable', 'string', 'max:255'],
            'attachment' => ['sometimes', 'file', 'mimes:jpg,jpeg,png,pdf', 'max:5120'],
        ]);

        return $this->createLeaveRequest($studentId, $parentId, $validated, 'leave_request.submit_portal', $request);
    }

    public function decide(Request $request, string $id): JsonResponse
    {
        if (! Str::isUuid($id)) {
            return ApiError::response('LEAVE_REQUEST_NOT_FOUND', 'Pengajuan izin tidak ditemukan.', 404);
        }

        $user = $request->user();

        if (! $request->filled('decision') && $request->filled('status')) {
            $request->merge(['decision' => $request->input('status')]);
        }

        $validated = $request->validate([
            'decision' => ['required', 'string', Rule::in(['APPROVED', 'REJECTED'])],
            'decision_note' => ['sometimes', 'nullable', 'string', 'max:500'],
        ]);

        $leave = DB::table('leave_requests')->where('id', $id)->first();
        if ($leave === null) {
            return ApiError::response('LEAVE_REQUEST_NOT_FOUND', 'Pengajuan izin tidak ditemukan.', 404);
        }

        // Anti self-approval (11 §6).
        if ($leave->submitted_by === $user->id || $leave->student_id === $user->id) {
            return ApiError::response('SELF_APPROVAL_FORBIDDEN', 'Anda tidak boleh menyetujui pengajuan izin sendiri.', 403);
        }

        // Verify homeroom scope for wali_kelas (11 §3).
        $studentClassroomId = DB::table('student_profiles')
            ->where('user_id', $leave->student_id)
            ->value('classroom_id');

        $isHomeroom = $studentClassroomId !== null && DB::table('classrooms')
            ->where('id', (int) $studentClassroomId)
            ->where('homeroom_teacher_id', $user->id)
            ->exists();

        if (! $isHomeroom) {
            return ApiError::response('FORBIDDEN', 'Hanya wali kelas dari rombel siswa ini yang dapat memproses izin.', 403);
        }

        if ($leave->status !== 'PENDING') {
            return ApiError::response('LEAVE_ALREADY_DECIDED', 'Pengajuan izin sudah diproses sebelumnya.', 409);
        }

        $decision = $validated['decision'];
        $decisionNote = isset($validated['decision_note']) ? trim((string) $validated['decision_note']) : null;
        $now = now();
        $updatedDates = [];

        DB::transaction(function () use (
            $leave,
            $decision,
            $decisionNote,
            $studentClassroomId,
            $user,
            $now,
            $request,
            &$updatedDates
        ): void {
            $before = [
                'status' => $leave->status,
                'decided_by' => $leave->decided_by,
                'decided_at' => $leave->decided_at,
                'decision_note' => $leave->decision_note,
            ];

            DB::table('leave_requests')->where('id', $leave->id)->update([
                'status' => $decision,
                'decided_by' => $user->id,
                'decided_at' => $now,
                'decision_note' => $decisionNote,
            ]);

            if ($decision === 'APPROVED') {
                $cursor = Carbon::createFromFormat('Y-m-d', (string) $leave->start_date);
                $end = Carbon::createFromFormat('Y-m-d', (string) $leave->end_date);

                for (; $cursor->lte($end); $cursor->addDay()) {
                    $dateStr = $cursor->toDateString();
                    $resolved = $this->resolver->resolve($dateStr);
                    if ($resolved['type'] === 'HOLIDAY') {
                        continue;
                    }

                    $existingDay = DB::table('attendance_days')
                        ->where('user_id', $leave->student_id)
                        ->where('attendance_date', $dateStr)
                        ->first();

                    if ($existingDay === null) {
                        DB::table('attendance_days')->insert([
                            'id' => (string) Str::uuid(),
                            'user_id' => $leave->student_id,
                            'classroom_id' => $studentClassroomId,
                            'attendance_date' => $dateStr,
                            'day_status' => $leave->leave_type,
                            'departure_status' => 'NONE',
                            'late_minutes' => 0,
                            'updated_at' => $now,
                        ]);
                    } else {
                        DB::table('attendance_days')->where('id', $existingDay->id)->update([
                            'day_status' => $leave->leave_type,
                            'updated_at' => $now,
                        ]);
                    }

                    // Sync any already-recorded lesson attendances on this date.
                    $sessionIds = DB::table('teaching_sessions')
                        ->where('session_date', $dateStr)
                        ->pluck('id')
                        ->all();

                    if ($sessionIds !== []) {
                        DB::table('lesson_attendances')
                            ->whereIn('session_id', $sessionIds)
                            ->where('student_id', $leave->student_id)
                            ->update([
                                'status' => $leave->leave_type,
                                'leave_request_id' => $leave->id,
                                'recorded_by' => $user->id,
                                'recorded_at' => $now,
                            ]);
                    }

                    $updatedDates[] = $dateStr;
                }
            }

            // Queue LEAVE_DECIDED WA notification in notifications_outbox.
            $recipient = $this->resolveNotificationRecipient($leave->student_id, $leave->submitted_by);
            DB::table('notifications_outbox')->insertOrIgnore([
                'id' => (string) Str::uuid(),
                'channel' => 'WA',
                'provider' => 'WAHA',
                'recipient' => $recipient,
                'template' => 'LEAVE_DECIDED',
                'payload' => json_encode([
                    'leave_request_id' => $leave->id,
                    'student_id' => $leave->student_id,
                    'leave_type' => $leave->leave_type,
                    'start_date' => (string) $leave->start_date,
                    'end_date' => (string) $leave->end_date,
                    'decision' => $decision,
                    'decision_note' => $decisionNote,
                ], JSON_UNESCAPED_UNICODE),
                'status' => 'PENDING',
                'dedupe_key' => 'leave_decided:'.$leave->id,
                'scheduled_at' => $now,
                'created_at' => $now,
            ]);

            $after = [
                'status' => $decision,
                'decided_by' => $user->id,
                'decided_at' => $now->toIso8601String(),
                'decision_note' => $decisionNote,
                'updated_dates' => $updatedDates,
            ];

            AuditLogger::record(
                $user->id,
                'leave_request.decide',
                'leave_requests',
                $leave->id,
                $before,
                $after,
                $request,
            );
        });

        $fresh = $this->baseQuery()->where('lr.id', $leave->id)->first();

        return response()->json([
            'data' => $this->formatRow($fresh),
            'updated_attendance_dates' => $updatedDates,
        ])->header('Cache-Control', 'no-store');
    }

    /**
     * @param  array<string, mixed>  $validated
     */
    public function attachment(Request $request, string $id)
    {
        if (! Str::isUuid($id)) {
            return ApiError::response('LEAVE_REQUEST_NOT_FOUND', 'Pengajuan izin tidak ditemukan.', 404);
        }

        $user = $request->user();
        $leave = $user === null ? null : DB::table('leave_requests')->where('id', $id)->first();

        if ($leave === null) {
            return ApiError::response('LEAVE_REQUEST_NOT_FOUND', 'Pengajuan izin tidak ditemukan.', 404);
        }

        $isOwner = $leave->student_id === $user->id || $leave->submitted_by === $user->id;
        if (! $isOwner && ! $user->hasPermission('leave.view') && ! $user->hasPermission('leave.approve')) {
            return ApiError::response('FORBIDDEN', 'Anda tidak memiliki izin untuk melihat lampiran izin.', 403);
        }

        return $this->downloadAttachment((string) $leave->attachment_path);
    }

    public function portalAttachment(Request $request, string $id)
    {
        $studentId = (string) $request->session()->get(PortalSession::STUDENT_ID);

        $leave = Str::isUuid($id)
            ? DB::table('leave_requests')->where('id', $id)->where('student_id', $studentId)->first()
            : null;

        if ($leave === null) {
            return ApiError::response('LEAVE_REQUEST_NOT_FOUND', 'Pengajuan izin tidak ditemukan.', 404);
        }

        return $this->downloadAttachment((string) $leave->attachment_path);
    }

    private function downloadAttachment(?string $path)
    {
        if ($path === null || ! Str::startsWith($path, 'leave-attachments/')) {
            return ApiError::response('ATTACHMENT_NOT_FOUND', 'Lampiran tidak ditemukan.', 404);
        }

        if (! Storage::disk('local')->exists($path)) {
            return ApiError::response('ATTACHMENT_NOT_FOUND', 'Lampiran tidak ditemukan.', 404);
        }

        return Storage::disk('local')->response($path, null, ['Cache-Control' => 'private, no-store']);
    }

    private function createLeaveRequest(
        string $studentId,
        string $submittedBy,
        array $validated,
        string $auditAction,
        Request $request,
    ): JsonResponse {
        $id = (string) Str::uuid();
        $now = now();

        if ($request->hasFile('attachment')) {
            $validated['attachment_path'] = $request->file('attachment')->store('leave-attachments', 'local');
        }

        DB::table('leave_requests')->insert([
            'id' => $id,
            'student_id' => $studentId,
            'submitted_by' => $submittedBy,
            'leave_type' => $validated['leave_type'],
            'start_date' => $validated['start_date'],
            'end_date' => $validated['end_date'],
            'attachment_path' => $validated['attachment_path'] ?? null,
            'reason' => trim((string) $validated['reason']),
            'status' => 'PENDING',
            'created_at' => $now,
        ]);

        $fresh = $this->baseQuery()->where('lr.id', $id)->first();
        $formatted = $this->formatRow($fresh);

        AuditLogger::record(
            $submittedBy,
            $auditAction,
            'leave_requests',
            $id,
            null,
            $formatted,
            $request,
        );

        return response()->json(['data' => $formatted], 201)
            ->header('Cache-Control', 'no-store');
    }

    private function resolveNotificationRecipient(string $studentId, string $submittedBy): string
    {
        $submitterPhone = DB::table('users')->where('id', $submittedBy)->value('phone_wa');
        if (is_string($submitterPhone) && $submitterPhone !== '') {
            return $submitterPhone;
        }

        $guardianPhone = DB::table('student_guardians as sg')
            ->join('users as g', 'g.id', '=', 'sg.guardian_user_id')
            ->where('sg.student_id', $studentId)
            ->whereNotNull('g.phone_wa')
            ->orderByDesc('sg.is_primary')
            ->value('g.phone_wa');

        if (is_string($guardianPhone) && $guardianPhone !== '') {
            return $guardianPhone;
        }

        $studentPhone = DB::table('users')->where('id', $studentId)->value('phone_wa');

        return is_string($studentPhone) && $studentPhone !== '' ? $studentPhone : 'guardian-unassigned';
    }

    private function baseQuery()
    {
        return DB::table('leave_requests as lr')
            ->join('users as stu', 'stu.id', '=', 'lr.student_id')
            ->join('users as sub', 'sub.id', '=', 'lr.submitted_by')
            ->leftJoin('users as dec', 'dec.id', '=', 'lr.decided_by')
            ->leftJoin('student_profiles as sp', 'sp.user_id', '=', 'stu.id')
            ->leftJoin('classrooms as c', 'c.id', '=', 'sp.classroom_id')
            ->select([
                'lr.id',
                'lr.student_id',
                'lr.submitted_by',
                'lr.leave_type',
                'lr.start_date',
                'lr.end_date',
                'lr.attachment_path',
                'lr.reason',
                'lr.status',
                'lr.decided_by',
                'lr.decided_at',
                'lr.decision_note',
                'lr.created_at',
                'stu.full_name as student_name',
                'stu.identity_number as student_identity',
                'c.id as classroom_id',
                'c.name as classroom_name',
                'sub.full_name as submitted_by_name',
                'dec.full_name as decided_by_name',
            ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function formatRow(object $r): array
    {
        return [
            'id' => $r->id,
            'student_id' => $r->student_id,
            'student_name' => $r->student_name,
            'student_identity' => $r->student_identity,
            'classroom_id' => $r->classroom_id !== null ? (int) $r->classroom_id : null,
            'classroom_name' => $r->classroom_name,
            'submitted_by' => $r->submitted_by,
            'submitted_by_name' => $r->submitted_by_name,
            'leave_type' => $r->leave_type,
            'start_date' => (string) $r->start_date,
            'end_date' => (string) $r->end_date,
            'attachment_path' => $r->attachment_path,
            'reason' => $r->reason,
            'status' => $r->status,
            'decided_by' => $r->decided_by,
            'decided_by_name' => $r->decided_by_name,
            'decided_at' => $r->decided_at !== null ? Carbon::parse($r->decided_at)->toIso8601String() : null,
            'decision_note' => $r->decision_note,
            'created_at' => Carbon::parse($r->created_at)->toIso8601String(),
        ];
    }
}
