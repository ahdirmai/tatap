<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use InvalidArgumentException;

/**
 * F-02 Dapodik CSV/JSON batch importer with flexible Indonesian/English headers,
 * SKIP/UPDATE/REVIEW duplicate handling, per-row error reporting, and audit trail.
 *
 * Contract: 03 §2 (import_batches), 10 §3.2.1 G, DATA-02/03/04.
 */
class DapodikImportService
{
    /** @var array<string, string> */
    private const ENTITY_ALIASES = [
        'SISWA' => 'SISWA',
        'STUDENTS' => 'SISWA',
        'STUDENT' => 'SISWA',
        'GURU' => 'GURU',
        'TEACHERS' => 'GURU',
        'TEACHER' => 'GURU',
        'STAF' => 'GURU',
        'ROMBEL' => 'ROMBEL',
        'CLASSROOMS' => 'ROMBEL',
        'CLASSROOM' => 'ROMBEL',
        'KELAS' => 'ROMBEL',
        'MAPEL' => 'MAPEL',
        'SUBJECTS' => 'MAPEL',
        'SUBJECT' => 'MAPEL',
        'JADWAL' => 'JADWAL',
        'SCHEDULES' => 'JADWAL',
        'SCHEDULE' => 'JADWAL',
    ];

    /** @var array<string, string> */
    private const ROLE_ALIASES = [
        'wali_kelas' => 'wali_kelas',
        'wali kelas' => 'wali_kelas',
        'walikelas' => 'wali_kelas',
        'guru_mapel' => 'guru_mapel',
        'guru mapel' => 'guru_mapel',
        'guru mata pelajaran' => 'guru_mapel',
        'guru' => 'guru_mapel',
        'guru_piket' => 'guru_piket',
        'guru piket' => 'guru_piket',
        'piket' => 'guru_piket',
        'guru_bk' => 'guru_bk',
        'guru bk' => 'guru_bk',
        'bk' => 'guru_bk',
        'kepala_sekolah' => 'kepala_sekolah',
        'kepala sekolah' => 'kepala_sekolah',
        'kepsek' => 'kepala_sekolah',
        'operator_tu' => 'operator_tu',
        'operator tu' => 'operator_tu',
        'tu' => 'operator_tu',
        'satpam' => 'satpam',
    ];

    /** @var array<string, int> */
    private const DAY_MAP = [
        '1' => 1, 'senin' => 1, 'monday' => 1,
        '2' => 2, 'selasa' => 2, 'tuesday' => 2,
        '3' => 3, 'rabu' => 3, 'wednesday' => 3,
        '4' => 4, 'kamis' => 4, 'thursday' => 4,
        '5' => 5, 'jumat' => 5, "jum'at" => 5, 'friday' => 5,
        '6' => 6, 'sabtu' => 6, 'saturday' => 6,
    ];

    public function normalizeEntity(string $entity): ?string
    {
        return self::ENTITY_ALIASES[strtoupper(trim($entity))] ?? null;
    }

    /**
     * Parse CSV uploaded file into associative row records with 1-based line numbers.
     *
     * @return list<array{row_number: int, data: array<string, string>}>
     */
    public function parseCsvFile(UploadedFile $file): array
    {
        $content = file_get_contents($file->getRealPath() ?: $file->getPathname());
        if ($content === false) {
            throw new InvalidArgumentException('File CSV tidak dapat dibaca.');
        }

        return $this->parseCsvString($content);
    }

    /**
     * @return list<array{row_number: int, data: array<string, string>}>
     */
    public function parseCsvString(string $content): array
    {
        // Strip UTF-8 BOM if present.
        if (str_starts_with($content, "\xEF\xBB\xBF")) {
            $content = substr($content, 3);
        }

        $content = str_replace(["\r\n", "\r"], "\n", $content);
        $lines = explode("\n", $content);

        $headerLineIndex = null;
        foreach ($lines as $idx => $line) {
            if (trim($line) !== '') {
                $headerLineIndex = $idx;
                break;
            }
        }

        if ($headerLineIndex === null) {
            return [];
        }

        $headerLine = $lines[$headerLineIndex];
        $delimiter = $this->detectDelimiter($headerLine);
        $rawHeaders = str_getcsv($headerLine, $delimiter, '"', '\\');
        $headers = array_map(fn ($h): string => $this->normalizeHeader((string) $h), $rawHeaders);

        $parsed = [];
        $lineCount = count($lines);
        for ($i = $headerLineIndex + 1; $i < $lineCount; $i++) {
            $line = $lines[$i];
            if (trim($line) === '') {
                continue;
            }
            $cells = str_getcsv($line, $delimiter, '"', '\\');
            $assoc = [];
            foreach ($headers as $colIdx => $headerKey) {
                if ($headerKey === '') {
                    continue;
                }
                $assoc[$headerKey] = isset($cells[$colIdx]) ? trim((string) $cells[$colIdx]) : '';
            }
            $parsed[] = [
                'row_number' => $i + 1, // CSV line number (1 = header, 2+ = data)
                'data' => $assoc,
            ];
        }

        return $parsed;
    }

    /**
     * Normalize JSON rows[] array into the same row structure.
     *
     * @param  list<array<string, mixed>>  $rows
     * @return list<array{row_number: int, data: array<string, string>}>
     */
    public function normalizeJsonRows(array $rows): array
    {
        $parsed = [];
        foreach (array_values($rows) as $idx => $row) {
            if (! is_array($row)) {
                continue;
            }
            $assoc = [];
            foreach ($row as $k => $v) {
                $normKey = $this->normalizeHeader((string) $k);
                if ($normKey === '') {
                    continue;
                }
                if (is_array($v)) {
                    $assoc[$normKey] = implode(',', array_map(static fn ($item): string => trim((string) $item), $v));
                } elseif (is_bool($v)) {
                    $assoc[$normKey] = $v ? 'true' : 'false';
                } elseif ($v === null) {
                    $assoc[$normKey] = '';
                } else {
                    $assoc[$normKey] = trim((string) $v);
                }
            }
            $parsed[] = [
                'row_number' => $idx + 1,
                'data' => $assoc,
            ];
        }

        return $parsed;
    }

