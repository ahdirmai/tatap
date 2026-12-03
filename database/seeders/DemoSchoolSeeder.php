<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

/**
 * Optional realistic Indonesian school seed for staging / Daytona demo environments.
 *
 * NOT called by DatabaseSeeder so production and CanonicalAuthorizationPostgresTest
 * remain free of demo accounts. Run explicitly via:
 *   php artisan db:seed --class=DemoSchoolSeeder
 */
class DemoSchoolSeeder extends Seeder
{
    public function run(): void
    {
        $this->call(CanonicalAuthorizationSeeder::class);

        $now = now();
        $today = $now->copy()->setTimezone('Asia/Jakarta')->toDateString();

        // 1. School settings (SMA Negeri 1 Nusantara)
        DB::table('school_settings')->upsert([
            'id' => 1,
            'npsn' => '20219301',
            'school_name' => 'SMA Negeri 1 Nusantara',
            'address' => 'Jl. Merdeka Pendidikan No. 12, Jakarta Pusat',
            'principal_name' => 'Dr. Hendra Wijaya, M.Pd.',
            'principal_nip' => '197104121996011002',
            'primary_color' => '#D9F99D',
            'timezone' => 'Asia/Jakarta',
            'gate_open_time' => '06:00:00',
            'late_after_time' => '07:00:00',
            'dismissal_time' => '15:00:00',
            'geofence_lat' => -6.175392,
            'geofence_lng' => 106.827153,
            'geofence_radius_meters' => 120,
            'face_match_threshold' => 0.450,
            'face_match_margin' => 0.060,
            'max_students' => 1500,
            'license_key' => 'TATAP-DEMO-LIC-2026-VALID',
            'license_expires_at' => $now->copy()->addYear(),
            'license_grace_days' => 14,
            'license_last_seen_at' => $now,
            'created_at' => $now,
            'updated_at' => $now,
        ], ['id'], [
            'school_name', 'address', 'principal_name', 'principal_nip',
            'gate_open_time', 'late_after_time', 'dismissal_time', 'updated_at',
        ]);

        // 2. Default WA templates
        $templates = [
            ['code' => 'GATE_CHECKIN', 'name' => 'Notifikasi Masuk Gerbang', 'category' => 'UTILITY', 'body' => 'Assalamualaikum Bapak/Ibu {{guardian_name}}, {{student_name}} ({{classroom}}) telah tiba di {{school_name}} pukul {{time}} WIB ({{status}}). Lihat bukti: {{magic_link}}', 'variables' => ['guardian_name', 'student_name', 'classroom', 'school_name', 'time', 'status', 'magic_link']],
            ['code' => 'GATE_LATE', 'name' => 'Notifikasi Keterlambatan', 'category' => 'UTILITY', 'body' => 'Yth. Bapak/Ibu {{guardian_name}}, {{student_name}} ({{classroom}}) tercatat terlambat {{late_minutes}} menit pada {{time}} WIB. Bukti & pengajuan izin: {{magic_link}}', 'variables' => ['guardian_name', 'student_name', 'classroom', 'late_minutes', 'time', 'magic_link']],
            ['code' => 'GATE_CHECKOUT', 'name' => 'Notifikasi Pulang Sekolah', 'category' => 'UTILITY', 'body' => 'Yth. Bapak/Ibu {{guardian_name}}, {{student_name}} telah meninggalkan gerbang {{school_name}} pukul {{time}} WIB.', 'variables' => ['guardian_name', 'student_name', 'school_name', 'time']],
            ['code' => 'BOLOS_ALERT', 'name' => 'Peringatan Bolos Jam Pelajaran', 'category' => 'UTILITY', 'body' => 'PERHATIAN: {{student_name}} ({{classroom}}) tercatat hadir di gerbang pagi namun tidak hadir pada {{subject}} (JP {{jp}}) tanpa Gate Pass. Guru BK & Piket sedang menindaklanjuti.', 'variables' => ['student_name', 'classroom', 'subject', 'jp']],
            ['code' => 'SP_ISSUED', 'name' => 'Penerbitan Surat Peringatan', 'category' => 'UTILITY', 'body' => 'Yth. Orang Tua/Wali {{student_name}}, Surat Peringatan SP-{{level}} telah diterbitkan oleh Guru BK {{school_name}}. Kode verifikasi: {{verification_code}}.', 'variables' => ['student_name', 'level', 'school_name', 'verification_code']],
            ['code' => 'LEAVE_DECIDED', 'name' => 'Keputusan Pengajuan Izin', 'category' => 'UTILITY', 'body' => 'Pengajuan izin {{leave_type}} untuk {{student_name}} tanggal {{start_date}} telah {{status}}. Catatan: {{note}}', 'variables' => ['leave_type', 'student_name', 'start_date', 'status', 'note']],
        ];
        foreach ($templates as $tpl) {
            DB::table('wa_templates')->upsert([
                'id' => (string) Str::uuid(),
                'code' => $tpl['code'],
                'name' => $tpl['name'],
                'language' => 'id',
                'category' => $tpl['category'],
                'body' => $tpl['body'],
                'variables' => json_encode($tpl['variables']),
                'is_active' => true,
                'created_at' => $now,
            ], ['code'], ['name', 'body', 'variables', 'is_active']);
        }

        // 3. Violation types
        $vtypes = [
            ['code' => 'TELAT_RINGAN', 'name' => 'Terlambat Masuk Gerbang (> 10 menit)', 'points' => 5],
            ['code' => 'BOLOS_JP', 'name' => 'Bolos Jam Pelajaran (Tercatat Gerbang, Tidak di Kelas)', 'points' => 20],
            ['code' => 'ALPHA_HARIAN', 'name' => 'Tanpa Keterangan (Alpha)', 'points' => 15],
            ['code' => 'KELUAR_TANPA_PASS', 'name' => 'Keluar Lingkungan Sekolah Tanpa Gate Pass', 'points' => 25],
        ];
        foreach ($vtypes as $vt) {
            DB::table('violation_types')->upsert([
                'code' => $vt['code'],
                'name' => $vt['name'],
                'points' => $vt['points'],
                'is_active' => true,
            ], ['code'], ['name', 'points', 'is_active']);
        }

        $roleIds = DB::table('roles')->pluck('id', 'name');
        $demoPasswordHash = Hash::make('tatap2026!');

        $upsertUser = function (string $identity, string $name, array $roles, ?string $phone = null, bool $withPassword = true) use ($roleIds, $demoPasswordHash, $now): string {
            $existing = DB::table('users')->where('identity_number', $identity)->first();
            $id = $existing ? $existing->id : (string) Str::uuid();
            if (! $existing) {
                DB::table('users')->insert([
                    'id' => $id,
                    'identity_number' => $identity,
                    'full_name' => $name,
                    'phone_wa' => $phone,
                    'password_hash' => $withPassword ? $demoPasswordHash : null,
                    'totp_secret_encrypted' => in_array('siswa', $roles, true) ? Crypt::encryptString((new \App\Services\TotpService())->generateSecret()) : null,
                    'is_active' => true,
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
            }
            foreach ($roles as $r) {
                DB::table('user_roles')->upsert([
                    'user_id' => $id,
                    'role_id' => $roleIds[$r],
                    'assigned_at' => $now,
                ], ['user_id', 'role_id'], ['assigned_at']);
            }
            return $id;
        };

        // 4. Staff accounts (1 per role for testing & demo!)
        $superAdminId = $upsertUser('VENDOR-001', 'Budi Santoso (Vendor Support)', ['super_admin'], '628110000001');
        $tuId = $upsertUser('TU-001', 'Rina Wulandari, S.Kom.', ['operator_tu'], '628110000002');
        $kepsekId = $upsertUser('KEPSEK-001', 'Dr. Hendra Wijaya, M.Pd.', ['kepala_sekolah'], '628110000003');
        $waliId = $upsertUser('GURU-WALI-01', 'Siti Rahmawati, S.Pd.', ['wali_kelas', 'guru_mapel'], '628110000004');
        $mapelId = $upsertUser('GURU-002', 'Ahmad Fauzi, M.Si.', ['guru_mapel'], '628110000005');
        $piketId = $upsertUser('PIKET-001', 'Darmawan Putra, S.Pd.', ['guru_piket'], '628110000006');
        $bkId = $upsertUser('BK-001', 'Dra. Ratna Dewi, M.Psi.', ['guru_bk'], '628110000007');
        $satpamId = $upsertUser('SATPAM-001', 'Heri Kurniawan', ['satpam'], '628110000008');

        // 5. Academic year, semester, classrooms, subjects
        $ay = DB::table('academic_years')->where('name', '2026/2027')->first();
        $ayId = $ay ? $ay->id : DB::table('academic_years')->insertGetId([
            'name' => '2026/2027',
            'starts_on' => '2026-07-13',
            'ends_on' => '2027-06-25',
            'is_active' => true,
        ]);

        $sem = DB::table('semesters')->where('academic_year_id', $ayId)->where('name', 'Ganjil')->first();
        $semId = $sem ? $sem->id : DB::table('semesters')->insertGetId([
            'academic_year_id' => $ayId,
            'name' => 'Ganjil',
            'starts_on' => '2026-07-13',
            'ends_on' => '2026-12-20',
            'is_active' => true,
        ]);

        $classSpecs = [
            ['grade' => 'X', 'name' => 'X IPA 1', 'homeroom' => $mapelId],
            ['grade' => 'XI', 'name' => 'XI IPA 2', 'homeroom' => $waliId],
            ['grade' => 'XII', 'name' => 'XII IPA 1', 'homeroom' => $piketId],
        ];
        $classIds = [];
        foreach ($classSpecs as $cs) {
            $c = DB::table('classrooms')->where('academic_year_id', $ayId)->where('name', $cs['name'])->first();
            $classIds[$cs['name']] = $c ? $c->id : DB::table('classrooms')->insertGetId([
                'academic_year_id' => $ayId,
                'grade_level' => $cs['grade'],
                'name' => $cs['name'],
                'homeroom_teacher_id' => $cs['homeroom'],
            ]);
        }

        $subjectSpecs = [
            ['code' => 'MTK', 'name' => 'Matematika Peminatan'],
            ['code' => 'FIS', 'name' => 'Fisika'],
            ['code' => 'BIO', 'name' => 'Biologi'],
            ['code' => 'BIN', 'name' => 'Bahasa Indonesia'],
            ['code' => 'INF', 'name' => 'Informatika'],
        ];
        $subjectIds = [];
        foreach ($subjectSpecs as $ss) {
            $s = DB::table('subjects')->where('code', $ss['code'])->first();
            $subjectIds[$ss['code']] = $s ? $s->id : DB::table('subjects')->insertGetId($ss);
        }

        // Schedules across Mon-Fri (days 1..5)
        $schedData = [
            ['cls' => 'XI IPA 2', 'subj' => 'MTK', 'teacher' => $waliId, 'jp_s' => 1, 'jp_e' => 2, 'st' => '07:15', 'en' => '08:45', 'room' => 'R-201'],
            ['cls' => 'XI IPA 2', 'subj' => 'FIS', 'teacher' => $mapelId, 'jp_s' => 3, 'jp_e' => 4, 'st' => '09:00', 'en' => '10:30', 'room' => 'Lab Fisika'],
            ['cls' => 'XII IPA 1', 'subj' => 'BIO', 'teacher' => $waliId, 'jp_s' => 5, 'jp_e' => 6, 'st' => '10:45', 'en' => '12:15', 'room' => 'Lab Biologi'],
            ['cls' => 'X IPA 1', 'subj' => 'INF', 'teacher' => $mapelId, 'jp_s' => 1, 'jp_e' => 2, 'st' => '07:15', 'en' => '08:45', 'room' => 'Lab Kom 1'],
        ];
        $firstScheduleId = null;
        for ($dow = 1; $dow <= 5; $dow++) {
            foreach ($schedData as $sd) {
                $exists = DB::table('subject_schedules')
                    ->where('semester_id', $semId)
                    ->where('classroom_id', $classIds[$sd['cls']])
                    ->where('day_of_week', $dow)
                    ->where('jp_start', $sd['jp_s'])
                    ->first();
                if (! $exists) {
                    $sid = DB::table('subject_schedules')->insertGetId([
                        'semester_id' => $semId,
                        'classroom_id' => $classIds[$sd['cls']],
                        'subject_id' => $subjectIds[$sd['subj']],
                        'teacher_id' => $sd['teacher'],
                        'day_of_week' => $dow,
                        'jp_start' => $sd['jp_s'],
                        'jp_end' => $sd['jp_e'],
                        'start_time' => $sd['st'],
                        'end_time' => $sd['en'],
                        'room' => $sd['room'],
                        'is_active' => true,
                    ]);
                    $firstScheduleId ??= $sid;
                } else {
                    $firstScheduleId ??= $exists->id;
                }
            }
        }

        // 6. Students + Guardians + Consents + Attendance Today
        $studentsSpec = [
            ['nisn' => '0081234501', 'name' => 'Nadia Putri Azzahra', 'cls' => 'XI IPA 2', 'status' => 'HADIR', 'late' => 0, 'pts' => 0, 'g_name' => 'Bapak Agus Pratama', 'g_wa' => '6281234567801'],
            ['nisn' => '0081234502', 'name' => 'Raka Mahendra Pratama', 'cls' => 'XI IPA 2', 'status' => 'TERLAMBAT', 'late' => 14, 'pts' => 15, 'g_name' => 'Ibu Dewi Lestari', 'g_wa' => '6281234567802'],
            ['nisn' => '0081234503', 'name' => 'Dimas Aditya Saputra', 'cls' => 'XI IPA 2', 'status' => 'HADIR', 'late' => 0, 'pts' => 35, 'g_name' => 'Bapak Bambang Wijaya', 'g_wa' => '6281234567803'],
            ['nisn' => '0081234504', 'name' => 'Aulia Rahmadani', 'cls' => 'XI IPA 2', 'status' => 'SAKIT', 'late' => 0, 'pts' => 0, 'g_name' => 'Ibu Sri Wahyuni', 'g_wa' => '6281234567804'],
            ['nisn' => '0081234505', 'name' => 'Fajar Nugroho', 'cls' => 'X IPA 1', 'status' => 'HADIR', 'late' => 0, 'pts' => 5, 'g_name' => 'Bapak Joko Susilo', 'g_wa' => '6281234567805'],
            ['nisn' => '0081234506', 'name' => 'Salsabila Khairunnisa', 'cls' => 'X IPA 1', 'status' => 'HADIR', 'late' => 0, 'pts' => 0, 'g_name' => 'Ibu Ratih Kusuma', 'g_wa' => '6281234567806'],
            ['nisn' => '0081234507', 'name' => 'Bagas Ramadhan', 'cls' => 'XII IPA 1', 'status' => 'TERLAMBAT', 'late' => 22, 'pts' => 45, 'g_name' => 'Bapak Hendro Utomo', 'g_wa' => '6281234567807'],
            ['nisn' => '0081234508', 'name' => 'Keisha Anandita', 'cls' => 'XII IPA 1', 'status' => 'HADIR', 'late' => 0, 'pts' => 0, 'g_name' => 'Ibu Maya Puspita', 'g_wa' => '6281234567808'],
        ];

        $studentIds = [];
        $firstGuardianId = null;
        foreach ($studentsSpec as $idx => $st) {
            $sid = $upsertUser($st['nisn'], $st['name'], ['siswa'], $st['g_wa']);
            $studentIds[$st['nisn']] = $sid;

            DB::table('student_profiles')->upsert([
                'user_id' => $sid,
                'classroom_id' => $classIds[$st['cls']],
                'discipline_points' => $st['pts'],
                'created_at' => $now,
            ], ['user_id'], ['classroom_id', 'discipline_points']);

            $gid = $upsertUser('WALI-'.$st['nisn'], $st['g_name'], ['orang_tua'], $st['g_wa'], false);
            $firstGuardianId ??= $gid;

            DB::table('student_guardians')->upsert([
                'student_id' => $sid,
                'guardian_user_id' => $gid,
                'relation' => 'orang_tua',
                'is_primary' => true,
            ], ['student_id', 'guardian_user_id'], ['relation', 'is_primary']);

            foreach (['BIOMETRIC', 'WA_NOTIFICATION', 'PHOTO_CAPTURE'] as $ctype) {
                $hasConsent = DB::table('consents')
                    ->where('user_id', $sid)
                    ->where('type', $ctype)
                    ->whereNull('revoked_at')
                    ->exists();
                if (! $hasConsent) {
                    DB::table('consents')->insert([
                        'id' => (string) Str::uuid(),
                        'user_id' => $sid,
                        'type' => $ctype,
                        'granted_by' => $gid,
                        'granted_at' => $now->copy()->subDays(10),
                    ]);
                }
            }

            // Today's attendance_days
            $firstIn = in_array($st['status'], ['HADIR', 'TERLAMBAT'], true)
                ? $now->copy()->setTimezone('Asia/Jakarta')->setTime(6, 42 + $st['late'], 10 + $idx)->utc()
                : null;
            DB::table('attendance_days')->upsert([
                'id' => (string) Str::uuid(),
                'user_id' => $sid,
                'classroom_id' => $classIds[$st['cls']],
                'attendance_date' => $today,
                'day_status' => $st['status'],
                'departure_status' => 'NONE',
                'first_in_at' => $firstIn,
                'late_minutes' => $st['late'],
                'updated_at' => $now,
            ], ['user_id', 'attendance_date'], ['day_status', 'first_in_at', 'late_minutes', 'updated_at']);
        }

        // 7. Demo Kiosk Device
        $kioskDevice = DB::table('devices')->where('code', 'KIOSK-GERBANG-01')->first();
        $kioskDeviceId = $kioskDevice ? $kioskDevice->id : (string) Str::uuid();
        if (! $kioskDevice) {
            DB::table('devices')->insert([
                'id' => $kioskDeviceId,
                'code' => 'KIOSK-GERBANG-01',
                'name' => 'Tablet Kiosk Gerbang Utama',
                'location' => 'Gerbang Depan A',
                'secret_encrypted' => Crypt::encryptString('demo-kiosk-hmac-secret-2026'),
                'is_active' => true,
                'last_seen_at' => $now,
                'created_at' => $now,
            ]);
        }

        // 8. Sample Gate Events for today
        foreach (array_slice($studentsSpec, 0, 5) as $idx => $st) {
            if (! in_array($st['status'], ['HADIR', 'TERLAMBAT'], true)) {
                continue;
            }
            $sid = $studentIds[$st['nisn']];
            $exists = DB::table('gate_events')->where('user_id', $sid)->where('attended_on', $today)->exists();
            if (! $exists) {
                DB::table('gate_events')->insert([
                    'id' => (string) Str::uuid(),
                    'client_event_id' => (string) Str::uuid(),
                    'user_id' => $sid,
                    'device_id' => $kioskDeviceId,
                    'direction' => 'IN',
                    'method' => $idx % 3 === 0 ? 'DYNAMIC_QR' : 'FACE_REC',
                    'status' => $st['status'] === 'TERLAMBAT' ? 'LATE' : 'ON_TIME',
                    'similarity' => $idx % 3 === 0 ? null : 0.87,
                    'spoof_score' => $idx % 3 === 0 ? null : 0.04,
                    'attended_on' => $today,
                    'occurred_at' => $now->copy()->setTimezone('Asia/Jakarta')->setTime(6, 40 + $st['late'], 15)->utc(),
                    'received_at' => $now,
                    'synced_offline' => false,
                    'created_at' => $now,
                ]);
            }
        }

        // 9. Sample pending Leave Request, Document Request, Gate Pass, and Magic Link Token for testing Parent Portal!
        $nadiaId = $studentIds['0081234501'];
        $dimasId = $studentIds['0081234503'];
        $auliaId = $studentIds['0081234504'];

        if (! DB::table('leave_requests')->where('student_id', $auliaId)->exists()) {
            DB::table('leave_requests')->insert([
                'id' => (string) Str::uuid(),
                'student_id' => $auliaId,
                'submitted_by' => $auliaId,
                'leave_type' => 'SAKIT',
                'start_date' => $today,
                'end_date' => $today,
                'reason' => 'Demam tinggi, surat keterangan dokter terlampir.',
                'status' => 'PENDING',
                'created_at' => $now,
            ]);
        }

        if (! DB::table('document_requests')->where('title', 'Dispensasi Lomba Olimpiade Fisika Provinsi')->exists()) {
            DB::table('document_requests')->insert([
                'id' => (string) Str::uuid(),
                'type' => 'DISPENSASI',
                'requested_by' => $waliId,
                'subject_user_id' => $nadiaId,
                'title' => 'Dispensasi Lomba Olimpiade Fisika Provinsi',
                'payload' => json_encode(['description' => 'Mewakili sekolah dalam OSN Fisika Tingkat Provinsi', 'effective_date' => $today]),
                'status' => 'PENDING',
                'created_at' => $now,
            ]);
        }

        if (! DB::table('gate_passes')->where('student_id', $nadiaId)->exists()) {
            DB::table('gate_passes')->insert([
                'id' => (string) Str::uuid(),
                'student_id' => $nadiaId,
                'issued_by' => $piketId,
                'reason' => 'Kontrol kesehatan gigi di Puskesmas Kecamatan',
                'token_hash' => hash('sha256', 'DEMO-GATE-PASS-NADIA-2026'),
                'valid_from' => $now->copy()->subMinutes(15),
                'valid_until' => $now->copy()->addHours(2),
                'status' => 'ACTIVE',
                'created_at' => $now,
            ]);
        }

        // Demo Magic Link token for Parent Portal O1-O4 testing: /portal/masuk?token=demo-parent-magic-link-nadia-2026
        $demoTokenHash = hash('sha256', 'demo-parent-magic-link-nadia-2026');
        if (! DB::table('magic_link_tokens')->where('token_hash', $demoTokenHash)->exists()) {
            DB::table('magic_link_tokens')->insert([
                'id' => (string) Str::uuid(),
                'user_id' => $firstGuardianId,
                'student_id' => $nadiaId,
                'token_hash' => $demoTokenHash,
                'purpose' => 'PARENT_VIEW',
                'expires_at' => $now->copy()->addHours(24),
                'created_at' => $now,
            ]);
        }
    }
}
