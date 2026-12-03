<?php

namespace Tests\Feature\DataMaster;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Tests\Feature\Auth\AuthTestCase;

class DataMasterCrudAndHealthTest extends AuthTestCase
{
    public function test_operator_can_crud_all_nine_canonical_entities_with_english_and_indonesian_slugs(): void
    {
        $operator = $this->createUser('OP-MASTER-01', ['operator_tu']);
        $this->login($operator);

        // 1. Academic Year + Semester (tahun_ajaran)
        $ayRes = $this->postJson('/api/v1/master/tahun_ajaran', [
            'name' => '2031/2032',
            'starts_on' => '2031-07-13',
            'ends_on' => '2032-06-20',
            'is_active' => true,
            'semesters' => [
                [
                    'name' => 'Ganjil',
                    'starts_on' => '2031-07-13',
                    'ends_on' => '2031-12-20',
                    'is_active' => true,
                ],
            ],
        ])->assertCreated();
        $this->assertStringContainsString('no-store', (string) $ayRes->headers->get('Cache-Control'));

        $academicYearId = $ayRes->json('data.id');
        $semesterId = $ayRes->json('data.semesters.0.id');
        $this->assertNotNull($academicYearId);
        $this->assertNotNull($semesterId);

        // Constraint check: ends_on <= starts_on -> 422
        $this->postJson('/api/v1/master/academic_years', [
            'name' => '2032/2033',
            'starts_on' => '2032-07-13',
            'ends_on' => '2032-07-01',
        ])->assertStatus(422);

        // 2. Teacher (guru) — must store Argon2id password_hash
        $teacherRes = $this->postJson('/api/v1/master/guru', [
            'identity_number' => '198001012010011001',
            'full_name' => 'Pak Hendra Wijaya',
            'phone_wa' => '081234567801',
            'password' => 'guru-secret-123',
            'roles' => ['wali_kelas', 'guru_mapel'],
        ])->assertCreated();

        $teacherId = $teacherRes->json('data.id');
        $storedHash = DB::table('users')->where('id', $teacherId)->value('password_hash');
        $this->assertIsString($storedHash);
        $this->assertStringStartsWith('$argon2id$', $storedHash);
        $this->assertTrue(Hash::check('guru-secret-123', $storedHash));

        // 3. Classroom (rombel)
        $classRes = $this->postJson('/api/v1/master/rombel', [
            'academic_year_id' => $academicYearId,
            'grade_level' => 'XI',
            'name' => 'XI IPA 1',
            'homeroom_teacher_id' => $teacherId,
        ])->assertCreated();
        $classroomId = $classRes->json('data.id');

        // 4. Subject (mapel)
        $subjectRes = $this->postJson('/api/v1/master/mapel', [
            'code' => 'MAT-11',
            'name' => 'Matematika Wajib',
        ])->assertCreated();
        $subjectId = $subjectRes->json('data.id');

        // 5. Schedule (jadwal) + overlap conflict validation
        $schedRes = $this->postJson('/api/v1/master/jadwal', [
            'semester_id' => $semesterId,
            'classroom_id' => $classroomId,
            'subject_id' => $subjectId,
            'teacher_id' => $teacherId,
            'day_of_week' => 1,
            'jp_start' => 1,
            'jp_end' => 2,
            'start_time' => '07:00',
            'end_time' => '08:30',
            'room' => 'R-201',
        ])->assertCreated();
        $scheduleId = $schedRes->json('data.id');

        // Overlapping JP 2-3 for same teacher/classroom must conflict with 409
        $this->postJson('/api/v1/master/schedules', [
            'semester_id' => $semesterId,
            'classroom_id' => $classroomId,
            'subject_id' => $subjectId,
            'teacher_id' => $teacherId,
            'day_of_week' => 1,
            'jp_start' => 2,
            'jp_end' => 3,
            'start_time' => '08:00',
            'end_time' => '09:30',
            'room' => 'R-202',
        ])->assertStatus(409)->assertJsonPath('error.code', 'SCHEDULE_CONFLICT');

        // 6. Student (siswa) with inline guardian creation
        $studentRes = $this->postJson('/api/v1/master/siswa', [
            'identity_number' => '0099112233',
            'full_name' => 'Alya Putri',
            'phone_wa' => '081200001111',
            'classroom_id' => $classroomId,
            'guardian' => [
                'full_name' => 'Ibu Rina',
                'phone_wa' => '081300009999',
                'relation' => 'ibu',
                'is_primary' => true,
            ],
        ])->assertCreated();
        $studentId = $studentRes->json('data.id');
        $this->assertSame('6281200001111', $studentRes->json('data.phone_wa'));
        $this->assertSame('XI IPA 1', $studentRes->json('data.classroom_name'));
        $this->assertCount(1, $studentRes->json('data.guardians'));

        // Duplicate NISN rejected 409
        $this->postJson('/api/v1/master/students', [
            'identity_number' => '0099112233',
            'full_name' => 'Alya Duplikat',
        ])->assertStatus(409)->assertJsonPath('error.code', 'DUPLICATE_IDENTITY');

        // 7. Guardian (orang_tua) directly — password_hash MUST stay NULL
        $guardianRes = $this->postJson('/api/v1/master/orang_tua', [
            'full_name' => 'Bapak Joko',
            'phone_wa' => '081500007777',
            'student_id' => $studentId,
            'relation' => 'ayah',
        ])->assertCreated();
        $guardianId = $guardianRes->json('data.id');
        $this->assertNull(DB::table('users')->where('id', $guardianId)->value('password_hash'));

        // 8. Violation Type (tata_tertib)
        $vtRes = $this->postJson('/api/v1/master/tata_tertib', [
            'code' => 'LATE-15',
            'name' => 'Terlambat > 15 menit',
            'points' => 5,
        ])->assertCreated();
        $vtId = $vtRes->json('data.id');

        // 9. Documents & WA Templates (dokumen_template)
        $tplRes = $this->postJson('/api/v1/master/dokumen_template', [
            'code' => 'attendance_in_v1',
            'name' => 'Notifikasi Masuk Gerbang',
            'category' => 'UTILITY',
            'body' => 'Ananda {{nama}} tiba pukul {{jam}}.',
            'variables' => ['nama', 'jam'],
        ])->assertCreated();
        $tplId = $tplRes->json('data.id');

        // PATCH updates & verify audit_logs written
        $this->patchJson("/api/v1/master/students/{$studentId}", [
            'full_name' => 'Alya Putri Kusuma',
        ])->assertOk()->assertJsonPath('data.full_name', 'Alya Putri Kusuma');

        $this->patchJson("/api/v1/master/schedules/{$scheduleId}", [
            'room' => 'LAB-IPA-1',
        ])->assertOk()->assertJsonPath('data.room', 'LAB-IPA-1');

        $this->patchJson("/api/v1/master/violation_types/{$vtId}", [
            'points' => 10,
        ])->assertOk()->assertJsonPath('data.points', 10);

        $this->patchJson("/api/v1/master/documents_templates/{$tplId}", [
            'name' => 'Notifikasi Masuk Terbaru',
        ])->assertOk()->assertJsonPath('data.name', 'Notifikasi Masuk Terbaru');

        // List all 9 entities cleanly
        foreach ([
            'students', 'teachers', 'classrooms', 'subjects', 'schedules',
            'guardians', 'academic_years', 'violation_types', 'documents_templates',
        ] as $slug) {
            $res = $this->getJson("/api/v1/master/{$slug}")->assertOk();
            $this->assertGreaterThanOrEqual(1, count($res->json('data')), "Expected rows for {$slug}");
            $this->assertStringContainsString('no-store', (string) $res->headers->get('Cache-Control'));
        }

        // Verify audit entries exist
        $this->assertTrue(
            DB::table('audit_logs')
                ->where('actor_id', $operator->id)
                ->where('action', 'master.student.updated')
                ->where('entity_id', $studentId)
                ->exists(),
        );
    }

