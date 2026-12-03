<?php

namespace Tests\Feature\DataMaster;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\Feature\Auth\AuthTestCase;

class DapodikImportAndPromotionTest extends AuthTestCase
{
    public function test_csv_import_parses_indonesian_headers_records_row_errors_without_rolling_back_valid_rows_and_exports_errors(): void
    {
        $operator = $this->createUser('OP-IMP-01', ['operator_tu']);
        $this->login($operator);

        $ayId = (int) DB::table('academic_years')->insertGetId([
            'name' => '2033/2034',
            'starts_on' => '2033-07-01',
            'ends_on' => '2034-06-30',
            'is_active' => true,
        ]);
        $classId = (int) DB::table('classrooms')->insertGetId([
            'academic_year_id' => $ayId,
            'grade_level' => 'XI',
            'name' => 'XI IPA 2 IMP',
        ]);

        // UTF-8 BOM + Indonesian Dapodik headers + 2 valid rows + 2 invalid rows (missing NISN, unknown classroom)
        $csv = "\xEF\xBB\xBFNISN,Nama,Rombel,No WA,Nama Wali,WA Wali\n"
            ."0050000001,Siti Aminah,XI IPA 2 IMP,081234560001,Ibu Hartini,081399990001\n"
            ."0050000002,Rizky Pratama,XI IPA 2 IMP,081234560002,Bapak Dedi,081399990002\n"
            .",Tanpa NISN,XI IPA 2 IMP,081234560003,,\n"
            ."0050000004,Kelas Salah,XII FIKTIF,081234560004,,\n";

        $file = UploadedFile::fake()->createWithContent('dapodik_siswa.csv', $csv);

        // First dry-run preview: must NOT persist anything
        $dryRes = $this->post('/api/v1/imports', [
            'entity' => 'SISWA',
            'policy' => 'SKIP',
            'academic_year_id' => $ayId,
            'dry_run' => true,
            'file' => $file,
        ], ['Accept' => 'application/json'])->assertOk();

        $this->assertTrue($dryRes->json('data.dry_run'));
        $this->assertSame(4, $dryRes->json('data.total_rows'));
        $this->assertSame(2, $dryRes->json('data.created_rows'));
        $this->assertSame(2, $dryRes->json('data.error_rows'));
        $this->assertSame(0, DB::table('users')->where('identity_number', '0050000001')->count());
        $this->assertSame(0, DB::table('import_batches')->count());

        // Now execute real import
        $fileReal = UploadedFile::fake()->createWithContent('dapodik_siswa.csv', $csv);
        $res = $this->post('/api/v1/imports', [
            'entity' => 'SISWA',
            'policy' => 'SKIP',
            'academic_year_id' => $ayId,
            'file' => $fileReal,
        ], ['Accept' => 'application/json'])->assertCreated();

        $batchId = $res->json('data.id');
        $this->assertNotNull($batchId);
        $this->assertSame('COMPLETED', $res->json('data.status'));
        $this->assertSame(4, $res->json('data.total_rows'));
        $this->assertSame(2, $res->json('data.processed_rows'));
        $this->assertSame(2, $res->json('data.error_rows'));
        $this->assertStringContainsString('no-store', (string) $res->headers->get('Cache-Control'));

        // Valid rows were persisted with normalized phone + classroom + guardian
        $siti = DB::table('users')->where('identity_number', '0050000001')->first();
        $this->assertNotNull($siti);
        $this->assertSame('Siti Aminah', $siti->full_name);
        $this->assertSame('6281234560001', $siti->phone_wa);
        $this->assertSame($classId, (int) DB::table('student_profiles')->where('user_id', $siti->id)->value('classroom_id'));
        $this->assertTrue(
            DB::table('student_guardians as sg')
                ->join('users as gu', 'gu.id', '=', 'sg.guardian_user_id')
                ->where('sg.student_id', $siti->id)
                ->where('gu.phone_wa', '6281399990001')
                ->exists(),
        );

        // List batches & fetch detail
        $this->getJson('/api/v1/imports')->assertOk()->assertJsonPath('data.0.id', $batchId);
        $this->getJson("/api/v1/imports/{$batchId}")->assertOk()->assertJsonPath('data.error_rows', 2);

        // Fetch errors as JSON and CSV
        $errJson = $this->getJson("/api/v1/imports/{$batchId}/errors")->assertOk();
        $this->assertCount(2, $errJson->json('data.errors'));

        $errCsv = $this->get("/api/v1/imports/{$batchId}/errors?format=csv")->assertOk();
        $this->assertStringContainsString('text/csv', (string) $errCsv->headers->get('Content-Type'));
        $this->assertStringContainsString('UNKNOWN_CLASSROOM', $errCsv->getContent());
        $this->assertStringContainsString('REQUIRED_FIELD', $errCsv->getContent());
    }

