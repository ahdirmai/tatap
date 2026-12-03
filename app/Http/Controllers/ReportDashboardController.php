<?php

namespace App\Http\Controllers;

use App\Services\AttendanceDateResolver;
use App\Services\AuditLogger;
use App\Services\LicenseService;
use App\Support\ApiError;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/**
 * e-Rapor attendance exports, student/scoped history, executive (P1) & operational (T10) dashboards
 * (F-21, F-28, F-29, F-30; EXPORT-01/02, HIST-01, DASH-01/02).
 */
class ReportDashboardController extends Controller
{
    public function __construct(
        private readonly AttendanceDateResolver $resolver,
        private readonly LicenseService $license,
    ) {}

    public function exportAttendance(Request $request): JsonResponse|Response
    {
        $user = $request->user();

        $validated = $request->validate([
            'format' => ['sometimes', 'string', Rule::in(['csv', 'json'])],
            'classroom_id' => ['sometimes', 'integer', 'min:1'],
            'semester_id' => ['sometimes', 'integer', 'min:1'],
            'academic_year_id' => ['sometimes', 'integer', 'min:1'],
            'from' => ['sometimes', 'date_format:Y-m-d'],
            'to' => ['sometimes', 'date_format:Y-m-d'],
        ]);

        $format = $validated['format'] ?? 'csv';
        $classroomId = isset($validated['classroom_id']) ? (int) $validated['classroom_id'] : null;

        // Enforce homeroom scope for wali_kelas (EXPORT-02 / 11 §3).
        $hasSchoolWide = $user->hasRole('kepala_sekolah') || $user->hasRole('operator_tu');
        $allowedClassroomIds = null;

        if (! $hasSchoolWide && $user->hasRole('wali_kelas')) {
            $allowedClassroomIds = DB::table('classrooms')
                ->where('homeroom_teacher_id', $user->id)
                ->pluck('id')
                ->map(static fn ($id): int => (int) $id)
                ->all();

            if ($classroomId !== null && ! in_array($classroomId, $allowedClassroomIds, true)) {
                return ApiError::response('FORBIDDEN', 'Wali kelas hanya diperbolehkan mengekspor data rombel perwaliannya.', 403);
            }
        }

        $tz = $this->schoolTimezone();
        $semester = isset($validated['semester_id'])
            ? DB::table('semesters')->where('id', (int) $validated['semester_id'])->first()
            : DB::table('semesters')->where('is_active', true)->first();

        $from = $validated['from'] ?? ($semester !== null ? (string) $semester->starts_on : now($tz)->startOfMonth()->toDateString());
        $to = $validated['to'] ?? ($semester !== null ? (string) $semester->ends_on : now($tz)->toDateString());

        if ($from > $to) {
            return ApiError::response('VALIDATION_ERROR', 'Tanggal from tidak boleh melebihi tanggal to.', 422);
        }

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
        if ($classroomId !== null) {
            $studentsQuery->where('sp.classroom_id', $classroomId);
        }
        if (isset($validated['academic_year_id'])) {
            $studentsQuery->where('c.academic_year_id', (int) $validated['academic_year_id']);
        }

        $students = $studentsQuery
            ->orderBy('c.name')
            ->orderBy('u.full_name')
            ->select([
                'u.id as student_id',
                'u.identity_number as nisn',
                'u.full_name as nama',
                'c.id as classroom_id',
                'c.name as kelas',
            ])
            ->get();

        $studentIds = $students->pluck('student_id')->all();

        $dayCounts = [];
        $bolosCounts = [];

        if ($studentIds !== []) {
            $attRows = DB::table('attendance_days')
                ->whereIn('user_id', $studentIds)
                ->whereBetween('attendance_date', [$from, $to])
                ->select('user_id', 'day_status', DB::raw('COUNT(*) as total'))
                ->groupBy('user_id', 'day_status')
                ->get();

            foreach ($attRows as $r) {
                $dayCounts[$r->user_id][$r->day_status] = (int) $r->total;
            }

            $bolosCounts = DB::table('lesson_attendances as la')
                ->join('teaching_sessions as ts', 'ts.id', '=', 'la.session_id')
                ->whereIn('la.student_id', $studentIds)
                ->whereBetween('ts.session_date', [$from, $to])
                ->where('la.status', 'BOLOS_JP')
                ->select('la.student_id', DB::raw('COUNT(*) as total'))
                ->groupBy('la.student_id')
                ->pluck('total', 'la.student_id')
                ->all();
        }

        $rows = [];
        foreach ($students as $s) {
            $c = $dayCounts[$s->student_id] ?? [];
            $hadir = (int) ($c['HADIR'] ?? 0);
            $terlambat = (int) ($c['TERLAMBAT'] ?? 0);
            $sakit = (int) ($c['SAKIT'] ?? 0);
            $izin = (int) ($c['IZIN'] ?? 0);
            $dispensasi = (int) ($c['DISPENSASI'] ?? 0);
            $alpha = (int) ($c['ALPHA'] ?? 0);
            $bolosJp = (int) ($bolosCounts[$s->student_id] ?? 0);

            $effectivePresent = $hadir + $terlambat + $dispensasi;
            $effectiveTotal = $effectivePresent + $sakit + $izin + $alpha;
            $percentage = $effectiveTotal > 0
                ? round(($effectivePresent / $effectiveTotal) * 100, 1)
                : 0.0;

            $rows[] = [
                'student_id' => $s->student_id,
                'nisn' => (string) $s->nisn,
                'nama' => (string) $s->nama,
                'kelas' => (string) ($s->kelas ?? '-'),
                'hadir' => $hadir,
                'terlambat' => $terlambat,
                'sakit' => $sakit,
                'izin' => $izin + $dispensasi,
                'alpha' => $alpha,
                'bolos_jp' => $bolosJp,
                'persentase_kehadiran' => number_format($percentage, 1, '.', '').'%',
            ];
        }

        AuditLogger::record(
            $user->id,
            'report.export_attendance',
            'reports',
            null,
            null,
            [
                'format' => $format,
                'classroom_id' => $classroomId,
                'semester_id' => $semester?->id,
                'from' => $from,
                'to' => $to,
                'rows_count' => count($rows),
            ],
            $request,
        );

        if ($format === 'json') {
            return response()->json([
                'data' => $rows,
                'meta' => [
                    'from' => $from,
                    'to' => $to,
                    'semester_id' => $semester !== null ? (int) $semester->id : null,
                    'total_students' => count($rows),
                ],
            ])->header('Cache-Control', 'no-store');
        }

        $stream = fopen('php://temp', 'r+');
        fputcsv($stream, [
            'NISN',
            'Nama',
            'Kelas',
            'Hadir',
            'Terlambat',
            'Sakit',
            'Izin',
            'Alpha',
            'Bolos JP',
            'Persentase Kehadiran',
        ]);

        foreach ($rows as $row) {
            fputcsv($stream, [
                $this->csvSafe($row['nisn']),
                $this->csvSafe($row['nama']),
                $this->csvSafe($row['kelas']),
                $row['hadir'],
                $row['terlambat'],
                $row['sakit'],
                $row['izin'],
                $row['alpha'],
                $row['bolos_jp'],
                $row['persentase_kehadiran'],
            ]);
        }

        rewind($stream);
        $csv = (string) stream_get_contents($stream);
        fclose($stream);

        return response($csv, 200, [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Content-Disposition' => sprintf('attachment; filename="erapor-kehadiran-%s-%s.csv"', $from, $to),
            'Cache-Control' => 'no-store',
        ]);
    }