    /**
     * Execute or dry-run a Dapodik import batch.
     *
     * @param  list<array{row_number: int, data: array<string, string>}>  $rows
     * @param  array<string, mixed>  $options
     * @return array<string, mixed>
     */
    public function import(
        string $entity,
        string $policy,
        array $rows,
        User $actor,
        bool $dryRun = false,
        array $options = [],
        ?Request $request = null,
    ): array {
        $result = match ($entity) {
            'SISWA' => $this->importStudents($policy, $rows, $dryRun, $options),
            'GURU' => $this->importTeachers($policy, $rows, $dryRun),
            'ROMBEL' => $this->importClassrooms($policy, $rows, $dryRun, $options),
            'MAPEL' => $this->importSubjects($policy, $rows, $dryRun),
            'JADWAL' => $this->importSchedules($policy, $rows, $dryRun, $options),
            default => throw new InvalidArgumentException("Entitas impor tidak didukung: {$entity}"),
        };

        $batchId = null;
        $createdAt = now();
        $completedAt = now();

        if (! $dryRun) {
            $batchId = (string) Str::uuid();

            DB::table('import_batches')->insert([
                'id' => $batchId,
                'entity' => $entity,
                'status' => 'COMPLETED',
                'policy' => $policy,
                'total_rows' => $result['total_rows'],
                'processed_rows' => $result['processed_rows'],
                'error_rows' => $result['error_rows'],
                'errors' => json_encode($result['errors'], JSON_UNESCAPED_UNICODE),
                'created_by' => $actor->id,
                'created_at' => $createdAt,
                'completed_at' => $completedAt,
            ]);

            AuditLogger::record(
                $actor->id,
                'master.import.completed',
                'import_batch',
                $batchId,
                null,
                [
                    'entity' => $entity,
                    'policy' => $policy,
                    'total_rows' => $result['total_rows'],
                    'processed_rows' => $result['processed_rows'],
                    'created_rows' => $result['created_rows'],
                    'updated_rows' => $result['updated_rows'],
                    'skipped_rows' => $result['skipped_rows'],
                    'error_rows' => $result['error_rows'],
                    'review_candidates_count' => count($result['review_candidates']),
                ],
                $request,
            );
        }

        return [
            'id' => $batchId,
            'dry_run' => $dryRun,
            'entity' => $entity,
            'status' => $dryRun ? 'PREVIEW' : 'COMPLETED',
            'policy' => $policy,
            'total_rows' => $result['total_rows'],
            'processed_rows' => $result['processed_rows'],
            'created_rows' => $result['created_rows'],
            'updated_rows' => $result['updated_rows'],
            'skipped_rows' => $result['skipped_rows'],
            'error_rows' => $result['error_rows'],
            'errors' => $result['errors'],
            'review_candidates' => $result['review_candidates'],
            'preview_rows' => $dryRun ? array_slice($result['preview_rows'], 0, 10) : [],
            'created_at' => $createdAt->toIso8601String(),
            'completed_at' => $dryRun ? null : $completedAt->toIso8601String(),
        ];
    }

    // =========================================================================
    // Entity Importers
    // =========================================================================

