<?php

namespace Tests\Feature\Engagement;

use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\Feature\Auth\AuthTestCase;

class DisciplineDocumentsReportsTest extends AuthTestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        Carbon::setTestNow(Carbon::create(2026, 12, 3, 10, 0, 0, 'Asia/Jakarta'));

        DB::table('school_settings')->insertOrIgnore([
            'id' => 1,
            'npsn' => '20100002',
            'school_name' => 'SMA Negeri 2 TATAP',
            'principal_name' => 'Dra. Siti Kepala',
            'timezone' => 'Asia/Jakarta',
            'gate_open_time' => '06:00',
            'late_after_time' => '07:00',
            'dismissal_time' => '15:00',
            'license_key' => 'LIC-TEST-VALID',
            'license_expires_at' => now()->addMonths(6),
            'license_grace_days' => 14,
            'max_students' => 1000,
        ]);
    }

    public function test_early_warning_enforces_homeroom_vs_school_wide_d05(): void
    {
        $waliA = $this->createUser('WLI-EW-A', ['wali_kelas']);
        $waliB = $this->createUser('WLI-EW-B', ['wali_kelas']);
        $kepala = $this->createUser('KS-EW-01', ['kepala_sekolah']);
        $bk = $this->createUser('BK-EW-01', ['guru_bk']);

        $studentA = $this->createUser('0099110001', ['siswa']);
        $studentB = $this->createUser('0099110002', ['siswa']);
        $studentClean = $this->createUser('0099110003', ['siswa']);

        [$yearId, , $classA, $classB] = $this->seedTwoClassrooms($waliA->id, $waliB->id);

        DB::table('student_profiles')->insert([
            ['user_id' => $studentA->id, 'classroom_id' => $classA, 'discipline_points' => 30], // crosses >= 25
            ['user_id' => $studentB->id, 'classroom_id' => $classB, 'discipline_points' => 0],
            ['user_id' => $studentClean->id, 'classroom_id' => $classA, 'discipline_points' => 5],
        ]);

        // Give studentB 3 ALPHA days (crosses alpha >= 3).
        foreach (['2026-12-01', '2026-12-02', '2026-12-03'] as $d) {
            DB::table('attendance_days')->insert([
                'id' => (string) Str::uuid(),
                'user_id' => $studentB->id,
                'classroom_id' => $classB,
                'attendance_date' => $d,
                'day_status' => 'ALPHA',
            ]);
        }

        // Wali A sees ONLY studentA (homeroom scope), gets 403 for classB!
        $this->login($waliA);
        $this->getJson('/api/v1/early-warning')
            ->assertOk()
            ->assertJsonPath('meta.scope', 'HOMEROOM')
            ->assertJsonPath('meta.read_only', false)
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.student_id', $studentA->id);

        $this->getJson('/api/v1/early-warning?classroom_id='.$classB)->assertStatus(403);

        // Kepala Sekolah & Guru BK see school-wide read-only (D-05): both studentA and studentB!
        foreach ([$kepala, $bk] as $actor) {
            $this->login($actor);
            $this->getJson('/api/v1/early-warning')
                ->assertOk()
                ->assertJsonPath('meta.scope', 'SCHOOL')
                ->assertJsonPath('meta.read_only', true)
                ->assertJsonCount(2, 'data');
        }
    }

    public function test_violations_void_bolos_followup_and_warning_letter_sp_with_public_verify(): void
    {
        $bk = $this->createUser('BK-DIS-01', ['guru_bk']);
        $operator = $this->createUser('OP-DIS-01', ['operator_tu']);
        $teacher = $this->createUser('GUR-DIS-01', ['guru_mapel']);
        $student = $this->createUser('0088776655', ['siswa']);
        $student->forceFill(['full_name' => 'Rahasia Siswa Pelanggar', 'phone_wa' => '628990001122'])->saveQuietly();

        [, $semesterId, $classA] = $this->seedTwoClassrooms();
        DB::table('student_profiles')->insert([
            'user_id' => $student->id,
            'classroom_id' => $classA,
            'discipline_points' => 0,
        ]);

        $vtId = DB::table('violation_types')->insertGetId([
            'code' => 'SERAGAM',
            'name' => 'Tidak Memakai Atribut Lengkap',
            'points' => 20,
            'is_active' => true,
        ]);

        // Separation of duties: operator_tu cannot record violations or issue SP.
        $this->login($operator);
        $this->postJson('/api/v1/violations', [
            'student_id' => $student->id,
            'violation_type_id' => $vtId,
        ])->assertStatus(403);

        $this->postJson('/api/v1/warning-letters', [
            'student_id' => $student->id,
            'level' => 1,
        ])->assertStatus(403);

        // Guru BK records violation -> points become 20.
        $this->login($bk);
        $vRes = $this->postJson('/api/v1/violations', [
            'student_id' => $student->id,
            'violation_type_id' => $vtId,
            'note' => 'Tidak memakai dasi saat upacara',
        ])
            ->assertStatus(201)
            ->assertJsonPath('data.points', 20)
            ->assertJsonPath('data.student_discipline_points', 20);

        $violationId = $vRes->json('data.id');
        $this->assertSame(20, (int) DB::table('student_profiles')->where('user_id', $student->id)->value('discipline_points'));

        // Void violation -> soft-voided (row preserved!), points return to 0!
        $this->postJson("/api/v1/violations/{$violationId}/void", ['reason' => 'Salah input siswa'])
            ->assertOk()
            ->assertJsonPath('data.is_voided', true)
            ->assertJsonPath('data.student_discipline_points', 0);

        $this->assertDatabaseHas('violations', ['id' => $violationId, 'voided_by' => $bk->id], 'pg_test');
        $this->assertSame(0, (int) DB::table('student_profiles')->where('user_id', $student->id)->value('discipline_points'));

        // Voiding twice -> 409.
        $this->postJson("/api/v1/violations/{$violationId}/void")->assertStatus(409);

        // Bolos follow-up by BK.
        $subjectId = DB::table('subjects')->insertGetId(['code' => 'FIS-XI', 'name' => 'Fisika']);
        $scheduleId = DB::table('subject_schedules')->insertGetId([
            'semester_id' => $semesterId,
            'classroom_id' => $classA,
            'subject_id' => $subjectId,
            'teacher_id' => $teacher->id,
            'day_of_week' => 4,
            'jp_start' => 1,
            'jp_end' => 2,
            'start_time' => '07:15',
            'end_time' => '08:45',
            'is_active' => true,
        ]);
        $sessionId = (string) Str::uuid();
        DB::table('teaching_sessions')->insert([
            'id' => $sessionId,
            'schedule_id' => $scheduleId,
            'teacher_id' => $teacher->id,
            'session_date' => '2026-12-03',
            'opened_at' => now()->subHour(),
            'verification_method' => 'MANUAL',
        ]);
        $laId = (string) Str::uuid();
        DB::table('lesson_attendances')->insert([
            'id' => $laId,
            'session_id' => $sessionId,
            'student_id' => $student->id,
            'status' => 'BOLOS_JP',
            'recorded_by' => $teacher->id,
        ]);

        $this->postJson('/api/v1/discipline/followups', [
            'lesson_attendance_id' => $laId,
            'action' => 'KONSELING',
            'note' => 'Siswa sudah dipanggil ke ruang BK dan menandatangani komitmen.',
        ])->assertStatus(201);

        $this->getJson('/api/v1/attendance?filter=bolos&date=2026-12-03')
            ->assertOk()
            ->assertJsonPath('data.0.followup_status', 'FOLLOWED_UP');

        // Issue SP-1 -> unique TATAP-SP-... code, outbox SP_ISSUED, printable PR-02.
        $spRes = $this->postJson('/api/v1/warning-letters', [
            'student_id' => $student->id,
            'level' => 1,
            'note' => 'Peringatan pertama kedisiplinan',
        ])
            ->assertStatus(201)
            ->assertJsonPath('data.level', 1)
            ->assertJsonPath('data.printable.template', 'PR-02');

        $this->getJson('/api/v1/violations')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonCount(1, 'violation_types');

        $this->getJson('/api/v1/warning-letters')
            ->assertOk()
            ->assertJsonCount(1, 'data');

        $spCode = $spRes->json('data.verification_code');
        $this->assertStringStartsWith('TATAP-SP-', $spCode);

        $this->assertDatabaseHas('notifications_outbox', [
            'template' => 'SP_ISSUED',
            'status' => 'PENDING',
            'dedupe_key' => 'sp_issued:'.$spRes->json('data.id'),
        ], 'pg_test');

        // Public verification of SP code WITHOUT auth -> ZERO PII!
        $this->flushSession();
        $this->withUnencryptedCookie(config('session.cookie'), str_repeat('x', 40));

        $verifyJson = $this->getJson("/verify/{$spCode}")
            ->assertOk()
            ->assertJsonPath('valid', true)
            ->assertJsonPath('document_type', 'WARNING_LETTER')
            ->assertJsonPath('title_or_level', 'Surat Peringatan Level 1')
            ->assertJsonPath('school_name', 'SMA Negeri 2 TATAP');

        $rawBody = $verifyJson->getContent();
        $this->assertStringNotContainsString('Rahasia Siswa Pelanggar', $rawBody);
        $this->assertStringNotContainsString('0088776655', $rawBody);
        $this->assertStringNotContainsString('628990001122', $rawBody);
        $this->assertStringNotContainsString('Peringatan pertama', $rawBody);
    }

    public function test_documents_request_principal_approval_and_pii_free_public_verify(): void
    {
        $operator = $this->createUser('OP-DOC-01', ['operator_tu']);
        $kepala = $this->createUser('KS-DOC-01', ['kepala_sekolah']);
        $subjectTeacher = $this->createUser('GUR-DOC-01', ['guru_mapel']);
        $subjectTeacher->forceFill(['full_name' => 'Pak Rahasia Pendamping', 'phone_wa' => '6287777888899'])->saveQuietly();

        // Operator submits document using closed CEO-approved payload contract.
        $this->login($operator);
        $created = $this->postJson('/api/v1/documents', [
            'type' => 'SURAT_TUGAS',
            'title' => 'Surat Tugas Pendampingan OSN Matematika',
            'subject_user_id' => $subjectTeacher->id,
            'payload' => [
                'description' => 'Mendampingi kontingen OSN tingkat kota selama dua hari.',
                'effective_date' => '2026-12-05',
                'end_date' => '2026-12-06',
                'destination' => 'SMA Negeri 1 Jakarta',
                'reference_number' => 'ST/2026/XII/001',
            ],
        ])
            ->assertStatus(201)
            ->assertJsonPath('data.status', 'PENDING')
            ->assertJsonPath('data.type', 'SURAT_TUGAS')
            ->assertJsonPath('data.verification_code', null);

        $docId = $created->json('data.id');

        // Operator CANNOT decide -> 403 (document.decide is kepala_sekolah ONLY!).
        $this->postJson("/api/v1/documents/{$docId}/decide", [
            'decision' => 'APPROVED',
        ])->assertStatus(403);

        // Kepala Sekolah approves -> generates unique TATAP-DOC-... verification_code!
        $this->login($kepala);
        $decided = $this->postJson("/api/v1/documents/{$docId}/decide", [
            'decision' => 'APPROVED',
            'decision_note' => 'Disetujui, selamat bertugas',
        ])
            ->assertOk()
            ->assertJsonPath('data.status', 'APPROVED')
            ->assertJsonPath('data.decided_by', $kepala->id);

        $docCode = $decided->json('data.verification_code');
        $this->assertStringStartsWith('TATAP-DOC-', $docCode);

        // Anti self-approval: multi-role principal who requests a document cannot approve own request.
        $dualPrincipal = $this->createUser('KS-DUAL-01', ['kepala_sekolah', 'operator_tu']);
        $this->login($dualPrincipal);
        $selfDocId = $this->postJson('/api/v1/documents', [
            'type' => 'LAINNYA',
            'title' => 'Pengajuan Sendiri',
            'payload' => ['description' => 'Menguji larangan self approval dokumen'],
        ])->assertStatus(201)->json('data.id');

        $this->postJson("/api/v1/documents/{$selfDocId}/decide", ['decision' => 'APPROVED'])
            ->assertStatus(403)
            ->assertJsonPath('error.code', 'SELF_APPROVAL_FORBIDDEN');

        // Public verification WITHOUT session: JSON & HTML must have ZERO PII!
        $this->flushSession();
        $this->withUnencryptedCookie(config('session.cookie'), str_repeat('y', 40));

        $jsonRes = $this->getJson("/verify/{$docCode}")
            ->assertOk()
            ->assertJsonPath('valid', true)
            ->assertJsonPath('document_type', 'SURAT_TUGAS')
            ->assertJsonPath('title_or_level', 'Surat Tugas Pendampingan OSN Matematika')
            ->assertJsonPath('school_name', 'SMA Negeri 2 TATAP')
            ->assertJsonPath('status', 'APPROVED');

        $this->assertStringNotContainsString('Pak Rahasia Pendamping', $jsonRes->getContent());
        $this->assertStringNotContainsString('GUR-DOC-01', $jsonRes->getContent());
        $this->assertStringNotContainsString('6287777888899', $jsonRes->getContent());
        $this->assertStringNotContainsString('Disetujui, selamat bertugas', $jsonRes->getContent());

        // HTML verification page works too and has zero PII.
        $htmlRes = $this->get("/verify/{$docCode}")->assertOk();
        $this->assertStringContainsString('DOKUMEN TERVERIFIKASI', $htmlRes->getContent());
        $this->assertStringNotContainsString('Pak Rahasia Pendamping', $htmlRes->getContent());

        // Unknown verification code returns 404.
        $this->getJson('/verify/TATAP-DOC-DOESNOTEXIST')
            ->assertStatus(404)
            ->assertJsonPath('valid', false);
    }

    public function test_erapor_export_csv_json_and_homeroom_scope(): void
    {
        $kepala = $this->createUser('KS-EXP-01', ['kepala_sekolah']);
        $waliA = $this->createUser('WLI-EXP-A', ['wali_kelas']);
        $waliB = $this->createUser('WLI-EXP-B', ['wali_kelas']);
        $studentA = $this->createUser('0077000001', ['siswa']);
        $studentB = $this->createUser('0077000002', ['siswa']);

        [, , $classA, $classB] = $this->seedTwoClassrooms($waliA->id, $waliB->id);

        DB::table('student_profiles')->insert([
            ['user_id' => $studentA->id, 'classroom_id' => $classA, 'discipline_points' => 10],
            ['user_id' => $studentB->id, 'classroom_id' => $classB, 'discipline_points' => 0],
        ]);

        DB::table('attendance_days')->insert([
            [
                'id' => (string) Str::uuid(),
                'user_id' => $studentA->id,
                'classroom_id' => $classA,
                'attendance_date' => '2026-12-03',
                'day_status' => 'HADIR',
                'first_in_at' => now()->subHours(3),
                'late_minutes' => 0,
            ],
            [
                'id' => (string) Str::uuid(),
                'user_id' => $studentB->id,
                'classroom_id' => $classB,
                'attendance_date' => '2026-12-03',
                'day_status' => 'TERLAMBAT',
                'first_in_at' => now()->subHours(2),
                'late_minutes' => 12,
            ],
        ]);

        // Wali A exports own homeroom as e-Rapor CSV (EXPORT-01/02).
        $this->login($waliA);
        $csvRes = $this->get('/api/v1/reports/attendance/export?format=csv')
            ->assertOk();
        $this->assertStringContainsString('text/csv', (string) $csvRes->headers->get('Content-Type'));
        $this->assertStringContainsString('no-store', (string) $csvRes->headers->get('Cache-Control'));
        $this->assertStringContainsString(
            'NISN,Nama,Kelas,Hadir,Terlambat,Sakit,Izin,Alpha,"Bolos JP","Persentase Kehadiran"',
            $csvRes->getContent(),
        );
        $this->assertStringContainsString('0077000001', $csvRes->getContent());
        $this->assertStringNotContainsString('0077000002', $csvRes->getContent());

        // Wali A cannot export classB -> 403!
        $this->getJson('/api/v1/reports/attendance/export?classroom_id='.$classB)->assertStatus(403);

        // Kepala Sekolah exports JSON school-wide (both students).
        $this->login($kepala);
        $this->getJson('/api/v1/reports/attendance/export?format=json')
            ->assertOk()
            ->assertJsonPath('meta.total_students', 2);
    }

    public function test_student_and_homeroom_history_scoping(): void
    {
        $waliA = $this->createUser('WLI-HIS-A', ['wali_kelas']);
        $waliB = $this->createUser('WLI-HIS-B', ['wali_kelas']);
        $studentA = $this->createUser('0077100001', ['siswa']);
        $studentB = $this->createUser('0077100002', ['siswa']);

        [, , $classA, $classB] = $this->seedTwoClassrooms($waliA->id, $waliB->id);

        DB::table('student_profiles')->insert([
            ['user_id' => $studentA->id, 'classroom_id' => $classA, 'discipline_points' => 10],
            ['user_id' => $studentB->id, 'classroom_id' => $classB, 'discipline_points' => 0],
        ]);

        DB::table('attendance_days')->insert([
            'id' => (string) Str::uuid(),
            'user_id' => $studentA->id,
            'classroom_id' => $classA,
            'attendance_date' => '2026-12-03',
            'day_status' => 'HADIR',
            'first_in_at' => now()->subHours(3),
            'late_minutes' => 0,
        ]);

        DB::table('gate_events')->insert([
            'id' => (string) Str::uuid(),
            'client_event_id' => (string) Str::uuid(),
            'user_id' => $studentA->id,
            'direction' => 'IN',
            'method' => 'FACE_REC',
            'status' => 'ON_TIME',
            'attended_on' => '2026-12-03',
            'occurred_at' => now()->subHours(3),
        ]);

        // Student self history (HIST-01) strictly scoped to self.
        $this->login($studentA);
        $this->getJson('/api/v1/history')
            ->assertOk()
            ->assertJsonPath('data.student.id', $studentA->id)
            ->assertJsonPath('data.summary.HADIR', 1)
            ->assertJsonCount(1, 'data.gate_events');

        $this->getJson('/api/v1/history?student_id='.$studentB->id)->assertStatus(403);

        // Wali A can view studentA history, denied for studentB.
        $this->login($waliA);
        $this->getJson('/api/v1/history?student_id='.$studentA->id)->assertOk();
        $this->getJson('/api/v1/history?student_id='.$studentB->id)->assertStatus(403);
    }

    public function test_executive_and_operational_dashboards(): void
    {
        $kepala = $this->createUser('KS-DSH-01', ['kepala_sekolah']);
        $operator = $this->createUser('OP-DSH-01', ['operator_tu']);
        $superAdmin = $this->createUser('SA-DSH-01', ['super_admin']);
        $studentA = $this->createUser('0077200001', ['siswa']);
        $studentB = $this->createUser('0077200002', ['siswa']);

        [, , $classA, $classB] = $this->seedTwoClassrooms();

        DB::table('student_profiles')->insert([
            ['user_id' => $studentA->id, 'classroom_id' => $classA, 'discipline_points' => 10],
            ['user_id' => $studentB->id, 'classroom_id' => $classB, 'discipline_points' => 0],
        ]);

        DB::table('attendance_days')->insert([
            [
                'id' => (string) Str::uuid(),
                'user_id' => $studentA->id,
                'classroom_id' => $classA,
                'attendance_date' => '2026-12-03',
                'day_status' => 'HADIR',
                'first_in_at' => now()->subHours(3),
                'late_minutes' => 0,
            ],
            [
                'id' => (string) Str::uuid(),
                'user_id' => $studentB->id,
                'classroom_id' => $classB,
                'attendance_date' => '2026-12-03',
                'day_status' => 'TERLAMBAT',
                'first_in_at' => now()->subHours(2),
                'late_minutes' => 12,
            ],
        ]);

        $deviceId = (string) Str::uuid();
        DB::table('devices')->insert([
            'id' => $deviceId,
            'code' => 'KIOSK-GERBANG-01',
            'name' => 'Gerbang Utama',
            'location' => 'Lobby Depan',
            'secret_encrypted' => 'encrypted-secret-never-leaked',
            'is_active' => true,
            'last_seen_at' => now()->subMinutes(2),
        ]);

        DB::table('gate_events')->insert([
            'id' => (string) Str::uuid(),
            'client_event_id' => (string) Str::uuid(),
            'user_id' => $studentA->id,
            'device_id' => $deviceId,
            'direction' => 'IN',
            'method' => 'FACE_REC',
            'status' => 'ON_TIME',
            'attended_on' => '2026-12-03',
            'occurred_at' => now()->subHours(3),
            'synced_offline' => true,
        ]);

        DB::table('notifications_outbox')->insert([
            'id' => (string) Str::uuid(),
            'channel' => 'WA',
            'provider' => 'WAHA',
            'recipient' => '628111111111',
            'template' => 'attendance_in',
            'payload' => json_encode(['ok' => true]),
            'status' => 'SENT',
            'dedupe_key' => 'test-sent-1',
        ]);

        DB::table('document_requests')->insert([
            'id' => (string) Str::uuid(),
            'type' => 'DISPENSASI',
            'requested_by' => $operator->id,
            'title' => 'Dispensasi Lomba Basket',
            'payload' => json_encode(['description' => 'Turnamen tingkat provinsi']),
            'status' => 'PENDING',
        ]);

        // Executive Dashboard (P1) — kepala_sekolah ONLY.
        $this->login($kepala);
        $execRes = $this->getJson('/api/v1/dashboard/executive')
            ->assertOk()
            ->assertJsonPath('data.today.total_active_students', 2)
            ->assertJsonPath('data.today.attendance_rate_pct', 100)
            ->assertJsonPath('data.pending_documents_count', 1)
            ->assertJsonCount(7, 'data.trend_7_days');

        $this->assertGreaterThanOrEqual(2, count($execRes->json('data.classrooms')));
        $this->getJson('/api/v1/dashboard/operations')->assertStatus(403);

        // Operational Dashboard (T10) — operator_tu & super_admin ONLY.
        foreach ([$operator, $superAdmin] as $opsActor) {
            $this->login($opsActor);
            $this->getJson('/api/v1/dashboard/executive')->assertStatus(403);

            $opsRes = $this->getJson('/api/v1/dashboard/operations')
                ->assertOk()
                ->assertJsonPath('data.devices.active', 1)
                ->assertJsonPath('data.gate_activity_today.total_scans', 1)
                ->assertJsonPath('data.gate_activity_today.offline_synced_count', 1)
                ->assertJsonPath('data.outbox.SENT', 1)
                ->assertJsonPath('data.license.status', 'GRACE')
                ->assertJsonPath('data.enrollment.total_active_students', 2);

            $this->assertStringNotContainsString('encrypted-secret-never-leaked', $opsRes->getContent());
            $this->assertGreaterThan(0, (int) $opsRes->json('data.data_health.total_issues'));
        }
    }

    /**
     * @return array{0: int, 1: int, 2: int, 3: int}
     */
    private function seedTwoClassrooms(?string $homeroomA = null, ?string $homeroomB = null): array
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

        $classA = DB::table('classrooms')->insertGetId([
            'academic_year_id' => $yearId,
            'grade_level' => 'XI',
            'name' => 'XI IPA 1-E',
            'homeroom_teacher_id' => $homeroomA,
        ]);

        $classB = DB::table('classrooms')->insertGetId([
            'academic_year_id' => $yearId,
            'grade_level' => 'XI',
            'name' => 'XI IPS 1-E',
            'homeroom_teacher_id' => $homeroomB,
        ]);

        return [(int) $yearId, (int) $semesterId, (int) $classA, (int) $classB];
    }
}
