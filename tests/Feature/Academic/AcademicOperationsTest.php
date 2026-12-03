<?php

namespace Tests\Feature\Academic;

use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Tests\Feature\Auth\AuthTestCase;

class AcademicOperationsTest extends AuthTestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        // Freeze to a deterministic Thursday morning in Jakarta (2026-12-03 08:30 WIB = 01:30 UTC).
        Carbon::setTestNow(Carbon::create(2026, 12, 3, 8, 30, 0, 'Asia/Jakarta'));

        DB::table('school_settings')->insertOrIgnore([
            'id' => 1,
            'npsn' => '20100001',
            'school_name' => 'SMA Negeri 1 TATAP',
            'principal_name' => 'Drs. Budi Kepala',
            'timezone' => 'Asia/Jakarta',
            'gate_open_time' => '06:00',
            'late_after_time' => '07:00',
            'dismissal_time' => '15:00',
        ]);
    }

    public function test_calendar_crud_multi_date_conflicts_and_portal_readonly_d02(): void
    {
        $operator = $this->createUser('OP-CAL-01', ['operator_tu']);
        $student = $this->createUser('SIS-CAL-01', ['siswa']);
        $teacher = $this->createUser('GUR-CAL-01', ['guru_mapel']);
        [$yearId, $semesterId, $classroomId, $subjectId] = $this->seedAcademicStructure($teacher->id);

        // Thursday (day_of_week = 4) schedule ending at 14:00 -> triggers conflict when dismissal_time = 11:30.
        DB::table('subject_schedules')->insert([
            'semester_id' => $semesterId,
            'classroom_id' => $classroomId,
            'subject_id' => $subjectId,
            'teacher_id' => $teacher->id,
            'day_of_week' => 4,
            'jp_start' => 5,
            'jp_end' => 6,
            'start_time' => '12:30',
            'end_time' => '14:00',
            'is_active' => true,
        ]);

        $this->login($operator);

        // Multi-date override with early dismissal warning.
        $create = $this->postJson('/api/v1/calendar', [
            'dates' => ['2026-12-03', '2026-12-04'],
            'type' => 'EVENT',
            'gate_open_time' => '06:30',
            'dismissal_time' => '11:30',
            'note' => 'Jumat & Kamis cepat',
        ])->assertStatus(201);

        $this->assertStringContainsString('no-store', (string) $create->headers->get('Cache-Control'));
        $create->assertJsonCount(2, 'data');
        $create->assertJsonPath('warnings.0.code', 'DISMISSAL_BEFORE_SCHEDULE_END');

        $firstId = $create->json('data.0.id');
        $this->assertNotNull($firstId);

        // Update override by ID.
        $this->patchJson("/api/v1/calendar/{$firstId}", [
            'type' => 'HOLIDAY',
            'note' => 'Libur lokal',
        ])
            ->assertOk()
            ->assertJsonPath('data.type', 'HOLIDAY')
            ->assertJsonPath('data.gate_open_time', null)
            ->assertJsonPath('resolved.alpha_eligible', false)
            ->assertJsonPath('warnings.0.code', 'HOLIDAY_ROSTER_CONFLICT');

        // Read month range as student (read-only).
        $this->login($student);
        $this->getJson('/api/v1/calendar?month=2026-12')
            ->assertOk()
            ->assertJsonPath('meta.total', 2);

        $this->postJson('/api/v1/calendar', ['date' => '2026-12-10', 'type' => 'HOLIDAY'])
            ->assertStatus(403)
            ->assertJsonPath('error.code', 'FORBIDDEN');

        // Delete override as operator.
        $this->login($operator);
        $this->deleteJson("/api/v1/calendar/{$firstId}")->assertNoContent();
        $this->assertDatabaseMissing('academic_calendar', ['id' => $firstId], 'pg_test');

        // Audit logs recorded.
        $this->assertTrue(
            DB::table('audit_logs')->where('entity_type', 'academic_calendar')->count() >= 3
        );

        // Parent portal read-only calendar (D-02) works via AuthenticateParentPortal.
        $parent = $this->createUser('6281111110001', ['orang_tua'], password: null);
        DB::table('student_profiles')->insert(['user_id' => $student->id, 'classroom_id' => $classroomId]);
        DB::table('student_guardians')->insert([
            'student_id' => $student->id,
            'guardian_user_id' => $parent->id,
            'relation' => 'ibu',
            'is_primary' => true,
        ]);

        $rawToken = 'ml_'.Str::random(40);
        DB::table('magic_link_tokens')->insert([
            'user_id' => $parent->id,
            'student_id' => $student->id,
            'token_hash' => hash('sha256', $rawToken),
            'purpose' => 'PARENT_VIEW',
            'expires_at' => now()->addHours(12),
        ]);

        $this->flushSession();
        $exchange = $this->postJson('/api/v1/portal/session', ['token' => $rawToken])->assertOk();
        $cookie = $exchange->getCookie(config('session.cookie'), false);
        $this->withUnencryptedCookie(config('session.cookie'), $cookie->getValue());

        $this->getJson('/api/v1/portal/calendar?month=2026-12')
            ->assertOk()
            ->assertJsonPath('meta.total', 1);
    }

    public function test_substitutions_double_booking_rejection_and_closed_session_guard(): void
    {
        $piket = $this->createUser('PKT-INV-01', ['guru_piket']);
        $wali = $this->createUser('WLI-INV-01', ['wali_kelas']);
        $origTeacher = $this->createUser('GUR-ORIG-01', ['guru_mapel']);
        $subTeacher = $this->createUser('GUR-SUB-01', ['guru_mapel']);
        $busyTeacher = $this->createUser('GUR-BUSY-01', ['guru_mapel']);

        [$yearId, $semesterId, $classA, $subjectId] = $this->seedAcademicStructure($wali->id);
        $classB = DB::table('classrooms')->insertGetId([
            'academic_year_id' => $yearId,
            'grade_level' => 'XI',
            'name' => 'XI IPA 2',
        ]);

        // Schedule 1 on Thursday (2026-12-03, day_of_week = 4) JP 1-2.
        $schedule1 = DB::table('subject_schedules')->insertGetId([
            'semester_id' => $semesterId,
            'classroom_id' => $classA,
            'subject_id' => $subjectId,
            'teacher_id' => $origTeacher->id,
            'day_of_week' => 4,
            'jp_start' => 1,
            'jp_end' => 2,
            'start_time' => '07:15',
            'end_time' => '08:45',
            'is_active' => true,
        ]);

        // Schedule 2 overlapping JP 2-3 for busyTeacher -> must block double-booking!
        DB::table('subject_schedules')->insert([
            'semester_id' => $semesterId,
            'classroom_id' => $classB,
            'subject_id' => $subjectId,
            'teacher_id' => $busyTeacher->id,
            'day_of_week' => 4,
            'jp_start' => 2,
            'jp_end' => 3,
            'start_time' => '08:00',
            'end_time' => '09:30',
            'is_active' => true,
        ]);

        // RBAC-02: wali_kelas has inval.view only, cannot create substitution.
        $this->login($wali);
        $this->postJson('/api/v1/substitutions', [
            'schedule_id' => $schedule1,
            'date' => '2026-12-03',
            'substitute_teacher_id' => $subTeacher->id,
        ])->assertStatus(403);

        // guru_piket tries double-booked teacher -> 409 TEACHER_SCHEDULE_CONFLICT.
        $this->login($piket);
        $this->postJson('/api/v1/substitutions', [
            'schedule_id' => $schedule1,
            'date' => '2026-12-03',
            'substitute_teacher_id' => $busyTeacher->id,
            'reason' => 'Guru asli dinas luar',
        ])
            ->assertStatus(409)
            ->assertJsonPath('error.code', 'TEACHER_SCHEDULE_CONFLICT');

        // Assign free substitute teacher -> 201.
        $created = $this->postJson('/api/v1/substitutions', [
            'schedule_id' => $schedule1,
            'date' => '2026-12-03',
            'substitute_teacher_id' => $subTeacher->id,
            'reason' => 'Guru asli rapat',
        ])
            ->assertStatus(201)
            ->assertJsonPath('data.original_teacher.id', $origTeacher->id)
            ->assertJsonPath('data.substitute_teacher.id', $subTeacher->id);

        $subId = $created->json('data.id');

        // List joined substitutions.
        $this->getJson('/api/v1/substitutions?date=2026-12-03')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.classroom.name', 'XI IPA 1-T');

        // Revoke when no closed session -> 204.
        $this->deleteJson("/api/v1/substitutions/{$subId}")->assertNoContent();
        $this->assertDatabaseMissing('schedule_substitutions', ['id' => $subId], 'pg_test');

        // Re-create and mark session closed -> revoke must fail 409 SESSION_ALREADY_CLOSED.
        $subId2 = $this->postJson('/api/v1/substitutions', [
            'schedule_id' => $schedule1,
            'date' => '2026-12-03',
            'substitute_teacher_id' => $subTeacher->id,
        ])->assertStatus(201)->json('data.id');

        DB::table('teaching_sessions')->insert([
            'id' => (string) Str::uuid(),
            'schedule_id' => $schedule1,
            'teacher_id' => $subTeacher->id,
            'substitute_for_teacher_id' => $origTeacher->id,
            'session_date' => '2026-12-03',
            'opened_at' => now()->subHour(),
            'closed_at' => now(),
            'teaching_journal' => 'Materi turunan fungsi aljabar selesai.',
            'verification_method' => 'MANUAL',
        ]);

        $this->deleteJson("/api/v1/substitutions/{$subId2}")
            ->assertStatus(409)
            ->assertJsonPath('error.code', 'SESSION_ALREADY_CLOSED');
    }

    public function test_gate_monitor_satpam_minimal_view_and_late_followup(): void
    {
        $piket = $this->createUser('PKT-MON-01', ['guru_piket']);
        $satpam = $this->createUser('SAT-MON-01', ['satpam']);
        $student = $this->createUser('SIS-MON-01', ['siswa']);
        [, , $classroomId] = $this->seedAcademicStructure();

        DB::table('student_profiles')->insert([
            'user_id' => $student->id,
            'classroom_id' => $classroomId,
            'discipline_points' => 35,
        ]);

        $attId = (string) Str::uuid();
        DB::table('attendance_days')->insert([
            'id' => $attId,
            'user_id' => $student->id,
            'classroom_id' => $classroomId,
            'attendance_date' => '2026-12-03',
            'day_status' => 'TERLAMBAT',
            'first_in_at' => now()->subMinutes(45),
            'late_minutes' => 18,
        ]);

        DB::table('gate_events')->insert([
            'id' => (string) Str::uuid(),
            'client_event_id' => (string) Str::uuid(),
            'user_id' => $student->id,
            'direction' => 'IN',
            'method' => 'FACE_REC',
            'status' => 'LATE',
            'attended_on' => '2026-12-03',
            'occurred_at' => now()->subMinutes(45),
        ]);

        // Piket gets full late details including discipline_points.
        $this->login($piket);
        $this->getJson('/api/v1/gate/feed')
            ->assertOk()
            ->assertJsonPath('data.minimal_view', false)
            ->assertJsonPath('data.summary.TERLAMBAT', 1)
            ->assertJsonPath('data.late_students.0.discipline_points', 35)
            ->assertJsonCount(1, 'data.events');

        // Piket records late reason & marks handled.
        $this->postJson('/api/v1/gate/reasons', [
            'attendance_day_id' => $attId,
            'late_reason' => 'Ban sepeda motor bocor di jalan',
        ])
            ->assertOk()
            ->assertJsonPath('data.late_reason', 'Ban sepeda motor bocor di jalan')
            ->assertJsonPath('data.late_reason_by', $piket->id);

        $this->patchJson("/api/v1/attendance/{$attId}/late-followup")
            ->assertOk()
            ->assertJsonPath('data.late_handled_by', $piket->id);

        // Satpam gets strictly minimal gate view (no discipline_points, no late_reason, no late_handled_at).
        $this->login($satpam);
        $satpamFeed = $this->getJson('/api/v1/gate/feed')
            ->assertOk()
            ->assertJsonPath('data.minimal_view', true)
            ->assertJsonPath('data.late_students.0.late_minutes', 18);

        $lateItem = $satpamFeed->json('data.late_students.0');
        $this->assertArrayNotHasKey('discipline_points', $lateItem);
        $this->assertArrayNotHasKey('late_reason', $lateItem);
        $this->assertArrayNotHasKey('late_handled_at', $lateItem);

        // Satpam cannot write late reasons.
        $this->postJson('/api/v1/gate/reasons', [
            'attendance_day_id' => $attId,
            'late_reason' => 'Ditolak satpam',
        ])->assertStatus(403);
    }

    public function test_gate_pass_issue_student_scope_return_and_auto_expiry(): void
    {
        $piket = $this->createUser('PKT-GP-01', ['guru_piket']);
        $satpam = $this->createUser('SAT-GP-01', ['satpam']);
        $studentA = $this->createUser('SIS-GP-01', ['siswa']);
        $studentB = $this->createUser('SIS-GP-02', ['siswa']);
        [, , $classroomId] = $this->seedAcademicStructure();

        DB::table('student_profiles')->insert([
            ['user_id' => $studentA->id, 'classroom_id' => $classroomId],
            ['user_id' => $studentB->id, 'classroom_id' => $classroomId],
        ]);

        // Piket issues gate pass for student A.
        $this->login($piket);
        $issued = $this->postJson('/api/v1/gate-passes', [
            'student_id' => $studentA->id,
            'reason' => 'Kontrol kesehatan gigi di puskesmas',
            'valid_from' => now()->toIso8601String(),
            'valid_until' => now()->addHours(2)->toIso8601String(),
        ])
            ->assertStatus(201)
            ->assertJsonPath('data.status', 'ACTIVE')
            ->assertJsonPath('data.printable.template', 'PR-03');

        $passAId = $issued->json('data.id');
        $qrToken = $issued->json('data.qr_token');
        $this->assertNotEmpty($qrToken);

        // DB stores SHA-256 hash, never plaintext token.
        $storedHash = DB::table('gate_passes')->where('id', $passAId)->value('token_hash');
        $this->assertSame(hash('sha256', $qrToken), $storedHash);

        // Also issue pass for student B that will expire shortly.
        $passBId = $this->postJson('/api/v1/gate-passes', [
            'student_id' => $studentB->id,
            'reason' => 'Mengambil berkas lomba di rumah',
            'valid_from' => now()->subMinutes(30)->toIso8601String(),
            'valid_until' => now()->addMinutes(5)->toIso8601String(),
        ])->assertStatus(201)->json('data.id');

        // Student A sees ONLY their own active pass (never token_hash or student B's pass).
        $this->login($studentA);
        $listA = $this->getJson('/api/v1/gate-passes')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $passAId);
        $this->assertArrayNotHasKey('qr_token', $listA->json('data.0'));
        $this->assertArrayNotHasKey('token_hash', $listA->json('data.0'));

        // Satpam validates return of Pass A -> RETURNED + VALID gate_pass_logs.
        $this->login($satpam);
        $this->postJson("/api/v1/gate-passes/{$passAId}/return")
            ->assertOk()
            ->assertJsonPath('data.status', 'RETURNED')
            ->assertJsonPath('data.checkpoint_log.checkpoint', 'RETURN')
            ->assertJsonPath('data.checkpoint_log.result', 'VALID');

        // Replay return -> 409 GATE_PASS_ALREADY_RETURNED + USED log.
        $this->postJson("/api/v1/gate-passes/{$passAId}/return")
            ->assertStatus(409)
            ->assertJsonPath('error.code', 'GATE_PASS_ALREADY_RETURNED');

        $this->assertDatabaseHas('gate_pass_logs', [
            'gate_pass_id' => $passAId,
            'checkpoint' => 'RETURN',
            'result' => 'USED',
        ], 'pg_test');

        // Jump 10 minutes forward so Pass B passes valid_until -> auto-expires on read!
        Carbon::setTestNow(now()->addMinutes(10));

        $this->login($piket);
        $this->getJson('/api/v1/gate-passes?status=EXPIRED')
            ->assertOk()
            ->assertJsonPath('data.0.id', $passBId)
            ->assertJsonPath('data.0.status', 'EXPIRED')
            ->assertJsonPath('data.0.overdue_unreturned', true);

        // Returning expired pass fails 422 GATE_PASS_EXPIRED.
        $this->postJson("/api/v1/gate-passes/{$passBId}/return")
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'GATE_PASS_EXPIRED');
    }

    public function test_attendance_corrections_enforce_today_vs_history_window(): void
    {
        $piket = $this->createUser('PKT-CORR-01', ['guru_piket']);
        $kepala = $this->createUser('KS-CORR-01', ['kepala_sekolah']);
        $student = $this->createUser('SIS-CORR-01', ['siswa']);
        [, , $classroomId] = $this->seedAcademicStructure();

        DB::table('student_profiles')->insert(['user_id' => $student->id, 'classroom_id' => $classroomId]);

        $todayAttId = (string) Str::uuid();
        $pastAttId = (string) Str::uuid();

        DB::table('attendance_days')->insert([
            [
                'id' => $todayAttId,
                'user_id' => $student->id,
                'classroom_id' => $classroomId,
                'attendance_date' => '2026-12-03',
                'day_status' => 'ALPHA',
                'late_minutes' => 0,
            ],
            [
                'id' => $pastAttId,
                'user_id' => $student->id,
                'classroom_id' => $classroomId,
                'attendance_date' => '2026-11-20', // 13 days ago (> 7 days)
                'day_status' => 'ALPHA',
                'late_minutes' => 0,
            ],
        ]);

        // guru_piket can correct today's attendance with valid reason.
        $this->login($piket);
        $this->postJson('/api/v1/attendance/corrections', [
            'target_type' => 'ATTENDANCE_DAY',
            'target_id' => $todayAttId,
            'new_status' => 'SAKIT',
            'reason' => 'Surat dokter diserahkan pagi ini',
        ])
            ->assertStatus(201)
            ->assertJsonPath('data.old_value.day_status', 'ALPHA')
            ->assertJsonPath('data.new_value.day_status', 'SAKIT');

        $this->assertDatabaseHas('attendance_days', ['id' => $todayAttId, 'day_status' => 'SAKIT'], 'pg_test');
        $this->assertDatabaseHas('attendance_corrections', ['target_id' => $todayAttId, 'corrected_by' => $piket->id], 'pg_test');

        // guru_piket CANNOT correct past date -> 403 CORRECTION_WINDOW_EXCEEDED.
        $this->postJson('/api/v1/attendance/corrections', [
            'target_type' => 'ATTENDANCE_DAY',
            'target_id' => $pastAttId,
            'new_status' => 'IZIN',
            'reason' => 'Koreksi mundur oleh piket harus ditolak',
        ])
            ->assertStatus(403)
            ->assertJsonPath('error.code', 'CORRECTION_WINDOW_EXCEEDED');

        // kepala_sekolah CAN correct historical date (> 7 days) with audit trail.
        $this->login($kepala);
        $this->postJson('/api/v1/attendance/corrections', [
            'target_type' => 'ATTENDANCE_DAY',
            'target_id' => $pastAttId,
            'new_status' => 'DISPENSASI',
            'reason' => 'Dispensasi lomba provinsi terverifikasi',
        ])
            ->assertStatus(201)
            ->assertJsonPath('data.new_value.day_status', 'DISPENSASI');

        $this->assertDatabaseHas('attendance_days', ['id' => $pastAttId, 'day_status' => 'DISPENSASI'], 'pg_test');
        $this->getJson('/api/v1/attendance/corrections')
            ->assertOk()
            ->assertJsonCount(2, 'data');
    }

    public function test_teaching_session_auto_anti_bolos_and_owner_only_journal_close(): void
    {
        $origTeacher = $this->createUser('GUR-SES-01', ['guru_mapel']);
        $subTeacher = $this->createUser('GUR-SES-02', ['guru_mapel']);
        $otherWali = $this->createUser('WLI-SES-01', ['wali_kelas']); // holds session.journal, NOT session owner!
        $piket = $this->createUser('PKT-SES-01', ['guru_piket']);

        $studentBolos = $this->createUser('SIS-BOL-01', ['siswa']);
        $studentGatePass = $this->createUser('SIS-GP-03', ['siswa']);
        $studentLeave = $this->createUser('SIS-LV-01', ['siswa']);
        $studentAlpha = $this->createUser('SIS-ALP-01', ['siswa']);

        $guardian = $this->createUser('6281234567890', ['orang_tua'], password: null);
        $guardian->forceFill(['phone_wa' => '6281234567890'])->saveQuietly();
        DB::table('student_guardians')->insert([
            'student_id' => $studentBolos->id,
            'guardian_user_id' => $guardian->id,
            'relation' => 'ayah',
            'is_primary' => true,
        ]);

        [, $semesterId, $classroomId, $subjectId] = $this->seedAcademicStructure($otherWali->id);

        foreach ([$studentBolos, $studentGatePass, $studentLeave, $studentAlpha] as $s) {
            DB::table('student_profiles')->insert([
                'user_id' => $s->id,
                'classroom_id' => $classroomId,
                'discipline_points' => 0,
            ]);
        }

        // Configure BOLOS_JP violation type (15 points).
        DB::table('violation_types')->insert([
            'code' => 'BOLOS_JP',
            'name' => 'Bolos Jam Pelajaran',
            'points' => 15,
            'is_active' => true,
        ]);

        // Schedule on Thursday 08:00-09:30.
        $scheduleId = DB::table('subject_schedules')->insertGetId([
            'semester_id' => $semesterId,
            'classroom_id' => $classroomId,
            'subject_id' => $subjectId,
            'teacher_id' => $origTeacher->id,
            'day_of_week' => 4,
            'jp_start' => 2,
            'jp_end' => 3,
            'start_time' => '08:00',
            'end_time' => '09:30',
            'is_active' => true,
        ]);

        // Assign subTeacher as inval on 2026-12-03.
        DB::table('schedule_substitutions')->insert([
            'id' => (string) Str::uuid(),
            'schedule_id' => $scheduleId,
            'date' => '2026-12-03',
            'substitute_teacher_id' => $subTeacher->id,
            'reason' => 'Guru asli sakit',
            'created_by' => $piket->id,
        ]);

        // Gate check-ins for studentBolos & studentGatePass (both HADIR at gate today!).
        DB::table('attendance_days')->insert([
            [
                'id' => (string) Str::uuid(),
                'user_id' => $studentBolos->id,
                'classroom_id' => $classroomId,
                'attendance_date' => '2026-12-03',
                'day_status' => 'HADIR',
                'first_in_at' => Carbon::create(2026, 12, 3, 6, 45, 0, 'Asia/Jakarta'),
                'late_minutes' => 0,
            ],
            [
                'id' => (string) Str::uuid(),
                'user_id' => $studentGatePass->id,
                'classroom_id' => $classroomId,
                'attendance_date' => '2026-12-03',
                'day_status' => 'HADIR',
                'first_in_at' => Carbon::create(2026, 12, 3, 6, 48, 0, 'Asia/Jakarta'),
                'late_minutes' => 0,
            ],
            [
                'id' => (string) Str::uuid(),
                'user_id' => $studentAlpha->id,
                'classroom_id' => $classroomId,
                'attendance_date' => '2026-12-03',
                'day_status' => 'BELUM_HADIR',
                'first_in_at' => null,
                'late_minutes' => 0,
            ],
        ]);

        // Active covering Gate Pass for studentGatePass (BOLOS-02).
        DB::table('gate_passes')->insert([
            'id' => (string) Str::uuid(),
            'student_id' => $studentGatePass->id,
            'issued_by' => $piket->id,
            'reason' => 'Izin ke UKS/klinik',
            'token_hash' => hash('sha256', 'pass-token-123'),
            'valid_from' => Carbon::create(2026, 12, 3, 7, 45, 0, 'Asia/Jakarta'),
            'valid_until' => Carbon::create(2026, 12, 3, 10, 0, 0, 'Asia/Jakarta'),
            'status' => 'ACTIVE',
        ]);

        // Approved Leave Request for studentLeave (BOLOS-02).
        $leaveId = (string) Str::uuid();
        DB::table('leave_requests')->insert([
            'id' => $leaveId,
            'student_id' => $studentLeave->id,
            'submitted_by' => $studentLeave->id,
            'leave_type' => 'SAKIT',
            'start_date' => '2026-12-03',
            'end_date' => '2026-12-03',
            'reason' => 'Demam tinggi',
            'status' => 'APPROVED',
            'decided_by' => $otherWali->id,
            'decided_at' => now()->subHour(),
        ]);

        // subTeacher sees the inval assignment in GET /api/v1/teacher/sessions.
        $this->login($subTeacher);
        $this->getJson('/api/v1/teacher/sessions?date=2026-12-03')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.is_substitute_assignment', true);

        // Teacher check-in & open session.
        $checkIn = $this->postJson('/api/v1/teacher/check-in', [
            'schedule_id' => $scheduleId,
            'method' => 'FACE_REC',
            'session_date' => '2026-12-03',
        ])->assertOk();

        $opened = $this->postJson('/api/v1/teacher/sessions/open', [
            'schedule_id' => $scheduleId,
            'session_date' => '2026-12-03',
            'verification_method' => 'FACE_REC',
            'verification_token' => $checkIn->json('data.verification_token'),
        ])
            ->assertStatus(201)
            ->assertJsonPath('data.session.teacher_id', $subTeacher->id)
            ->assertJsonPath('data.session.substitute_for_teacher_id', $origTeacher->id)
            ->assertJsonCount(4, 'data.roster');

        $sessionId = $opened->json('data.session.id');

        // Duplicate session open on same (schedule_id, session_date) -> 409 SESSION_ALREADY_EXISTS (SESSION-01).
        $this->postJson('/api/v1/teacher/sessions/open', [
            'schedule_id' => $scheduleId,
            'session_date' => '2026-12-03',
        ])
            ->assertStatus(409)
            ->assertJsonPath('error.code', 'SESSION_ALREADY_EXISTS');

        // Save lesson attendances: mark all 4 as ALPHA to verify automatic BOLOS_JP classification!
        $saved = $this->putJson("/api/v1/teacher/sessions/{$sessionId}/attendance", [
            'attendances' => [
                ['student_id' => $studentBolos->id, 'status' => 'ALPHA'],
                ['student_id' => $studentGatePass->id, 'status' => 'ALPHA'],
                ['student_id' => $studentLeave->id, 'status' => 'ALPHA'],
                ['student_id' => $studentAlpha->id, 'status' => 'ALPHA'],
            ],
        ])->assertOk();

        $byStudent = collect($saved->json('data'))->keyBy('student_id');

        // BOLOS-01: checked in at gate + no leave + no gate pass -> auto-upgraded to BOLOS_JP!
        $this->assertSame('BOLOS_JP', $byStudent[$studentBolos->id]['status']);
        $this->assertTrue($byStudent[$studentBolos->id]['auto_upgraded_to_bolos']);

        // BOLOS-02: active gate pass -> NOT BOLOS_JP (resolved to IZIN)!
        $this->assertSame('IZIN', $byStudent[$studentGatePass->id]['status']);

        // BOLOS-02: approved leave -> NOT BOLOS_JP (resolved to SAKIT + linked leave_request_id)!
        $this->assertSame('SAKIT', $byStudent[$studentLeave->id]['status']);
        $this->assertSame($leaveId, $byStudent[$studentLeave->id]['leave_request_id']);

        // Never entered gate -> remains ALPHA (not BOLOS_JP).
        $this->assertSame('ALPHA', $byStudent[$studentAlpha->id]['status']);

        // Verify violation + discipline_points increment + PENDING WA alert outbox row.
        $this->assertSame(
            15,
            (int) DB::table('student_profiles')->where('user_id', $studentBolos->id)->value('discipline_points'),
        );
        $this->assertDatabaseHas('notifications_outbox', [
            'dedupe_key' => "bolos:{$sessionId}:{$studentBolos->id}",
            'status' => 'PENDING',
            'recipient' => '6281234567890',
        ], 'pg_test');

        // GET /api/v1/attendance?filter=bolos returns the detected BOLOS_JP student.
        $this->getJson('/api/v1/attendance?filter=bolos&date=2026-12-03')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.student_id', $studentBolos->id)
            ->assertJsonPath('data.0.followup_status', 'OPEN');

        // SPEC-01: wali_kelas (who holds session.journal!) CANNOT close a session they do not own -> 403!
        $this->login($otherWali);
        $this->postJson("/api/v1/teacher/sessions/{$sessionId}/close", [
            'teaching_journal' => 'Wali kelas tidak boleh menutup sesi milik guru lain.',
        ])
            ->assertStatus(403)
            ->assertJsonPath('error.code', 'NOT_SESSION_OWNER');

        // Session owner (substitute teacher) CAN close the session with valid teaching_journal.
        $this->login($subTeacher);
        $this->postJson("/api/v1/teacher/sessions/{$sessionId}/close", [
            'teaching_journal' => 'Pembahasan soal latihan integral tentu berjalan lancar.',
        ])
            ->assertOk()
            ->assertJsonPath('data.teaching_journal', 'Pembahasan soal latihan integral tentu berjalan lancar.');

        $this->assertNotNull(DB::table('teaching_sessions')->where('id', $sessionId)->value('closed_at'));
    }

    public function test_leave_requests_student_portal_and_homeroom_approval_syncs_attendance(): void
    {
        $waliA = $this->createUser('WLI-LV-A', ['wali_kelas']);
        $waliB = $this->createUser('WLI-LV-B', ['wali_kelas']);
        $studentA = $this->createUser('SIS-LV-A', ['siswa']);
        $studentB = $this->createUser('SIS-LV-B', ['siswa']);
        $parentA = $this->createUser('6281999990001', ['orang_tua'], password: null);
        $parentA->forceFill(['phone_wa' => '6281999990001'])->saveQuietly();

        [$yearId, , $classA] = $this->seedAcademicStructure($waliA->id);
        $classB = DB::table('classrooms')->insertGetId([
            'academic_year_id' => $yearId,
            'grade_level' => 'XI',
            'name' => 'XI IPS 1',
            'homeroom_teacher_id' => $waliB->id,
        ]);

        DB::table('student_profiles')->insert([
            ['user_id' => $studentA->id, 'classroom_id' => $classA],
            ['user_id' => $studentB->id, 'classroom_id' => $classB],
        ]);
        DB::table('student_guardians')->insert([
            'student_id' => $studentA->id,
            'guardian_user_id' => $parentA->id,
            'relation' => 'ibu',
            'is_primary' => true,
        ]);

        // Student A submits leave, attempting to forge student_id = studentB -> ignored, bound to studentA!
        $this->login($studentA);
        $stuLeave = $this->postJson('/api/v1/leave-requests', [
            'student_id' => $studentB->id,
            'leave_type' => 'SAKIT',
            'start_date' => '2026-12-03',
            'end_date' => '2026-12-04',
            'reason' => 'Demam dan batuk berdahak',
        ])
            ->assertStatus(201)
            ->assertJsonPath('data.student_id', $studentA->id)
            ->assertJsonPath('data.status', 'PENDING');

        $leaveId = $stuLeave->json('data.id');

        // Wrong homeroom teacher (waliB) cannot approve studentA's leave -> 403!
        $this->login($waliB);
        $this->postJson("/api/v1/leave-requests/{$leaveId}/decide", [
            'decision' => 'APPROVED',
        ])->assertStatus(403);

        // Homeroom teacher (waliA) approves -> updates attendance_days for both dates + queues WA outbox!
        $this->login($waliA);
        $this->postJson("/api/v1/leave-requests/{$leaveId}/decide", [
            'decision' => 'APPROVED',
            'decision_note' => 'Semoga lekas sembuh',
        ])
            ->assertOk()
            ->assertJsonPath('data.status', 'APPROVED')
            ->assertJsonPath('updated_attendance_dates', ['2026-12-03', '2026-12-04']);

        $this->assertDatabaseHas('attendance_days', [
            'user_id' => $studentA->id,
            'attendance_date' => '2026-12-03',
            'day_status' => 'SAKIT',
        ], 'pg_test');
        $this->assertDatabaseHas('attendance_days', [
            'user_id' => $studentA->id,
            'attendance_date' => '2026-12-04',
            'day_status' => 'SAKIT',
        ], 'pg_test');
        $this->assertDatabaseHas('notifications_outbox', [
            'dedupe_key' => "leave_decided:{$leaveId}",
            'template' => 'LEAVE_DECIDED',
            'status' => 'PENDING',
        ], 'pg_test');

        // Parent portal leave submission bound strictly to portal session's child!
        $rawToken = 'ml_'.Str::random(40);
        DB::table('magic_link_tokens')->insert([
            'user_id' => $parentA->id,
            'student_id' => $studentA->id,
            'token_hash' => hash('sha256', $rawToken),
            'purpose' => 'PARENT_VIEW',
            'expires_at' => now()->addHours(12),
        ]);

        $this->flushSession();
        $exchange = $this->postJson('/api/v1/portal/session', ['token' => $rawToken])->assertOk();
        $cookie = $exchange->getCookie(config('session.cookie'), false);
        $this->withUnencryptedCookie(config('session.cookie'), $cookie->getValue());

        $this->postJson('/api/v1/portal/leave-requests', [
            'student_id' => $studentB->id, // must be ignored!
            'leave_type' => 'IZIN',
            'start_date' => '2026-12-07',
            'end_date' => '2026-12-07',
            'reason' => 'Acara keluarga di luar kota',
        ])
            ->assertStatus(201)
            ->assertJsonPath('data.student_id', $studentA->id)
            ->assertJsonPath('data.submitted_by', $parentA->id);

        $this->getJson('/api/v1/portal/leave-requests?student_id='.$studentB->id)
            ->assertOk()
            ->assertJsonCount(2, 'data');
    }

    public function test_leave_attachment_is_stored_privately_and_scoped_to_the_requester(): void
    {
        Storage::fake('local');

        $wali = $this->createUser('WLI-ATT-A', ['wali_kelas']);
        $otherWali = $this->createUser('WLI-ATT-B', ['wali_kelas']);
        $student = $this->createUser('SIS-ATT-A', ['siswa']);
        $otherStudent = $this->createUser('SIS-ATT-B', ['siswa']);

        [, , $classA] = $this->seedAcademicStructure($wali->id);
        $yearId = DB::table('classrooms')->where('id', $classA)->value('academic_year_id');
        $classB = DB::table('classrooms')->insertGetId([
            'academic_year_id' => $yearId,
            'grade_level' => 'XI',
            'name' => 'XI ATT 2',
            'homeroom_teacher_id' => $otherWali->id,
        ]);
        DB::table('student_profiles')->insert([
            ['user_id' => $student->id, 'classroom_id' => $classA],
            ['user_id' => $otherStudent->id, 'classroom_id' => $classB],
        ]);

        $this->login($student);
        $created = $this->post('/api/v1/leave-requests', [
            'leave_type' => 'IZIN',
            'start_date' => '2026-12-08',
            'end_date' => '2026-12-08',
            'reason' => 'Mengurus dokumen kependudukan',
            'attachment' => UploadedFile::fake()->create('surat.pdf', 120, 'application/pdf'),
        ])->assertStatus(201);

        $leaveId = (string) $created->json('data.id');
        $path = (string) $created->json('data.attachment_path');
        $this->assertStringStartsWith('leave-attachments/', $path);
        Storage::disk('local')->assertExists($path);

        // Requesting student can open their own attachment.
        $this->get("/api/v1/leave-requests/{$leaveId}/attachment")
            ->assertOk()
            ->assertHeader('content-type', 'application/pdf');

        // An unrelated student has no leave permission -> denied.
        $this->login($otherStudent);
        $this->getJson("/api/v1/leave-requests/{$leaveId}/attachment")->assertStatus(403);

        // A homeroom teacher with leave.approve can review the attachment.
        $this->login($wali);
        $this->get("/api/v1/leave-requests/{$leaveId}/attachment")->assertOk();

        // Non-uploadable payloads are rejected instead of stored.
        $this->login($student);
        $this->post('/api/v1/leave-requests', [
            'leave_type' => 'IZIN',
            'start_date' => '2026-12-09',
            'end_date' => '2026-12-09',
            'reason' => 'Kontrol kesehatan rutin',
            'attachment' => UploadedFile::fake()->create('payload.exe', 10, 'application/octet-stream'),
        ])->assertStatus(422);
    }

    /**
     * @return array{0: int, 1: int, 2: int, 3: int}
     */
    private function seedAcademicStructure(?string $homeroomTeacherId = null): array
    {
        $yearId = DB::table('academic_years')->where('name', '2026/2027')->value('id');
        if ($yearId === null) {
            $yearId = DB::table('academic_years')->insertGetId([
                'name' => '2026/2027',
                'starts_on' => '2026-07-01',
                'ends_on' => '2027-06-30',
                'is_active' => true,
            ]);
        } else {
            DB::table('academic_years')->where('id', $yearId)->update(['is_active' => true]);
        }

        $semesterId = DB::table('semesters')
            ->where('academic_year_id', $yearId)
            ->where('name', 'Ganjil')
            ->value('id');
        if ($semesterId === null) {
            $semesterId = DB::table('semesters')->insertGetId([
                'academic_year_id' => $yearId,
                'name' => 'Ganjil',
                'starts_on' => '2026-07-01',
                'ends_on' => '2026-12-31',
                'is_active' => true,
            ]);
        } else {
            DB::table('semesters')->where('id', $semesterId)->update(['is_active' => true]);
        }

        $classroomId = DB::table('classrooms')->insertGetId([
            'academic_year_id' => $yearId,
            'grade_level' => 'XI',
            'name' => 'XI IPA 1-T',
            'homeroom_teacher_id' => $homeroomTeacherId,
        ]);

        $subjectId = DB::table('subjects')->insertGetId([
            'code' => 'MAT-XI-'.Str::upper(Str::random(4)),
            'name' => 'Matematika',
        ]);

        return [(int) $yearId, (int) $semesterId, (int) $classroomId, (int) $subjectId];
    }
}