    /**
     * @param  list<array{row_number: int, data: array<string, string>}>  $rows
     * @param  array<string, mixed>  $options
     * @return array<string, mixed>
     */
    private function importStudents(string $policy, array $rows, bool $dryRun, array $options): array
    {
        $studentRoleId = (int) DB::table('roles')->where('name', 'siswa')->value('id');
        $guardianRoleId = (int) DB::table('roles')->where('name', 'orang_tua')->value('id');

        // Preload classrooms map (lowercase name => id, preferring active academic year or options.academic_year_id).
        $classroomQuery = DB::table('classrooms as c')
            ->join('academic_years as ay', 'ay.id', '=', 'c.academic_year_id')
            ->orderByDesc('ay.is_active')
            ->orderByDesc('ay.starts_on');
        if (! empty($options['academic_year_id']) && is_numeric($options['academic_year_id'])) {
            $classroomQuery->where('c.academic_year_id', (int) $options['academic_year_id']);
        }
        $classroomsByName = [];
        foreach ($classroomQuery->get(['c.id', 'c.name']) as $c) {
            $key = $this->normalizeKey($c->name);
            if (! isset($classroomsByName[$key])) {
                $classroomsByName[$key] = (int) $c->id;
            }
        }

        // Preload existing users by identity_number.
        $existingUsers = [];
        foreach (DB::table('users')->whereNull('deleted_at')->get(['id', 'identity_number', 'full_name', 'phone_wa']) as $u) {
            $existingUsers[$u->identity_number] = $u;
        }

        // Preload existing students for potential duplicate detection (normalized full_name + classroom or phone).
        $existingStudentsByName = [];
        $existingStudentsByPhone = [];
        $existingStudentRows = DB::table('users as u')
            ->join('user_roles as ur', 'ur.user_id', '=', 'u.id')
            ->join('roles as r', 'r.id', '=', 'ur.role_id')
            ->leftJoin('student_profiles as sp', 'sp.user_id', '=', 'u.id')
            ->where('r.name', 'siswa')
            ->where('u.is_active', true)
            ->whereNull('u.deleted_at')
            ->get(['u.id', 'u.identity_number', 'u.full_name', 'u.phone_wa', 'sp.classroom_id']);

        foreach ($existingStudentRows as $st) {
            $normName = $this->normalizeName($st->full_name);
            if ($normName !== '') {
                $existingStudentsByName[$normName][] = [
                    'id' => $st->id,
                    'identity_number' => $st->identity_number,
                    'classroom_id' => $st->classroom_id !== null ? (int) $st->classroom_id : null,
                    'phone_wa' => $this->normalizePhone((string) ($st->phone_wa ?? '')),
                ];
            }
            $normPhone = $this->normalizePhone((string) ($st->phone_wa ?? ''));
            if ($normPhone !== '') {
                $existingStudentsByPhone[$normPhone][] = [
                    'id' => $st->id,
                    'identity_number' => $st->identity_number,
                    'full_name' => $st->full_name,
                ];
            }
        }

        $errors = [];
        $reviewCandidates = [];
        $previewRows = [];
        $operations = [];
        $skipped = 0;
        $created = 0;
        $updated = 0;
        $seenIdentitiesInBatch = [];

        foreach ($rows as $entry) {
            $rowNum = $entry['row_number'];
            $d = $entry['data'];

            $identity = $this->pick($d, ['nisn', 'identity_number', 'nipd', 'no_induk', 'nomor_induk', 'id_siswa']);
            $fullName = $this->pick($d, ['nama', 'nama_lengkap', 'nama_siswa', 'full_name', 'name']);
            $classroomName = $this->pick($d, ['rombel', 'kelas', 'nama_rombel', 'rombel_saat_ini', 'classroom', 'classroom_name']);
            $phoneRaw = $this->pick($d, ['no_wa', 'wa', 'no_hp', 'hp', 'telepon', 'phone', 'phone_wa', 'whatsapp']);
            $guardianName = $this->pick($d, ['nama_wali', 'nama_ortu', 'nama_orang_tua', 'nama_ayah', 'nama_ibu', 'guardian_name', 'wali']);
            $guardianPhoneRaw = $this->pick($d, ['wa_wali', 'no_wa_wali', 'hp_wali', 'no_hp_wali', 'telepon_wali', 'guardian_phone', 'phone_wali']);
            $guardianRelation = $this->pick($d, ['hubungan_wali', 'relasi', 'relation']) ?: 'wali';
            $password = $this->pick($d, ['password', 'kata_sandi']);

            $phone = $phoneRaw !== '' ? $this->normalizePhone($phoneRaw) : null;
            $guardianPhone = $guardianPhoneRaw !== '' ? $this->normalizePhone($guardianPhoneRaw) : null;

            $previewRows[] = [
                'row' => $rowNum,
                'identity_number' => $identity,
                'full_name' => $fullName,
                'classroom' => $classroomName,
                'phone_wa' => $phone,
                'guardian_name' => $guardianName,
                'guardian_phone' => $guardianPhone,
            ];

            if ($identity === '') {
                $errors[] = $this->makeError($rowNum, 'identity_number', 'REQUIRED_FIELD', '', 'NISN / nomor identitas wajib diisi.');

                continue;
            }
            if (mb_strlen($identity) > 30) {
                $errors[] = $this->makeError($rowNum, 'identity_number', 'MAX_LENGTH', substr($identity, 0, 30), 'Nomor identitas melebihi 30 karakter.');

                continue;
            }
            if ($fullName === '') {
                $errors[] = $this->makeError($rowNum, 'full_name', 'REQUIRED_FIELD', $identity, 'Nama lengkap siswa wajib diisi.');

                continue;
            }
            if (mb_strlen($fullName) > 120) {
                $errors[] = $this->makeError($rowNum, 'full_name', 'MAX_LENGTH', $identity, 'Nama lengkap melebihi 120 karakter.');

                continue;
            }

            $classroomId = null;
            if ($classroomName !== '') {
                $cKey = $this->normalizeKey($classroomName);
                if (! isset($classroomsByName[$cKey])) {
                    $errors[] = $this->makeError($rowNum, 'classroom', 'UNKNOWN_CLASSROOM', $identity, "Rombel tidak ditemukan: {$classroomName}");

                    continue;
                }
                $classroomId = $classroomsByName[$cKey];
            }

            // Duplicate inside the same uploaded batch.
            if (isset($seenIdentitiesInBatch[$identity])) {
                if ($policy === 'SKIP') {
                    $skipped++;

                    continue;
                }
                if ($policy === 'REVIEW') {
                    $errors[] = $this->makeError($rowNum, 'identity_number', 'DUPLICATE_IN_BATCH', $identity, 'Duplikat NISN di dalam berkas impor memerlukan tinjauan.');
                    $reviewCandidates[] = [
                        'row' => $rowNum,
                        'match_type' => 'EXACT_IDENTITY',
                        'identity_number' => $identity,
                        'reason' => 'Duplikat NISN di dalam file yang sama',
                    ];

                    continue;
                }
                // UPDATE inside same batch: overwrite earlier queued operation's fields
            }

            $existing = $existingUsers[$identity] ?? null;

            if ($existing !== null) {
                if ($policy === 'SKIP') {
                    $skipped++;
                    $seenIdentitiesInBatch[$identity] = true;

                    continue;
                }
                if ($policy === 'REVIEW') {
                    $errors[] = $this->makeError($rowNum, 'identity_number', 'EXACT_DUPLICATE_REVIEW', $identity, 'NISN sudah terdaftar; tinjau manual atau gunakan kebijakan SKIP/UPDATE.');
                    $reviewCandidates[] = [
                        'row' => $rowNum,
                        'match_type' => 'EXACT_IDENTITY',
                        'identity_number' => $identity,
                        'existing_user_id' => $existing->id,
                        'reason' => 'NISN sama dengan data yang sudah ada',
                    ];
                    $seenIdentitiesInBatch[$identity] = true;

                    continue;
                }

                // UPDATE policy
                $operations[] = [
                    'mode' => 'update',
                    'user_id' => $existing->id,
                    'identity_number' => $identity,
                    'full_name' => $fullName,
                    'phone_wa' => $phone,
                    'classroom_id' => $classroomId,
                    'has_classroom' => $classroomName !== '',
                    'guardian_name' => $guardianName,
                    'guardian_phone' => $guardianPhone,
                    'guardian_relation' => $guardianRelation,
                    'password' => $password,
                ];
                $updated++;
                $seenIdentitiesInBatch[$identity] = true;

                continue;
            }

            // New unique identity_number: check potential duplicates (same normalized full_name + classroom/phone, or same phone_wa).
            $normName = $this->normalizeName($fullName);
            $matchedPotential = null;
            $matchReason = null;

            foreach ($existingStudentsByName[$normName] ?? [] as $cand) {
                if ($cand['identity_number'] === $identity) {
                    continue;
                }
                $sameClass = $classroomId !== null && $cand['classroom_id'] === $classroomId;
                $samePhone = $phone !== null && $phone !== '' && $cand['phone_wa'] === $phone;
                if ($sameClass || $samePhone) {
                    $matchedPotential = $cand;
                    $matchReason = $sameClass && $samePhone
                        ? 'Nama, rombel, dan nomor WA sama dengan NISN berbeda'
                        : ($sameClass ? 'Nama dan rombel sama dengan NISN berbeda' : 'Nama dan nomor WA sama dengan NISN berbeda');
                    break;
                }
            }

            if ($matchedPotential === null && $phone !== null && $phone !== '') {
                foreach ($existingStudentsByPhone[$phone] ?? [] as $cand) {
                    if ($cand['identity_number'] !== $identity) {
                        $matchedPotential = $cand;
                        $matchReason = 'Nomor WA sama dengan siswa lain ber-NISN berbeda';
                        break;
                    }
                }
            }

            $newId = (string) Str::uuid();
            if ($matchedPotential !== null) {
                $reviewCandidates[] = [
                    'row' => $rowNum,
                    'match_type' => 'POTENTIAL_DUPLICATE',
                    'identity_number' => $identity,
                    'imported_user_id' => $dryRun ? null : $newId,
                    'existing_user_id' => $matchedPotential['id'],
                    'reason' => $matchReason,
                ];
            }

            $operations[] = [
                'mode' => 'create',
                'user_id' => $newId,
                'identity_number' => $identity,
                'full_name' => $fullName,
                'phone_wa' => $phone,
                'classroom_id' => $classroomId,
                'has_classroom' => $classroomName !== '',
                'guardian_name' => $guardianName,
                'guardian_phone' => $guardianPhone,
                'guardian_relation' => $guardianRelation,
                'password' => $password,
            ];
            $created++;
            $seenIdentitiesInBatch[$identity] = true;

            // Update in-memory maps so subsequent rows in the same file detect duplicates too.
            $existingUsers[$identity] = (object) ['id' => $newId, 'identity_number' => $identity, 'full_name' => $fullName, 'phone_wa' => $phone];
            $existingStudentsByName[$normName][] = [
                'id' => $newId,
                'identity_number' => $identity,
                'classroom_id' => $classroomId,
                'phone_wa' => $phone ?? '',
            ];
            if ($phone !== null && $phone !== '') {
                $existingStudentsByPhone[$phone][] = [
                    'id' => $newId,
                    'identity_number' => $identity,
                    'full_name' => $fullName,
                ];
            }
        }

        if (! $dryRun && $operations !== []) {
            DB::transaction(function () use ($operations, $studentRoleId, $guardianRoleId): void {
                $now = now();
                foreach ($operations as $op) {
                    if ($op['mode'] === 'create') {
                        DB::table('users')->insert([
                            'id' => $op['user_id'],
                            'identity_number' => $op['identity_number'],
                            'full_name' => $op['full_name'],
                            'phone_wa' => $op['phone_wa'],
                            'password_hash' => $op['password'] !== '' ? Hash::make($op['password']) : null,
                            'is_active' => true,
                            'created_at' => $now,
                            'updated_at' => $now,
                        ]);

                        DB::table('user_roles')->insert([
                            'user_id' => $op['user_id'],
                            'role_id' => $studentRoleId,
                            'assigned_at' => $now,
                        ]);

                        DB::table('student_profiles')->insert([
                            'user_id' => $op['user_id'],
                            'classroom_id' => $op['classroom_id'],
                            'discipline_points' => 0,
                            'created_at' => $now,
                        ]);
                    } else {
                        $updates = [
                            'full_name' => $op['full_name'],
                            'updated_at' => $now,
                        ];
                        if ($op['phone_wa'] !== null) {
                            $updates['phone_wa'] = $op['phone_wa'];
                        }
                        if ($op['password'] !== '') {
                            $updates['password_hash'] = Hash::make($op['password']);
                        }
                        DB::table('users')->where('id', $op['user_id'])->update($updates);

                        if ($op['has_classroom']) {
                            DB::table('student_profiles')->updateOrInsert(
                                ['user_id' => $op['user_id']],
                                ['classroom_id' => $op['classroom_id']],
                            );
                        }
                    }

                    // Link/create guardian if guardian phone provided.
                    if ($op['guardian_phone'] !== null && $op['guardian_phone'] !== '') {
                        $guardianId = DB::table('users')->where('identity_number', $op['guardian_phone'])->value('id');
                        if ($guardianId === null) {
                            $guardianId = (string) Str::uuid();
                            DB::table('users')->insert([
                                'id' => $guardianId,
                                'identity_number' => $op['guardian_phone'],
                                'full_name' => $op['guardian_name'] !== '' ? $op['guardian_name'] : 'Wali '.$op['full_name'],
                                'phone_wa' => $op['guardian_phone'],
                                'password_hash' => null,
                                'is_active' => true,
                                'created_at' => $now,
                                'updated_at' => $now,
                            ]);
                            DB::table('user_roles')->insert([
                                'user_id' => $guardianId,
                                'role_id' => $guardianRoleId,
                                'assigned_at' => $now,
                            ]);
                        }
                        DB::table('student_guardians')->updateOrInsert(
                            ['student_id' => $op['user_id'], 'guardian_user_id' => $guardianId],
                            [
                                'relation' => mb_substr($op['guardian_relation'], 0, 20),
                                'is_primary' => true,
                            ],
                        );
                    }
                }
            });
        }

        return [
            'total_rows' => count($rows),
            'processed_rows' => $created + $updated,
            'created_rows' => $created,
            'updated_rows' => $updated,
            'skipped_rows' => $skipped,
            'error_rows' => count($errors),
            'errors' => $errors,
            'review_candidates' => $reviewCandidates,
            'preview_rows' => $previewRows,
        ];
    }