    public function history(Request $request): JsonResponse
    {
        $user = $request->user();

        $validated = $request->validate([
            'student_id' => ['sometimes', 'uuid'],
            'from' => ['sometimes', 'date_format:Y-m-d'],
            'to' => ['sometimes', 'date_format:Y-m-d'],
        ]);

        $hasSchoolWide = $user->hasRole('kepala_sekolah') || $user->hasRole('guru_bk');
        $isWali = $user->hasRole('wali_kelas');
        $isStudentOnly = $user->hasRole('siswa') && ! $hasSchoolWide && ! $isWali;

        if ($isStudentOnly) {
            if (isset($validated['student_id']) && $validated['student_id'] !== $user->id) {
                return ApiError::response('FORBIDDEN', 'Siswa hanya dapat melihat riwayat milik sendiri.', 403);
            }
            $studentId = $user->id;
        } else {
            if (! isset($validated['student_id'])) {
                if ($user->hasRole('siswa')) {
                    $studentId = $user->id;
                } else {
                    return ApiError::response('VALIDATION_ERROR', 'Parameter student_id wajib diisi.', 422);
                }
            } else {
                $studentId = $validated['student_id'];
            }

            if (! $hasSchoolWide && $isWali) {
                $studentClassroomId = DB::table('student_profiles')->where('user_id', $studentId)->value('classroom_id');
                $isHomeroom = $studentClassroomId !== null && DB::table('classrooms')
                    ->where('id', (int) $studentClassroomId)
                    ->where('homeroom_teacher_id', $user->id)
                    ->exists();

                if (! $isHomeroom) {
                    return ApiError::response('FORBIDDEN', 'Siswa berada di luar scope rombel perwalian Anda.', 403);
                }
            }
        }

        $student = DB::table('users as u')
            ->leftJoin('student_profiles as sp', 'sp.user_id', '=', 'u.id')
            ->leftJoin('classrooms as c', 'c.id', '=', 'sp.classroom_id')
            ->where('u.id', $studentId)
            ->whereNull('u.deleted_at')
            ->select([
                'u.id',
                'u.identity_number',
                'u.full_name',
                'c.id as classroom_id',
                'c.name as classroom_name',
                'sp.discipline_points',
            ])
            ->first();

        if ($student === null) {
            return ApiError::response('STUDENT_NOT_FOUND', 'Siswa tidak ditemukan.', 404);
        }

        $tz = $this->schoolTimezone();
        $from = $validated['from'] ?? now($tz)->subDays(30)->toDateString();
        $to = $validated['to'] ?? now($tz)->toDateString();

        // Auto-expire overdue gate passes before reading active passes.
        DB::table('gate_passes')
            ->where('student_id', $studentId)
            ->where('status', 'ACTIVE')
            ->where('valid_until', '<=', now())
            ->update(['status' => 'EXPIRED']);

        $attendanceDays = DB::table('attendance_days')
            ->where('user_id', $studentId)
            ->whereBetween('attendance_date', [$from, $to])
            ->orderByDesc('attendance_date')
            ->get()
            ->map(static fn (object $d): array => [
                'id' => $d->id,
                'attendance_date' => (string) $d->attendance_date,
                'day_status' => $d->day_status,
                'departure_status' => $d->departure_status,
                'first_in_at' => $d->first_in_at !== null ? Carbon::parse($d->first_in_at)->toIso8601String() : null,
                'last_out_at' => $d->last_out_at !== null ? Carbon::parse($d->last_out_at)->toIso8601String() : null,
                'late_minutes' => (int) $d->late_minutes,
                'late_reason' => $d->late_reason,
            ])
            ->values()
            ->all();

        $gateEvents = DB::table('gate_events')
            ->where('user_id', $studentId)
            ->whereBetween('attended_on', [$from, $to])
            ->orderByDesc('occurred_at')
            ->limit(100)
            ->get()
            ->map(static fn (object $e): array => [
                'id' => $e->id,
                'direction' => $e->direction,
                'method' => $e->method,
                'status' => $e->status,
                'attended_on' => (string) $e->attended_on,
                'occurred_at' => Carbon::parse($e->occurred_at)->toIso8601String(),
            ])
            ->values()
            ->all();

        $violations = DB::table('violations as v')
            ->join('violation_types as vt', 'vt.id', '=', 'v.violation_type_id')
            ->where('v.student_id', $studentId)
            ->orderByDesc('v.occurred_at')
            ->limit(100)
            ->select([
                'v.id',
                'vt.code as violation_code',
                'vt.name as violation_name',
                'v.points',
                'v.source_type',
                'v.occurred_at',
                'v.note',
                'v.voided_at',
            ])
            ->get()
            ->map(static fn (object $v): array => [
                'id' => $v->id,
                'violation_code' => $v->violation_code,
                'violation_name' => $v->violation_name,
                'points' => (int) $v->points,
                'source_type' => $v->source_type,
                'occurred_at' => Carbon::parse($v->occurred_at)->toIso8601String(),
                'note' => $v->note,
                'is_voided' => $v->voided_at !== null,
            ])
            ->values()
            ->all();

        $activeGatePasses = DB::table('gate_passes')
            ->where('student_id', $studentId)
            ->where('status', 'ACTIVE')
            ->orderByDesc('created_at')
            ->select('id', 'reason', 'valid_from', 'valid_until', 'status', 'created_at')
            ->get()
            ->map(static fn (object $gp): array => [
                'id' => $gp->id,
                'reason' => $gp->reason,
                'valid_from' => Carbon::parse($gp->valid_from)->toIso8601String(),
                'valid_until' => Carbon::parse($gp->valid_until)->toIso8601String(),
                'status' => $gp->status,
            ])
            ->values()
            ->all();

        $leaveRequests = DB::table('leave_requests')
            ->where('student_id', $studentId)
            ->orderByDesc('created_at')
            ->limit(50)
            ->select('id', 'leave_type', 'start_date', 'end_date', 'reason', 'status', 'decision_note', 'created_at')
            ->get()
            ->map(static fn (object $lr): array => [
                'id' => $lr->id,
                'leave_type' => $lr->leave_type,
                'start_date' => (string) $lr->start_date,
                'end_date' => (string) $lr->end_date,
                'reason' => $lr->reason,
                'status' => $lr->status,
                'decision_note' => $lr->decision_note,
                'created_at' => Carbon::parse($lr->created_at)->toIso8601String(),
            ])
            ->values()
            ->all();

        $bolosCount = DB::table('lesson_attendances as la')
            ->join('teaching_sessions as ts', 'ts.id', '=', 'la.session_id')
            ->where('la.student_id', $studentId)
            ->whereBetween('ts.session_date', [$from, $to])
            ->where('la.status', 'BOLOS_JP')
            ->count();

        $summary = [
            'HADIR' => 0,
            'TERLAMBAT' => 0,
            'SAKIT' => 0,
            'IZIN' => 0,
            'DISPENSASI' => 0,
            'ALPHA' => 0,
            'BOLOS_JP' => (int) $bolosCount,
            'discipline_points' => (int) ($student->discipline_points ?? 0),
        ];

        foreach ($attendanceDays as $d) {
            if (array_key_exists($d['day_status'], $summary)) {
                $summary[$d['day_status']]++;
            }
        }

        return response()->json([
            'data' => [
                'student' => [
                    'id' => $student->id,
                    'identity_number' => $student->identity_number,
                    'full_name' => $student->full_name,
                    'classroom_id' => $student->classroom_id !== null ? (int) $student->classroom_id : null,
                    'classroom_name' => $student->classroom_name,
                    'discipline_points' => (int) ($student->discipline_points ?? 0),
                ],
                'period' => ['from' => $from, 'to' => $to],
                'summary' => $summary,
                'attendance_days' => $attendanceDays,
                'gate_events' => $gateEvents,
                'violations' => $violations,
                'active_gate_passes' => $activeGatePasses,
                'leave_requests' => $leaveRequests,
            ],
        ])->header('Cache-Control', 'no-store');
    }