    public function test_rbac_read_only_row_scope_and_permission_gated_fields(): void
    {
        $operator = $this->createUser('OP-SCOPE-01', ['operator_tu']);
        $waliA = $this->createUser('WALI-A-01', ['wali_kelas']);
        $guruMapel = $this->createUser('GM-01', ['guru_mapel']);
        $kepsek = $this->createUser('KS-01', ['kepala_sekolah']);
        $superAdmin = $this->createUser('SA-01', ['super_admin']);

        $ayId = (int) DB::table('academic_years')->insertGetId([
            'name' => '2032/2033',
            'starts_on' => '2032-07-01',
            'ends_on' => '2033-06-30',
            'is_active' => true,
        ]);
        $classA = (int) DB::table('classrooms')->insertGetId([
            'academic_year_id' => $ayId,
            'grade_level' => 'X',
            'name' => 'X IPA 1 SCOPE',
            'homeroom_teacher_id' => $waliA->id,
        ]);
        $classB = (int) DB::table('classrooms')->insertGetId([
            'academic_year_id' => $ayId,
            'grade_level' => 'X',
            'name' => 'X IPA 2 SCOPE',
            'homeroom_teacher_id' => null,
        ]);

        $studentA = $this->createUser('0010000001', ['siswa']);
        DB::table('student_profiles')->insert(['user_id' => $studentA->id, 'classroom_id' => $classA]);

        $studentB = $this->createUser('0010000002', ['siswa']);
        DB::table('student_profiles')->insert(['user_id' => $studentB->id, 'classroom_id' => $classB]);

        // Super admin lacks master.view / master.manage -> 403
        $this->login($superAdmin);
        $this->getJson('/api/v1/master/students')->assertStatus(403)->assertJsonPath('error.code', 'FORBIDDEN');
        $this->getJson('/api/v1/master/health')->assertStatus(403)->assertJsonPath('error.code', 'FORBIDDEN');

        // Wali Kelas A sees ONLY class A students, cannot mutate, and gets 403 on class B student detail
        $this->login($waliA);
        $waliList = $this->getJson('/api/v1/master/students')->assertOk();
        $this->assertSame([$studentA->id], array_column($waliList->json('data'), 'id'));
        $this->assertArrayHasKey('biometric_consent', $waliList->json('data.0')); // wali_kelas has consent.view
        $this->assertArrayHasKey('face_embedding_count', $waliList->json('data.0')); // wali_kelas has enrollment.view

        $this->getJson("/api/v1/master/students/{$studentB->id}")->assertStatus(403);
        $this->postJson('/api/v1/master/students', [
            'identity_number' => '0010000099',
            'full_name' => 'Tidak Boleh',
        ])->assertStatus(403);
        $this->patchJson("/api/v1/master/students/{$studentA->id}", ['full_name' => 'Nope'])->assertStatus(403);
        $this->postJson('/api/v1/master/students/bulk', ['action' => 'deactivate', 'ids' => [$studentA->id]])->assertStatus(403);

        // Guru Mapel has master.view ONLY (no consent.view, no enrollment.view)
        // Must NOT receive consent/enrollment fields and gets 403 on ?consent= or ?enrolled= filters!
        $this->login($guruMapel);
        $gmHealth = $this->getJson('/api/v1/master/health')->assertOk();
        $this->assertArrayNotHasKey('students_without_biometric_consent', $gmHealth->json('data'));
        $this->assertArrayNotHasKey('students_without_face_enrollment', $gmHealth->json('data'));
        $this->getJson('/api/v1/master/students?consent=missing')->assertStatus(403);
        $this->getJson('/api/v1/master/students?enrolled=false')->assertStatus(403);

        // Kepala Sekolah has school-wide read-only access
        $this->login($kepsek);
        $ksList = $this->getJson('/api/v1/master/students?academic_year_id='.$ayId)->assertOk();
        $ksIds = array_column($ksList->json('data'), 'id');
        $this->assertContains($studentA->id, $ksIds);
        $this->assertContains($studentB->id, $ksIds);
        $this->postJson('/api/v1/master/subjects', ['code' => 'BIO', 'name' => 'Biologi'])->assertStatus(403);
    }