    public function test_duplicate_policies_skip_update_and_review(): void
    {
        $operator = $this->createUser('OP-DUP-01', ['operator_tu']);
        $this->login($operator);

        $ayId = (int) DB::table('academic_years')->insertGetId([
            'name' => '2034/2035',
            'starts_on' => '2034-07-01',
            'ends_on' => '2035-06-30',
            'is_active' => true,
        ]);
        DB::table('classrooms')->insert([
            'academic_year_id' => $ayId,
            'grade_level' => 'X',
            'name' => 'X-A DUP',
        ]);

        // Initial seed import
        $this->postJson('/api/v1/imports', [
            'entity' => 'SISWA',
            'policy' => 'SKIP',
            'academic_year_id' => $ayId,
            'rows' => [
                ['NISN' => '0060000001', 'Nama' => 'Dimas Saputra', 'Rombel' => 'X-A DUP', 'No WA' => '081211110001'],
            ],
        ])->assertCreated()->assertJsonPath('data.created_rows', 1);

        // 1. SKIP policy: exact duplicate is skipped, NOT overwritten and NOT an error
        $skipRes = $this->postJson('/api/v1/imports', [
            'entity' => 'SISWA',
            'policy' => 'SKIP',
            'academic_year_id' => $ayId,
            'rows' => [
                ['NISN' => '0060000001', 'Nama' => 'Dimas Berubah', 'Rombel' => 'X-A DUP'],
            ],
        ])->assertCreated();
        $this->assertSame(1, $skipRes->json('data.skipped_rows'));
        $this->assertSame(0, $skipRes->json('data.error_rows'));
        $this->assertSame('Dimas Saputra', DB::table('users')->where('identity_number', '0060000001')->value('full_name'));

        // 2. UPDATE policy: exact duplicate updates name cleanly
        $updRes = $this->postJson('/api/v1/imports', [
            'entity' => 'SISWA',
            'policy' => 'UPDATE',
            'academic_year_id' => $ayId,
            'rows' => [
                ['NISN' => '0060000001', 'Nama' => 'Dimas Saputra Updated', 'Rombel' => 'X-A DUP'],
            ],
        ])->assertCreated();
        $this->assertSame(1, $updRes->json('data.updated_rows'));
        $this->assertSame('Dimas Saputra Updated', DB::table('users')->where('identity_number', '0060000001')->value('full_name'));

        // 3. REVIEW policy:
        // - Exact duplicate NISN is flagged in review_candidates & errors without crashing
        // - Potential duplicate (same name + classroom, DIFFERENT NISN) is created and surfaced in review_candidates!
        $revRes = $this->postJson('/api/v1/imports', [
            'entity' => 'SISWA',
            'policy' => 'REVIEW',
            'academic_year_id' => $ayId,
            'rows' => [
                ['NISN' => '0060000001', 'Nama' => 'Dimas Duplikat Persis', 'Rombel' => 'X-A DUP'],
                ['NISN' => '0060000002', 'Nama' => 'Dimas Saputra Updated', 'Rombel' => 'X-A DUP'],
            ],
        ])->assertCreated();

        $this->assertSame(1, $revRes->json('data.created_rows'));
        $this->assertSame(1, $revRes->json('data.error_rows'));
        $candidates = $revRes->json('data.review_candidates');
        $this->assertCount(2, $candidates);
        $this->assertSame('EXACT_IDENTITY', $candidates[0]['match_type']);
        $this->assertSame('POTENTIAL_DUPLICATE', $candidates[1]['match_type']);
    }