    public function executiveDashboard(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'date' => ['sometimes', 'date_format:Y-m-d'],
        ]);

        $tz = $this->schoolTimezone();
        $today = $validated['date'] ?? now($tz)->toDateString();
        $trendStart = Carbon::createFromFormat('Y-m-d', $today, $tz)->subDays(6)->toDateString();

        $totalActiveStudents = (int) DB::table('student_profiles as sp')
            ->join('users as u', 'u.id', '=', 'sp.user_id')
            ->where('u.is_active', true)
            ->whereNull('u.deleted_at')
            ->count();

        // Today's attendance counts.
        $todayCounts = [
            'HADIR' => 0,
            'TERLAMBAT' => 0,
            'BELUM_HADIR' => 0,
            'IZIN' => 0,
            'SAKIT' => 0,
            'ALPHA' => 0,
            'DISPENSASI' => 0,
            'BOLOS_JP' => 0,
        ];

        $todayGrouped = DB::table('attendance_days as ad')
            ->join('users as u', 'u.id', '=', 'ad.user_id')
            ->where('ad.attendance_date', $today)
            ->where('u.is_active', true)
            ->whereNull('u.deleted_at')
            ->select('ad.day_status', DB::raw('COUNT(*) as total'))
            ->groupBy('ad.day_status')
            ->pluck('total', 'day_status');

        $recordedToday = 0;
        foreach ($todayGrouped as $status => $cnt) {
            if (array_key_exists($status, $todayCounts)) {
                $todayCounts[$status] = (int) $cnt;
                $recordedToday += (int) $cnt;
            }
        }
        if ($totalActiveStudents > $recordedToday) {
            $todayCounts['BELUM_HADIR'] += ($totalActiveStudents - $recordedToday);
        }

        $todayCounts['BOLOS_JP'] = (int) DB::table('lesson_attendances as la')
            ->join('teaching_sessions as ts', 'ts.id', '=', 'la.session_id')
            ->where('ts.session_date', $today)
            ->where('la.status', 'BOLOS_JP')
            ->distinct('la.student_id')
            ->count('la.student_id');

        $presentToday = $todayCounts['HADIR'] + $todayCounts['TERLAMBAT'] + $todayCounts['DISPENSASI'];
        $todayRatePct = $totalActiveStudents > 0
            ? round(($presentToday / $totalActiveStudents) * 100, 1)
            : 0.0;

        // 7-day trend & late/bolos trend.
        $trendAtt = DB::table('attendance_days')
            ->whereBetween('attendance_date', [$trendStart, $today])
            ->select('attendance_date', 'day_status', DB::raw('COUNT(*) as total'))
            ->groupBy('attendance_date', 'day_status')
            ->get();

        $trendByDate = [];
        foreach ($trendAtt as $r) {
            $trendByDate[(string) $r->attendance_date][$r->day_status] = (int) $r->total;
        }

        $trendBolos = DB::table('lesson_attendances as la')
            ->join('teaching_sessions as ts', 'ts.id', '=', 'la.session_id')
            ->whereBetween('ts.session_date', [$trendStart, $today])
            ->where('la.status', 'BOLOS_JP')
            ->select('ts.session_date', DB::raw('COUNT(DISTINCT la.student_id) as total'))
            ->groupBy('ts.session_date')
            ->pluck('total', 'ts.session_date')
            ->all();

        $trend7Days = [];
        $lateBolosTrend = [];
        $cursor = Carbon::createFromFormat('Y-m-d', $trendStart, $tz);
        $end = Carbon::createFromFormat('Y-m-d', $today, $tz);

        for (; $cursor->lte($end); $cursor->addDay()) {
            $d = $cursor->toDateString();
            $c = $trendByDate[$d] ?? [];
            $present = (int) ($c['HADIR'] ?? 0) + (int) ($c['TERLAMBAT'] ?? 0) + (int) ($c['DISPENSASI'] ?? 0);
            $late = (int) ($c['TERLAMBAT'] ?? 0);
            $absent = (int) ($c['ALPHA'] ?? 0) + (int) ($c['SAKIT'] ?? 0) + (int) ($c['IZIN'] ?? 0);
            $bolos = (int) ($trendBolos[$d] ?? 0);
            $rate = $totalActiveStudents > 0 ? round(($present / $totalActiveStudents) * 100, 1) : 0.0;

            $trend7Days[] = [
                'date' => $d,
                'present' => $present,
                'late' => $late,
                'absent' => $absent,
                'bolos' => $bolos,
                'attendance_rate_pct' => $rate,
            ];

            $lateBolosTrend[] = [
                'date' => $d,
                'late' => $late,
                'bolos' => $bolos,
            ];
        }

        // Classroom breakdown / leaderboard.
        $classrooms = DB::table('classrooms as c')
            ->leftJoin('student_profiles as sp', 'sp.classroom_id', '=', 'c.id')
            ->leftJoin('users as u', function ($join): void {
                $join->on('u.id', '=', 'sp.user_id')
                    ->where('u.is_active', '=', true)
                    ->whereNull('u.deleted_at');
            })
            ->select('c.id', 'c.name', 'c.grade_level', DB::raw('COUNT(u.id) as total_students'))
            ->groupBy('c.id', 'c.name', 'c.grade_level')
            ->get();

        $classAttToday = DB::table('attendance_days as ad')
            ->leftJoin('student_profiles as sp', 'sp.user_id', '=', 'ad.user_id')
            ->where('ad.attendance_date', $today)
            ->select(
                DB::raw('COALESCE(ad.classroom_id, sp.classroom_id) as cid'),
                'ad.day_status',
                DB::raw('COUNT(*) as total'),
            )
            ->groupBy('cid', 'ad.day_status')
            ->get();

        $classAttMap = [];
        foreach ($classAttToday as $row) {
            if ($row->cid !== null) {
                $classAttMap[(int) $row->cid][$row->day_status] = (int) $row->total;
            }
        }

        $classBolosToday = DB::table('lesson_attendances as la')
            ->join('teaching_sessions as ts', 'ts.id', '=', 'la.session_id')
            ->join('subject_schedules as ss', 'ss.id', '=', 'ts.schedule_id')
            ->where('ts.session_date', $today)
            ->where('la.status', 'BOLOS_JP')
            ->select('ss.classroom_id', DB::raw('COUNT(DISTINCT la.student_id) as total'))
            ->groupBy('ss.classroom_id')
            ->pluck('total', 'ss.classroom_id')
            ->all();

        $leaderboard = [];
        foreach ($classrooms as $cls) {
            $cid = (int) $cls->id;
            $totalStu = (int) $cls->total_students;
            $m = $classAttMap[$cid] ?? [];
            $present = (int) ($m['HADIR'] ?? 0) + (int) ($m['TERLAMBAT'] ?? 0) + (int) ($m['DISPENSASI'] ?? 0);
            $late = (int) ($m['TERLAMBAT'] ?? 0);
            $absent = (int) ($m['ALPHA'] ?? 0) + (int) ($m['SAKIT'] ?? 0) + (int) ($m['IZIN'] ?? 0);
            $bolos = (int) ($classBolosToday[$cid] ?? 0);
            $rate = $totalStu > 0 ? round(($present / $totalStu) * 100, 1) : 0.0;

            $leaderboard[] = [
                'classroom_id' => $cid,
                'name' => $cls->name,
                'grade_level' => $cls->grade_level,
                'total_students' => $totalStu,
                'present' => $present,
                'late' => $late,
                'absent' => $absent,
                'bolos' => $bolos,
                'attendance_rate_pct' => $rate,
            ];
        }

        usort($leaderboard, static fn (array $a, array $b): int => ($b['attendance_rate_pct'] <=> $a['attendance_rate_pct']) ?: strcmp($a['name'], $b['name']));

        // Pending document approvals count.
        $pendingDocumentsCount = (int) DB::table('document_requests')
            ->where('status', 'PENDING')
            ->count();

        // Early warning summary (30-day window / active semester).
        $earlyWarningSummary = $this->computeEarlyWarningSummary($tz);

        return response()->json([
            'data' => [
                'today' => [
                    'date' => $today,
                    'calendar' => $this->resolver->resolve($today),
                    'total_active_students' => $totalActiveStudents,
                    'present_count' => $presentToday,
                    'attendance_rate_pct' => $todayRatePct,
                    'counts' => $todayCounts,
                ],
                'trend_7_days' => $trend7Days,
                'classrooms' => $leaderboard,
                'late_bolos_trend' => $lateBolosTrend,
                'pending_documents_count' => $pendingDocumentsCount,
                'early_warning_summary' => $earlyWarningSummary,
                'generated_at' => now()->toIso8601String(),
            ],
        ])->header('Cache-Control', 'no-store');
    }

    public function operationalDashboard(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'date' => ['sometimes', 'date_format:Y-m-d'],
        ]);

        $tz = $this->schoolTimezone();
        $today = $validated['date'] ?? now($tz)->toDateString();
        $now = now();

        // 1. Active devices & last seen (NEVER include secret_encrypted!).
        $devices = DB::table('devices')
            ->orderByDesc('is_active')
            ->orderBy('code')
            ->select('id', 'code', 'name', 'location', 'is_active', 'last_seen_at')
            ->get();

        $activeDevicesCount = $devices->where('is_active', true)->count();
        $onlineRecentlyCount = $devices->filter(static function (object $d) use ($now): bool {
            return (bool) $d->is_active
                && $d->last_seen_at !== null
                && Carbon::parse($d->last_seen_at)->gte($now->copy()->subMinutes(15));
        })->count();

        $deviceList = $devices->map(static fn (object $d): array => [
            'id' => $d->id,
            'code' => $d->code,
            'name' => $d->name,
            'location' => $d->location,
            'is_active' => (bool) $d->is_active,
            'last_seen_at' => $d->last_seen_at !== null ? Carbon::parse($d->last_seen_at)->toIso8601String() : null,
        ])->values()->all();

        // 2. Today's gate scans & offline synced count.
        $gateTodayTotal = (int) DB::table('gate_events')->where('attended_on', $today)->count();
        $gateTodayOffline = (int) DB::table('gate_events')
            ->where('attended_on', $today)
            ->where('synced_offline', true)
            ->count();
        $gateTodayProvisional = (int) DB::table('gate_events')
            ->where('attended_on', $today)
            ->where('status', 'PROVISIONAL')
            ->count();
        $gateTodayRejected = (int) DB::table('gate_scan_attempts')
            ->where('attended_on', $today)
            ->count();

        // 3. Outbox queue counts (PENDING / SENT / FAILED).
        $outboxRaw = DB::table('notifications_outbox')
            ->select('status', DB::raw('COUNT(*) as total'))
            ->groupBy('status')
            ->pluck('total', 'status');

        $outbox = [
            'PENDING' => (int) ($outboxRaw['PENDING'] ?? 0),
            'SENT' => (int) ($outboxRaw['SENT'] ?? 0),
            'FAILED' => (int) ($outboxRaw['FAILED'] ?? 0),
        ];

        // 4. Face enrollment progress %.
        $activeStudentsBase = DB::table('users as u')
            ->join('user_roles as ur', 'ur.user_id', '=', 'u.id')
            ->join('roles as r', 'r.id', '=', 'ur.role_id')
            ->where('r.name', 'siswa')
            ->where('u.is_active', true)
            ->whereNull('u.deleted_at');

        $totalActiveStudents = (int) (clone $activeStudentsBase)->count();

        $enrolledStudents = (int) (clone $activeStudentsBase)
            ->whereExists(function ($q): void {
                $q->select(DB::raw(1))
                    ->from('face_embeddings as fe')
                    ->whereColumn('fe.user_id', 'u.id')
                    ->where('fe.is_active', true);
            })
            ->count();

        $enrollmentPct = $totalActiveStudents > 0
            ? round(($enrolledStudents / $totalActiveStudents) * 100, 1)
            : 0.0;

        $pendingReviews = (int) DB::table('enrollment_reviews')
            ->where('status', 'PENDING')
            ->count();

        // 5. License status derived from school_settings (03 §2.2).
        $settings = DB::table('school_settings')->where('id', 1)->first();
        // Single source of truth: signature/fingerprint/expiry/grace are decided by LicenseService.
        $licenseStatus = $this->license->status(persistState: false)['status'];

        // 6. Data Health issues computed server-side from existing tables (03 §2 notes).
        $studentsWithoutClassroom = (int) (clone $activeStudentsBase)
            ->leftJoin('student_profiles as sp', 'sp.user_id', '=', 'u.id')
            ->whereNull('sp.classroom_id')
            ->count();

        $studentsWithoutGuardian = (int) (clone $activeStudentsBase)
            ->whereNotExists(function ($q): void {
                $q->select(DB::raw(1))
                    ->from('student_guardians as sg')
                    ->whereColumn('sg.student_id', 'u.id');
            })
            ->count();

        $studentsWithoutFace = max(0, $totalActiveStudents - $enrolledStudents);

        $studentsWithoutConsent = (int) (clone $activeStudentsBase)
            ->whereNotExists(function ($q): void {
                $q->select(DB::raw(1))
                    ->from('consents as cs')
                    ->whereColumn('cs.user_id', 'u.id')
                    ->where('cs.type', 'BIOMETRIC')
                    ->whereNull('cs.revoked_at');
            })
            ->count();

        $activeYearId = DB::table('academic_years')->where('is_active', true)->value('id');
        $classroomsWithoutHomeroomQuery = DB::table('classrooms')->whereNull('homeroom_teacher_id');
        if ($activeYearId !== null) {
            $classroomsWithoutHomeroomQuery->where('academic_year_id', $activeYearId);
        }
        $classroomsWithoutHomeroom = (int) $classroomsWithoutHomeroomQuery->count();

        $totalDataHealthIssues = $studentsWithoutClassroom
            + $studentsWithoutGuardian
            + $studentsWithoutFace
            + $studentsWithoutConsent
            + $classroomsWithoutHomeroom;

        return response()->json([
            'data' => [
                'date' => $today,
                'devices' => [
                    'total' => $devices->count(),
                    'active' => $activeDevicesCount,
                    'inactive' => $devices->count() - $activeDevicesCount,
                    'online_recently' => $onlineRecentlyCount,
                    'list' => $deviceList,
                ],
                'gate_activity_today' => [
                    'total_scans' => $gateTodayTotal,
                    'offline_synced_count' => $gateTodayOffline,
                    'provisional_count' => $gateTodayProvisional,
                    'rejected_attempts_count' => $gateTodayRejected,
                ],
                'outbox' => $outbox,
                'enrollment' => [
                    'total_active_students' => $totalActiveStudents,
                    'enrolled_students' => $enrolledStudents,
                    'progress_pct' => $enrollmentPct,
                    'pending_reviews' => $pendingReviews,
                ],
                'license' => [
                    'status' => $licenseStatus,
                    'expires_at' => $settings?->license_expires_at !== null ? Carbon::parse($settings->license_expires_at)->toIso8601String() : null,
                    'grace_days' => (int) ($settings?->license_grace_days ?? 14),
                    'grace_started_at' => $settings?->license_grace_started_at !== null ? Carbon::parse($settings->license_grace_started_at)->toIso8601String() : null,
                    'max_students' => (int) ($settings?->max_students ?? 1000),
                    'active_students' => $totalActiveStudents,
                ],
                'data_health' => [
                    'total_issues' => $totalDataHealthIssues,
                    'breakdown' => [
                        'students_without_classroom' => $studentsWithoutClassroom,
                        'students_without_guardian' => $studentsWithoutGuardian,
                        'students_without_face' => $studentsWithoutFace,
                        'students_without_biometric_consent' => $studentsWithoutConsent,
                        'classrooms_without_homeroom' => $classroomsWithoutHomeroom,
                    ],
                ],
                'generated_at' => $now->toIso8601String(),
            ],
        ])->header('Cache-Control', 'no-store');
    }

    /**
     * @return array{total_flagged: int, critical_count: int, high_count: int, warning_count: int}
     */
    private function computeEarlyWarningSummary(string $tz): array
    {
        $activeSemester = DB::table('semesters')->where('is_active', true)->first();
        $from = $activeSemester !== null ? (string) $activeSemester->starts_on : now($tz)->subDays(30)->toDateString();
        $to = $activeSemester !== null ? (string) $activeSemester->ends_on : now($tz)->toDateString();

        $students = DB::table('student_profiles as sp')
            ->join('users as u', 'u.id', '=', 'sp.user_id')
            ->where('u.is_active', true)
            ->whereNull('u.deleted_at')
            ->select('u.id as student_id', 'sp.discipline_points')
            ->get();

        $ids = $students->pluck('student_id')->all();
        if ($ids === []) {
            return ['total_flagged' => 0, 'critical_count' => 0, 'high_count' => 0, 'warning_count' => 0];
        }

        $att = DB::table('attendance_days')
            ->whereIn('user_id', $ids)
            ->whereBetween('attendance_date', [$from, $to])
            ->whereIn('day_status', ['ALPHA', 'TERLAMBAT'])
            ->select('user_id', 'day_status', DB::raw('COUNT(*) as total'))
            ->groupBy('user_id', 'day_status')
            ->get();

        $alphaMap = [];
        $lateMap = [];
        foreach ($att as $r) {
            if ($r->day_status === 'ALPHA') {
                $alphaMap[$r->user_id] = (int) $r->total;
            } else {
                $lateMap[$r->user_id] = (int) $r->total;
            }
        }

        $bolosMap = DB::table('lesson_attendances as la')
            ->join('teaching_sessions as ts', 'ts.id', '=', 'la.session_id')
            ->whereIn('la.student_id', $ids)
            ->whereBetween('ts.session_date', [$from, $to])
            ->where('la.status', 'BOLOS_JP')
            ->select('la.student_id', DB::raw('COUNT(*) as total'))
            ->groupBy('la.student_id')
            ->pluck('total', 'la.student_id')
            ->all();

        $critical = 0;
        $high = 0;
        $warning = 0;

        foreach ($students as $s) {
            $alpha = (int) ($alphaMap[$s->student_id] ?? 0);
            $late = (int) ($lateMap[$s->student_id] ?? 0);
            $bolos = (int) ($bolosMap[$s->student_id] ?? 0);
            $points = (int) $s->discipline_points;

            if ($alpha < 3 && $late < 5 && $bolos < 1 && $points < 25) {
                continue;
            }

            if ($points >= 75 || $alpha >= 6 || $bolos >= 3) {
                $critical++;
            } elseif ($points >= 50 || $alpha >= 5 || $bolos >= 2) {
                $high++;
            } else {
                $warning++;
            }
        }

        return [
            'total_flagged' => $critical + $high + $warning,
            'critical_count' => $critical,
            'high_count' => $high,
            'warning_count' => $warning,
        ];
    }

    private function csvSafe(string $value): string
    {
        if ($value !== '' && in_array($value[0], ['=', '+', '-', '@', "\t", "\r"], true)) {
            return "'".$value;
        }

        return $value;
    }

    private function schoolTimezone(): string
    {
        return (string) (DB::table('school_settings')->where('id', 1)->value('timezone') ?: 'Asia/Jakarta');
    }
}