    public function test_bulk_operations_reject_merge_and_hard_delete_and_support_safe_actions(): void
    {
        $operator = $this->createUser('OP-BULK-01', ['operator_tu']);
        $this->login($operator);

        $ayId = (int) DB::table('academic_years')->insertGetId([
            'name' => '2037/2038',
            'starts_on' => '2037-07-01',
            'ends_on' => '2038-06-30',
            'is_active' => true,
        ]);
        $class1 = (int) DB::table('classrooms')->insertGetId([
            'academic_year_id' => $ayId,
            'grade_level' => 'X',
            'name' => 'X-1 BULK',
        ]);

        $s1 = $this->createUser('0020000001', ['siswa']);
        $s2 = $this->createUser('0020000002', ['siswa']);
        DB::table('student_profiles')->insert([
            ['user_id' => $s1->id, 'classroom_id' => null],
            ['user_id' => $s2->id, 'classroom_id' => null],
        ]);

        // Forbidden merge & hard_delete rejected 422 OPERATION_FORBIDDEN
        $this->postJson('/api/v1/master/students/bulk', [
            'action' => 'merge',
            'ids' => [$s1->id, $s2->id],
        ])->assertStatus(422)->assertJsonPath('error.code', 'OPERATION_FORBIDDEN');

        $this->postJson('/api/v1/master/students/bulk', [
            'action' => 'hard_delete',
            'ids' => [$s1->id],
        ])->assertStatus(422)->assertJsonPath('error.code', 'OPERATION_FORBIDDEN');

        $this->deleteJson("/api/v1/master/students/{$s1->id}")
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'OPERATION_FORBIDDEN');