    /**
     * @param  list<array{row_number: int, data: array<string, string>}>  $rows
     * @return array<string, mixed>
     */
    private function importTeachers(string $policy, array $rows, bool $dryRun): array
    {
        $roleIds = DB::table('roles')->pluck('id', 'name');
        $existingUsers = [];
        foreach (DB::table('users')->whereNull('deleted_at')->get(['id', 'identity_number', 'full_name', 'phone_wa']) as $u) {
            $existingUsers[$u->identity_number] = $u;
        }

        $errors = [];
        $reviewCandidates = [];
        $previewRows = [];
        $operations = [];
        $skipped = 0;
        $created = 0;
        $updated = 0;

        foreach ($rows as $entry) {
            $rowNum = $entry['row_number'];
            $d = $entry['data'];

            $identity = $this->pick($d, ['nip', 'nuptk', 'identity_number', 'username', 'nik']);
            $fullName = $this->pick($d, ['nama', 'nama_lengkap', 'nama_guru', 'full_name', 'name']);
            $phoneRaw = $this->pick($d, ['no_wa', 'wa', 'no_hp', 'hp', 'telepon', 'phone', 'phone_wa']);
            $rolesRaw = $this->pick($d, ['peran', 'role', 'roles', 'jabatan', 'tugas']);
            $password = $this->pick($d, ['password', 'kata_sandi']);

            $phone = $phoneRaw !== '' ? $this->normalizePhone($phoneRaw) : null;
            $roles = $this->parseStaffRoles($rolesRaw);

            $previewRows[] = [
                'row' => $rowNum,
                'identity_number' => $identity,
                'full_name' => $fullName,
                'phone_wa' => $phone,
                'roles' => $roles,
            ];

            if ($identity === '') {
                $errors[] = $this->makeError($rowNum, 'identity_number', 'REQUIRED_FIELD', '', 'NIP / NUPTK wajib diisi.');

                continue;
            }
            if ($fullName === '') {
                $errors[] = $this->makeError($rowNum, 'full_name', 'REQUIRED_FIELD', $identity, 'Nama lengkap guru wajib diisi.');

                continue;
            }
            if ($roles === null) {
                $errors[] = $this->makeError($rowNum, 'roles', 'INVALID_ROLE', $identity, "Peran staf tidak valid: {$rolesRaw}");

                continue;
            }

            $existing = $existingUsers[$identity] ?? null;
            if ($existing !== null) {
                if ($policy === 'SKIP') {
                    $skipped++;

                    continue;
                }
                if ($policy === 'REVIEW') {
                    $errors[] = $this->makeError($rowNum, 'identity_number', 'EXACT_DUPLICATE_REVIEW', $identity, 'NIP sudah terdaftar; tinjau manual atau gunakan SKIP/UPDATE.');
                    $reviewCandidates[] = [
                        'row' => $rowNum,
                        'match_type' => 'EXACT_IDENTITY',
                        'identity_number' => $identity,
                        'existing_user_id' => $existing->id,
                        'reason' => 'NIP sama dengan data yang sudah ada',
                    ];

                    continue;
                }

                $operations[] = [
                    'mode' => 'update',
                    'user_id' => $existing->id,
                    'identity_number' => $identity,
                    'full_name' => $fullName,
                    'phone_wa' => $phone,
                    'roles' => $roles,
                    'password' => $password,
                ];
                $updated++;

                continue;
            }

            $newId = (string) Str::uuid();
            $operations[] = [
                'mode' => 'create',
                'user_id' => $newId,
                'identity_number' => $identity,
                'full_name' => $fullName,
                'phone_wa' => $phone,
                'roles' => $roles,
                'password' => $password,
            ];
            $existingUsers[$identity] = (object) ['id' => $newId, 'identity_number' => $identity, 'full_name' => $fullName, 'phone_wa' => $phone];
            $created++;
        }

        if (! $dryRun && $operations !== []) {
            DB::transaction(function () use ($operations, $roleIds): void {
                $now = now();
                foreach ($operations as $op) {
                    if ($op['mode'] === 'create') {
                        DB::table('users')->insert([
                            'id' => $op['user_id'],
                            'identity_number' => $op['identity_number'],
                            'full_name' => $op['full_name'],
                            'phone_wa' => $op['phone_wa'],
                            'password_hash' => Hash::make($op['password'] !== '' ? $op['password'] : Str::random(24)),
                            'is_active' => true,
                            'created_at' => $now,
                            'updated_at' => $now,
                        ]);
                    } else {
                        $updates = ['full_name' => $op['full_name'], 'updated_at' => $now];
                        if ($op['phone_wa'] !== null) {
                            $updates['phone_wa'] = $op['phone_wa'];
                        }
                        if ($op['password'] !== '') {
                            $updates['password_hash'] = Hash::make($op['password']);
                        }
                        DB::table('users')->where('id', $op['user_id'])->update($updates);
                    }

                    foreach ($op['roles'] as $roleName) {
                        DB::table('user_roles')->insertOrIgnore([
                            'user_id' => $op['user_id'],
                            'role_id' => (int) $roleIds[$roleName],
                            'assigned_at' => $now,
                        ]);
                    }
                }
            });
        }

        return [
            'total_rows' => count($rows),
            'processed_rows' => $created + $updated,
            'created_rows' => $created,
            'updated_rows' => $updated,
            'skipped_rows' => $skipped,
            'error_rows' => count($errors),
            'errors' => $errors,
            'review_candidates' => $reviewCandidates,
            'preview_rows' => $previewRows,
        ];
    }