    public function test_batch_promotion_moves_students_deactivates_graduates_and_preserves_attendance_history(): void
    {
        $operator = $this->createUser('OP-PROMO-01', ['operator_tu']);
        $this->login($operator);

        $ayOld = (int) DB::table('academic_years')->insertGetId([
            'name' => '2035/2036',
            'starts_on' => '2035-07-01',
            'ends_on' => '2036-06-30',
            'is_active' => false,
        ]);
        $ayNew = (int) DB::table('academic_years')->insertGetId([
            'name' => '2036/2037',
            'starts_on' => '2036-07-01',
            'ends_on' => '2037-06-30',
            'is_active' => true,
        ]);

        $classX = (int) DB::table('classrooms')->insertGetId([
            'academic_year_id' => $ayOld,
            'grade_level' => 'X',
            'name' => 'X IPA 1',
        ]);
        $classXII = (int) DB::table('classrooms')->insertGetId([
            'academic_year_id' => $ayOld,
            'grade_level' => 'XII',
            'name' => 'XII IPA 1',
        ]);
        $classXI = (int) DB::table('classrooms')->insertGetId([
            'academic_year_id' => $ayNew,
            'grade_level' => 'XI',
            'name' => 'XI IPA 1',
        ]);

        $promotedStudent = $this->createUser('0070000001', ['siswa']);
        $graduatingStudent = $this->createUser('0070000002', ['siswa']);
        DB::table('student_profiles')->insert([
            ['user_id' => $promotedStudent->id, 'classroom_id' => $classX],
            ['user_id' => $graduatingStudent->id, 'classroom_id' => $classXII],
        ]);

        // Historical attendance_days & gate_events for both students
        $attId1 = (string) Str::uuid();
        $attId2 = (string) Str::uuid();
        DB::table('attendance_days')->insert([
            [
                'id' => $attId1,
                'user_id' => $promotedStudent->id,
                'classroom_id' => $classX,
                'attendance_date' => '2026-05-10',
                'day_status' => 'HADIR',
                'departure_status' => 'NORMAL',
                'late_minutes' => 0,
            ],
            [
                'id' => $attId2,
                'user_id' => $graduatingStudent->id,
                'classroom_id' => $classXII,
                'attendance_date' => '2026-05-10',
                'day_status' => 'TERLAMBAT',
                'departure_status' => 'NORMAL',
                'late_minutes' => 12,
            ],
        ]);

        $gateId = (string) Str::uuid();
        DB::table('gate_events')->insert([
            'id' => $gateId,
            'client_event_id' => (string) Str::uuid(),
            'user_id' => $graduatingStudent->id,
            'direction' => 'IN',
            'method' => 'FACE_REC',
            'status' => 'LATE',
            'attended_on' => '2026-05-10',
            'occurred_at' => '2026-05-10 07:12:00+07',
        ]);

        // Promoting to same/older year rejected 422
        $this->postJson('/api/v1/promotions', [
            'from_academic_year_id' => $ayNew,
            'to_academic_year_id' => $ayOld,
            'mappings' => [
                ['from_classroom_id' => $classXI, 'to_classroom_id' => null],
            ],
        ])->assertStatus(422);

        // Dry run preview
        $preview = $this->postJson('/api/v1/promotions', [
            'from_academic_year_id' => $ayOld,
            'to_academic_year_id' => $ayNew,
            'dry_run' => true,
            'mappings' => [
                ['from_classroom_id' => $classX, 'to_classroom_id' => $classXI],
                ['from_classroom_id' => $classXII, 'to_classroom_id' => null],
            ],
        ])->assertOk();
        $this->assertSame(1, $preview->json('data.promoted_count'));
        $this->assertSame(1, $preview->json('data.graduated_count'));
        $this->assertSame($classX, (int) DB::table('student_profiles')->where('user_id', $promotedStudent->id)->value('classroom_id'));

        // Commit promotion
        $res = $this->postJson('/api/v1/promotions', [
            'from_academic_year_id' => $ayOld,
            'to_academic_year_id' => $ayNew,
            'reason' => 'Kenaikan kelas & kelulusan 2026/2027',
            'mappings' => [
                ['from_classroom_id' => $classX, 'to_classroom_id' => $classXI],
                ['from_classroom_id' => $classXII, 'to_classroom_id' => null],
            ],
        ])->assertCreated();

        $batchId = $res->json('data.batch_id');
        $this->assertNotNull($batchId);
        $this->assertSame(1, $res->json('data.promoted_count'));
        $this->assertSame(1, $res->json('data.graduated_count'));

        // Promoted student moved to XI IPA 1; graduated student deactivated
        $this->assertSame($classXI, (int) DB::table('student_profiles')->where('user_id', $promotedStudent->id)->value('classroom_id'));
        $this->assertTrue((bool) DB::table('users')->where('id', $promotedStudent->id)->value('is_active'));
        $this->assertFalse((bool) DB::table('users')->where('id', $graduatingStudent->id)->value('is_active'));

        // Historical attendance_days & gate_events MUST remain untouched with old classroom snapshot
        $this->assertSame($classX, (int) DB::table('attendance_days')->where('id', $attId1)->value('classroom_id'));
        $this->assertSame($classXII, (int) DB::table('attendance_days')->where('id', $attId2)->value('classroom_id'));
        $this->assertTrue(DB::table('gate_events')->where('id', $gateId)->exists());

        // import_batches entry with entity = 'PROMOSI' and audit log recorded
        $this->assertTrue(
            DB::table('import_batches')
                ->where('id', $batchId)
                ->where('entity', 'PROMOSI')
                ->where('status', 'COMPLETED')
                ->exists(),
        );
        $this->assertTrue(
            DB::table('audit_logs')
                ->where('actor_id', $operator->id)
                ->where('action', 'master.promotion.committed')
                ->where('entity_id', $batchId)
                ->exists(),
        );
    }