        $this->patchJson("/api/v1/master/students/{$s1->id}", [
            'merge_into' => $s2->id,
        ])->assertStatus(422)->assertJsonPath('error.code', 'OPERATION_FORBIDDEN');

        // Safe bulk assign_classroom
        $this->postJson('/api/v1/master/students/bulk', [
            'action' => 'assign_classroom',
            'classroom_id' => $class1,
            'ids' => [$s1->id, $s2->id],
            'reason' => 'Penempatan awal',
        ])->assertOk()->assertJsonPath('data.affected_count', 2);

        $this->assertSame($class1, (int) DB::table('student_profiles')->where('user_id', $s1->id)->value('classroom_id'));

        // Safe bulk deactivate (sets is_active = false, record remains in DB)
        $this->postJson('/api/v1/master/students/bulk', [
            'action' => 'deactivate',
            'ids' => [$s2->id],
            'reason' => 'Siswa mutasi keluar',
        ])->assertOk()->assertJsonPath('data.affected_count', 1);

        $this->assertFalse((bool) DB::table('users')->where('id', $s2->id)->value('is_active'));
        $this->assertNull(DB::table('users')->where('id', $s2->id)->value('deleted_at'));

        // Safe bulk activate
        $this->postJson('/api/v1/master/students/bulk', [
            'action' => 'activate',
            'ids' => [$s2->id],
        ])->assertOk()->assertJsonPath('data.affected_count', 1);
        $this->assertTrue((bool) DB::table('users')->where('id', $s2->id)->value('is_active'));