    /**
     * @param  list<array{row_number: int, data: array<string, string>}>  $rows
     * @param  array<string, mixed>  $options
     * @return array<string, mixed>
     */
    private function importClassrooms(string $policy, array $rows, bool $dryRun, array $options): array
    {
        $yearsByName = [];
        $defaultYearId = ! empty($options['academic_year_id']) ? (int) $options['academic_year_id'] : null;
        foreach (DB::table('academic_years')->orderByDesc('is_active')->orderByDesc('starts_on')->get() as $ay) {
            $yearsByName[$this->normalizeKey($ay->name)] = (int) $ay->id;
            if ($defaultYearId === null) {
                $defaultYearId = (int) $ay->id;
            }
        }

        $usersByIdentity = DB::table('users')->whereNull('deleted_at')->pluck('id', 'identity_number')->all();
        $existingClassrooms = [];
        foreach (DB::table('classrooms')->get() as $c) {
            $existingClassrooms[$c->academic_year_id.'|'.$this->normalizeKey($c->name)] = $c;
        }

        $errors = [];
        $reviewCandidates = [];
        $previewRows = [];
        $operations = [];
        $skipped = 0;
        $created = 0;
        $updated = 0;

        foreach ($rows as $entry) {
            $rowNum = $entry['row_number'];
            $d = $entry['data'];

            $name = $this->pick($d, ['nama', 'rombel', 'nama_rombel', 'kelas', 'name']);
            $gradeLevel = $this->pick($d, ['tingkat', 'grade_level', 'tingkat_pendidikan']);
            $yearName = $this->pick($d, ['tahun_ajaran', 'academic_year', 'tapel']);
            $homeroomIdentity = $this->pick($d, ['nip_wali', 'wali_kelas', 'homeroom_teacher_identity', 'homeroom_teacher']);

            if ($gradeLevel === '' && $name !== '') {
                if (preg_match('/^(XII|XI|X|\d{1,2})\b/i', $name, $m)) {
                    $gradeLevel = strtoupper($m[1]);
                }
            }

            $previewRows[] = ['row' => $rowNum, 'name' => $name, 'grade_level' => $gradeLevel, 'academic_year' => $yearName];

            if ($name === '') {
                $errors[] = $this->makeError($rowNum, 'name', 'REQUIRED_FIELD', '', 'Nama rombel wajib diisi.');

                continue;
            }
            if ($gradeLevel === '') {
                $errors[] = $this->makeError($rowNum, 'grade_level', 'REQUIRED_FIELD', $name, 'Tingkat rombel wajib diisi.');

                continue;
            }

            $yearId = $yearName !== '' ? ($yearsByName[$this->normalizeKey($yearName)] ?? null) : $defaultYearId;
            if ($yearId === null) {
                $errors[] = $this->makeError($rowNum, 'academic_year', 'UNKNOWN_ACADEMIC_YEAR', $name, 'Tahun ajaran tidak ditemukan.');

                continue;
            }

            $homeroomId = null;
            if ($homeroomIdentity !== '') {
                $homeroomId = $usersByIdentity[$homeroomIdentity] ?? null;
                if ($homeroomId === null) {
                    $errors[] = $this->makeError($rowNum, 'homeroom_teacher', 'UNKNOWN_TEACHER', $name, "Wali kelas tidak ditemukan: {$homeroomIdentity}");

                    continue;
                }
            }

            $key = $yearId.'|'.$this->normalizeKey($name);
            if (isset($existingClassrooms[$key])) {
                if ($policy === 'SKIP') {
                    $skipped++;

                    continue;
                }
                if ($policy === 'REVIEW') {
                    $errors[] = $this->makeError($rowNum, 'name', 'EXACT_DUPLICATE_REVIEW', $name, 'Rombel sudah ada pada tahun ajaran ini.');
                    $reviewCandidates[] = ['row' => $rowNum, 'match_type' => 'EXACT_CLASSROOM', 'name' => $name];

                    continue;
                }
                $operations[] = [
                    'mode' => 'update',
                    'id' => (int) $existingClassrooms[$key]->id,
                    'grade_level' => $gradeLevel,
                    'homeroom_teacher_id' => $homeroomId,
                ];
                $updated++;

                continue;
            }

            $operations[] = [
                'mode' => 'create',
                'academic_year_id' => $yearId,
                'grade_level' => $gradeLevel,
                'name' => $name,
                'homeroom_teacher_id' => $homeroomId,
            ];
            $existingClassrooms[$key] = (object) ['id' => 0, 'name' => $name];
            $created++;
        }

        if (! $dryRun && $operations !== []) {
            DB::transaction(function () use ($operations): void {
                foreach ($operations as $op) {
                    if ($op['mode'] === 'create') {
                        DB::table('classrooms')->insert([
                            'academic_year_id' => $op['academic_year_id'],
                            'grade_level' => $op['grade_level'],
                            'name' => $op['name'],
                            'homeroom_teacher_id' => $op['homeroom_teacher_id'],
                        ]);
                    } else {
                        DB::table('classrooms')->where('id', $op['id'])->update([
                            'grade_level' => $op['grade_level'],
                            'homeroom_teacher_id' => $op['homeroom_teacher_id'],
                        ]);
                    }
                }
            });
        }

        return [
            'total_rows' => count($rows),
            'processed_rows' => $created + $updated,
            'created_rows' => $created,
            'updated_rows' => $updated,
            'skipped_rows' => $skipped,
            'error_rows' => count($errors),
            'errors' => $errors,
            'review_candidates' => $reviewCandidates,
            'preview_rows' => $previewRows,
        ];
    }