    public function test_read_only_role_cannot_run_imports_or_promotions(): void
    {
        $kepsek = $this->createUser('KS-IMP-01', ['kepala_sekolah']);
        $this->login($kepsek);

        $this->getJson('/api/v1/imports')->assertOk();

        $this->postJson('/api/v1/imports', [
            'entity' => 'MAPEL',
            'policy' => 'SKIP',
            'rows' => [['code' => 'KIM', 'name' => 'Kimia']],
        ])->assertStatus(403)->assertJsonPath('error.code', 'FORBIDDEN');

        $this->postJson('/api/v1/promotions', [
            'from_academic_year_id' => 1,
            'to_academic_year_id' => 2,
            'mappings' => [['from_classroom_id' => 1, 'to_classroom_id' => 2]],
        ])->assertStatus(403)->assertJsonPath('error.code', 'FORBIDDEN');
    }

    public function test_import_supports_guru_rombel_mapel_and_jadwal_entities(): void
    {
        $operator = $this->createUser('OP-IMP-ALL', ['operator_tu']);
        $this->login($operator);

        $ayId = (int) DB::table('academic_years')->insertGetId([
            'name' => '2039/2040',
            'starts_on' => '2039-07-01',
            'ends_on' => '2040-06-30',
            'is_active' => true,
        ]);
        $semId = (int) DB::table('semesters')->insertGetId([
            'academic_year_id' => $ayId,
            'name' => 'Ganjil',
            'starts_on' => '2039-07-01',
            'ends_on' => '2039-12-20',
            'is_active' => true,
        ]);

        // GURU
        $this->postJson('/api/v1/imports', [
            'entity' => 'GURU',
            'policy' => 'SKIP',
            'rows' => [
                ['NIP' => '198801012015011009', 'Nama' => 'Ibu Sari', 'Peran' => 'Wali Kelas, Guru Mapel', 'No WA' => '081200998877'],
            ],
        ])->assertCreated()->assertJsonPath('data.created_rows', 1);

        // ROMBEL
        $this->postJson('/api/v1/imports', [
            'entity' => 'ROMBEL',
            'policy' => 'SKIP',
            'academic_year_id' => $ayId,
            'rows' => [
                ['Nama Rombel' => 'XII IPS 1 IMP', 'Tingkat' => 'XII', 'NIP Wali' => '198801012015011009'],
            ],
        ])->assertCreated()->assertJsonPath('data.created_rows', 1);

        // MAPEL
        $this->postJson('/api/v1/imports', [
            'entity' => 'MAPEL',
            'policy' => 'SKIP',
            'rows' => [
                ['Kode Mapel' => 'EKO-12', 'Nama Mapel' => 'Ekonomi'],
            ],
        ])->assertCreated()->assertJsonPath('data.created_rows', 1);

        // JADWAL
        $this->postJson('/api/v1/imports', [
            'entity' => 'JADWAL',
            'policy' => 'SKIP',
            'semester_id' => $semId,
            'rows' => [
                [
                    'Rombel' => 'XII IPS 1 IMP',
                    'Kode Mapel' => 'EKO-12',
                    'NIP Guru' => '198801012015011009',
                    'Hari' => 'Senin',
                    'JP Mulai' => '1',
                    'JP Selesai' => '2',
                    'Jam Mulai' => '07:00',
                    'Jam Selesai' => '08:30',
                    'Ruang' => 'R-301',
                ],
            ],
        ])->assertCreated()->assertJsonPath('data.created_rows', 1);

        $this->assertTrue(DB::table('subjects')->where('code', 'EKO-12')->exists());
        $this->assertTrue(DB::table('subject_schedules')->where('semester_id', $semId)->where('room', 'R-301')->exists());
    }
}