        // Bulk export_csv
        $csvRes = $this->postJson('/api/v1/master/students/bulk', [
            'action' => 'export_csv',
            'ids' => [$s1->id, $s2->id],
        ])->assertOk();
        $this->assertStringContainsString('text/csv', (string) $csvRes->headers->get('Content-Type'));
        $this->assertStringContainsString('no-store', (string) $csvRes->headers->get('Cache-Control'));
        $this->assertStringContainsString('0020000001', $csvRes->getContent());
    }

    public function test_data_health_computes_accurate_diagnostics(): void
    {
        $operator = $this->createUser('OP-HEALTH-01', ['operator_tu']);
        $this->login($operator);

        $baseline = $this->getJson('/api/v1/master/health')->assertOk()->json('data');

        $ayId = (int) DB::table('academic_years')->insertGetId([
            'name' => '2038/2039',
            'starts_on' => '2038-07-01',
            'ends_on' => '2039-06-30',
            'is_active' => true,
        ]);
        $semId = (int) DB::table('semesters')->insertGetId([
            'academic_year_id' => $ayId,
            'name' => 'Ganjil',
            'starts_on' => '2038-07-01',
            'ends_on' => '2038-12-20',
            'is_active' => true,
        ]);
        $teacher = $this->createUser('GURU-H-01', ['guru_mapel']);
        $classWithHomeroom = (int) DB::table('classrooms')->insertGetId([
            'academic_year_id' => $ayId,
            'grade_level' => 'X',
            'name' => 'X-A',
            'homeroom_teacher_id' => $teacher->id,
        ]);
        $classWithoutHomeroom = (int) DB::table('classrooms')->insertGetId([
            'academic_year_id' => $ayId,
            'grade_level' => 'X',
            'name' => 'X-B',
            'homeroom_teacher_id' => null,
        ]);
        $subjectId = (int) DB::table('subjects')->insertGetId(['code' => 'FIS', 'name' => 'Fisika']);

        // Schedule missing room
        DB::table('subject_schedules')->insert([
            'semester_id' => $semId,
            'classroom_id' => $classWithHomeroom,
            'subject_id' => $subjectId,
            'teacher_id' => $teacher->id,
            'day_of_week' => 1,
            'jp_start' => 1,
            'jp_end' => 2,
            'start_time' => '07:00',
            'end_time' => '08:30',
            'room' => null,
            'is_active' => true,
        ]);

        // Student 1: has classroom, consent, embedding, guardian -> healthy
        $s1 = $this->createUser('0030000001', ['siswa']);
        DB::table('users')->where('id', $s1->id)->update(['full_name' => 'Budi Santoso']);
        DB::table('student_profiles')->insert(['user_id' => $s1->id, 'classroom_id' => $classWithHomeroom]);

        $guardian = $this->createUser('6281111111111', ['orang_tua'], password: null);
        DB::table('users')->where('id', $guardian->id)->update(['phone_wa' => '6281111111111']);
        DB::table('student_guardians')->insert([
            'student_id' => $s1->id,
            'guardian_user_id' => $guardian->id,
            'relation' => 'ayah',
            'is_primary' => true,
        ]);
        DB::table('consents')->insert([
            'id' => (string) Str::uuid(),
            'user_id' => $s1->id,
            'type' => 'BIOMETRIC',
            'granted_by' => $operator->id,
            'granted_at' => now(),
        ]);
        $vec = '['.implode(',', array_fill(0, 128, '0.08838835')).']';
        DB::insert(
            'INSERT INTO face_embeddings (id, user_id, embedding, model_version, quality_score, is_active, enrolled_by)
             VALUES (?, ?, ?::vector, ?, ?, TRUE, ?)',
            [(string) Str::uuid(), $s1->id, $vec, 'sface-2021dec', 0.91, $operator->id],
        );

        // Student 2: NO classroom, NO consent, NO embedding, NO guardian, AND same name as s1 (duplicate suspect!)
        $s2 = $this->createUser('0030000002', ['siswa']);
        DB::table('users')->where('id', $s2->id)->update(['full_name' => 'Budi Santoso']);
        DB::table('student_profiles')->insert(['user_id' => $s2->id, 'classroom_id' => null]);

        $health = $this->getJson('/api/v1/master/health?academic_year_id='.$ayId)->assertOk();
        $data = $health->json('data');

        $this->assertSame($baseline['total_active_students'] + 2, $data['total_active_students']);
        $this->assertSame($baseline['students_without_classroom'] + 1, $data['students_without_classroom']);
        $this->assertSame($baseline['students_without_biometric_consent'] + 1, $data['students_without_biometric_consent']);
        $this->assertSame($baseline['students_without_face_enrollment'] + 1, $data['students_without_face_enrollment']);
        $this->assertSame($baseline['enrolled_students'] + 1, $data['enrolled_students']);
        $this->assertSame($baseline['students_without_guardian'] + 1, $data['students_without_guardian']);
        $this->assertSame($baseline['duplicate_suspects'] + 2, $data['duplicate_suspects']);
        $this->assertSame(1, $data['classrooms_without_homeroom_teacher']);
        $this->assertSame($baseline['schedules_missing_room_or_teacher'] + 1, $data['schedules_missing_room_or_teacher']);
        $this->assertFalse($data['is_healthy']);
        $this->assertNotEmpty($data['chips']);
        $this->assertNotNull($classWithoutHomeroom);
    }
}