    /**
     * @param  list<array{row_number: int, data: array<string, string>}>  $rows
     * @return array<string, mixed>
     */
    private function importSubjects(string $policy, array $rows, bool $dryRun): array
    {
        $existingByCode = DB::table('subjects')->pluck('id', 'code')->all();

        $errors = [];
        $reviewCandidates = [];
        $previewRows = [];
        $operations = [];
        $skipped = 0;
        $created = 0;
        $updated = 0;

        foreach ($rows as $entry) {
            $rowNum = $entry['row_number'];
            $d = $entry['data'];

            $code = strtoupper($this->pick($d, ['kode_mapel', 'kode', 'code', 'subject_code']));
            $name = $this->pick($d, ['nama_mapel', 'mapel', 'nama', 'name', 'subject_name']);

            $previewRows[] = ['row' => $rowNum, 'code' => $code, 'name' => $name];

            if ($code === '') {
                $errors[] = $this->makeError($rowNum, 'code', 'REQUIRED_FIELD', '', 'Kode mapel wajib diisi.');

                continue;
            }
            if ($name === '') {
                $errors[] = $this->makeError($rowNum, 'name', 'REQUIRED_FIELD', $code, 'Nama mapel wajib diisi.');

                continue;
            }

            if (isset($existingByCode[$code])) {
                if ($policy === 'SKIP') {
                    $skipped++;

                    continue;
                }
                if ($policy === 'REVIEW') {
                    $errors[] = $this->makeError($rowNum, 'code', 'EXACT_DUPLICATE_REVIEW', $code, 'Kode mapel sudah terdaftar.');
                    $reviewCandidates[] = ['row' => $rowNum, 'match_type' => 'EXACT_SUBJECT', 'code' => $code];

                    continue;
                }
                $operations[] = ['mode' => 'update', 'code' => $code, 'name' => $name];
                $updated++;

                continue;
            }

            $operations[] = ['mode' => 'create', 'code' => $code, 'name' => $name];
            $existingByCode[$code] = 0;
            $created++;
        }

        if (! $dryRun && $operations !== []) {
            DB::transaction(function () use ($operations): void {
                foreach ($operations as $op) {
                    if ($op['mode'] === 'create') {
                        DB::table('subjects')->insert(['code' => $op['code'], 'name' => $op['name']]);
                    } else {
                        DB::table('subjects')->where('code', $op['code'])->update(['name' => $op['name']]);
                    }
                }
            });
        }

        return [
            'total_rows' => count($rows),
            'processed_rows' => $created + $updated,
            'created_rows' => $created,
            'updated_rows' => $updated,
            'skipped_rows' => $skipped,
            'error_rows' => count($errors),
            'errors' => $errors,
            'review_candidates' => $reviewCandidates,
            'preview_rows' => $previewRows,
        ];
    }

    /**
     * @param  list<array{row_number: int, data: array<string, string>}>  $rows
     * @param  array<string, mixed>  $options
     * @return array<string, mixed>
     */
    private function importSchedules(string $policy, array $rows, bool $dryRun, array $options): array
    {
        $defaultSemesterId = ! empty($options['semester_id'])
            ? (int) $options['semester_id']
            : (DB::table('semesters')->orderByDesc('is_active')->orderByDesc('starts_on')->value('id'));

        $classroomsByName = [];
        foreach (DB::table('classrooms')->get(['id', 'name']) as $c) {
            $classroomsByName[$this->normalizeKey($c->name)] = (int) $c->id;
        }
        $subjectsByCode = [];
        foreach (DB::table('subjects')->get(['id', 'code', 'name']) as $s) {
            $subjectsByCode[strtoupper($s->code)] = (int) $s->id;
            $subjectsByCode[$this->normalizeKey($s->name)] = (int) $s->id;
        }
        $teachersByIdentity = DB::table('users')->whereNull('deleted_at')->pluck('id', 'identity_number')->all();

        $existingByClassSlot = [];
        foreach (DB::table('subject_schedules')->get() as $ss) {
            $existingByClassSlot["{$ss->semester_id}|{$ss->classroom_id}|{$ss->day_of_week}|{$ss->jp_start}"] = $ss;
        }

        $errors = [];
        $reviewCandidates = [];
        $previewRows = [];
        $operations = [];
        $skipped = 0;
        $created = 0;
        $updated = 0;

        foreach ($rows as $entry) {
            $rowNum = $entry['row_number'];
            $d = $entry['data'];

            $semRaw = $this->pick($d, ['semester_id', 'semester']);
            $classRaw = $this->pick($d, ['rombel', 'kelas', 'classroom', 'classroom_name']);
            $subRaw = $this->pick($d, ['kode_mapel', 'mapel', 'subject_code', 'subject']);
            $teacherRaw = $this->pick($d, ['nip', 'nip_guru', 'guru', 'teacher_identity', 'teacher_id']);
            $dayRaw = $this->pick($d, ['hari', 'day_of_week', 'day']);
            $jpStartRaw = $this->pick($d, ['jp_mulai', 'jp_start', 'jam_ke']);
            $jpEndRaw = $this->pick($d, ['jp_selesai', 'jp_end']) ?: $jpStartRaw;
            $startTime = $this->pick($d, ['jam_mulai', 'waktu_mulai', 'start_time']);
            $endTime = $this->pick($d, ['jam_selesai', 'waktu_selesai', 'end_time']);
            $room = $this->pick($d, ['ruang', 'ruangan', 'room']);

            $previewRows[] = ['row' => $rowNum, 'classroom' => $classRaw, 'subject' => $subRaw, 'teacher' => $teacherRaw, 'day' => $dayRaw, 'jp_start' => $jpStartRaw];

            $semesterId = is_numeric($semRaw) ? (int) $semRaw : ($defaultSemesterId !== null ? (int) $defaultSemesterId : null);
            $classroomId = $classroomsByName[$this->normalizeKey($classRaw)] ?? null;
            $subjectId = $subjectsByCode[strtoupper($subRaw)] ?? $subjectsByCode[$this->normalizeKey($subRaw)] ?? null;
            $teacherId = $teachersByIdentity[$teacherRaw] ?? (Str::isUuid($teacherRaw) ? $teacherRaw : null);
            $dayOfWeek = self::DAY_MAP[strtolower($dayRaw)] ?? null;
            $jpStart = is_numeric($jpStartRaw) ? (int) $jpStartRaw : 0;
            $jpEnd = is_numeric($jpEndRaw) ? (int) $jpEndRaw : 0;

            if ($semesterId === null || $classroomId === null || $subjectId === null || $teacherId === null) {
                $errors[] = $this->makeError($rowNum, 'schedule', 'INVALID_REFERENCE', $classRaw, 'Semester, rombel, mapel, atau guru tidak ditemukan.');

                continue;
            }
            if ($dayOfWeek === null || $jpStart < 1 || $jpStart > 12 || $jpEnd < $jpStart || $jpEnd > 12) {
                $errors[] = $this->makeError($rowNum, 'jp', 'INVALID_SLOT', $classRaw, 'Hari atau rentang JP tidak valid (hari 1–6, JP 1–12).');

                continue;
            }
            if (! preg_match('/^\d{2}:\d{2}(:\d{2})?$/', $startTime) || ! preg_match('/^\d{2}:\d{2}(:\d{2})?$/', $endTime) || $endTime <= $startTime) {
                $errors[] = $this->makeError($rowNum, 'time', 'INVALID_TIME', $classRaw, 'Jam mulai/selesai tidak valid.');

                continue;
            }

            $slotKey = "{$semesterId}|{$classroomId}|{$dayOfWeek}|{$jpStart}";
            if (isset($existingByClassSlot[$slotKey])) {
                if ($policy === 'SKIP') {
                    $skipped++;

                    continue;
                }
                if ($policy === 'REVIEW') {
                    $errors[] = $this->makeError($rowNum, 'slot', 'EXACT_DUPLICATE_REVIEW', $classRaw, 'Slot jadwal sudah terisi.');
                    $reviewCandidates[] = ['row' => $rowNum, 'match_type' => 'EXACT_SCHEDULE', 'classroom' => $classRaw];

                    continue;
                }
                $operations[] = [
                    'mode' => 'update',
                    'id' => (int) $existingByClassSlot[$slotKey]->id,
                    'subject_id' => $subjectId,
                    'teacher_id' => $teacherId,
                    'jp_end' => $jpEnd,
                    'start_time' => $startTime,
                    'end_time' => $endTime,
                    'room' => $room !== '' ? $room : null,
                ];
                $updated++;

                continue;
            }

            $operations[] = [
                'mode' => 'create',
                'semester_id' => $semesterId,
                'classroom_id' => $classroomId,
                'subject_id' => $subjectId,
                'teacher_id' => $teacherId,
                'day_of_week' => $dayOfWeek,
                'jp_start' => $jpStart,
                'jp_end' => $jpEnd,
                'start_time' => $startTime,
                'end_time' => $endTime,
                'room' => $room !== '' ? $room : null,
            ];
            $existingByClassSlot[$slotKey] = (object) ['id' => 0];
            $created++;
        }

        if (! $dryRun && $operations !== []) {
            DB::transaction(function () use ($operations): void {
                foreach ($operations as $op) {
                    if ($op['mode'] === 'create') {
                        DB::table('subject_schedules')->insert([
                            'semester_id' => $op['semester_id'],
                            'classroom_id' => $op['classroom_id'],
                            'subject_id' => $op['subject_id'],
                            'teacher_id' => $op['teacher_id'],
                            'day_of_week' => $op['day_of_week'],
                            'jp_start' => $op['jp_start'],
                            'jp_end' => $op['jp_end'],
                            'start_time' => $op['start_time'],
                            'end_time' => $op['end_time'],
                            'room' => $op['room'],
                            'is_active' => true,
                        ]);
                    } else {
                        DB::table('subject_schedules')->where('id', $op['id'])->update([
                            'subject_id' => $op['subject_id'],
                            'teacher_id' => $op['teacher_id'],
                            'jp_end' => $op['jp_end'],
                            'start_time' => $op['start_time'],
                            'end_time' => $op['end_time'],
                            'room' => $op['room'],
                        ]);
                    }
                }
            });
        }

        return [
            'total_rows' => count($rows),
            'processed_rows' => $created + $updated,
            'created_rows' => $created,
            'updated_rows' => $updated,
            'skipped_rows' => $skipped,
            'error_rows' => count($errors),
            'errors' => $errors,
            'review_candidates' => $reviewCandidates,
            'preview_rows' => $previewRows,
        ];
    }

    // =========================================================================
    // Utility Helpers
    // =========================================================================

    private function detectDelimiter(string $headerLine): string
    {
        $counts = [
            ',' => substr_count($headerLine, ','),
            ';' => substr_count($headerLine, ';'),
            "\t" => substr_count($headerLine, "\t"),
        ];
        arsort($counts);

        return (string) array_key_first($counts);
    }

    private function normalizeHeader(string $header): string
    {
        $h = strtolower(trim($header));
        $h = (string) preg_replace('/[^a-z0-9]+/', '_', $h);

        return trim($h, '_');
    }

    /**
     * @param  array<string, string>  $row
     * @param  list<string>  $candidates
     */
    private function pick(array $row, array $candidates): string
    {
        foreach ($candidates as $key) {
            if (isset($row[$key]) && trim($row[$key]) !== '') {
                return trim($row[$key]);
            }
        }

        return '';
    }

    private function normalizeKey(string $value): string
    {
        return strtolower(trim((string) preg_replace('/\s+/', ' ', $value)));
    }

    private function normalizeName(string $value): string
    {
        return strtolower(trim((string) preg_replace('/\s+/', ' ', $value)));
    }

    private function normalizePhone(string $raw): string
    {
        $digits = (string) preg_replace('/[^0-9]/', '', $raw);
        if ($digits === '') {
            return '';
        }
        if (str_starts_with($digits, '0')) {
            $digits = '62'.substr($digits, 1);
        }

        return substr($digits, 0, 20);
    }

    /**
     * @return list<string>|null
     */
    private function parseStaffRoles(string $raw): ?array
    {
        if (trim($raw) === '') {
            return ['guru_mapel'];
        }

        $parts = preg_split('/[,;|]+/', $raw) ?: [];
        $resolved = [];
        foreach ($parts as $part) {
            $key = strtolower(trim($part));
            if ($key === '') {
                continue;
            }
            if (! isset(self::ROLE_ALIASES[$key])) {
                return null;
            }
            $resolved[] = self::ROLE_ALIASES[$key];
        }

        return $resolved === [] ? ['guru_mapel'] : array_values(array_unique($resolved));
    }

    /**
     * @return array{row: int, field: string, code: string, identity_number: string, message: string}
     */
    private function makeError(int $row, string $field, string $code, string $identity, string $message): array
    {
        return [
            'row' => $row,
            'field' => $field,
            'code' => $code,
            'identity_number' => $identity,
            'message' => $message,
        ];
    }
}
