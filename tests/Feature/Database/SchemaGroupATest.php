<?php

namespace Tests\Feature\Database;

use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

/**
 * Contract tests for PLAT-03 migration group A (03 §2 tables 1–6).
 *
 * Requires a dedicated PostgreSQL 16 database (pgvector not needed for this group):
 *
 *   TATAP_PG_TEST=1 TATAP_PG_HOST=127.0.0.1 TATAP_PG_PORT=5432 \
 *   TATAP_PG_DATABASE=tatap_test TATAP_PG_USERNAME=postgres TATAP_PG_PASSWORD=secret \
 *   php artisan test tests/Feature/Database/SchemaGroupATest.php
 *
 * The database name must contain "test"; the suite runs migrate:fresh on it.
 */
class SchemaGroupATest extends TestCase
{
    private const TABLES = [
        'school_settings',
        'users',
        'roles',
        'permissions',
        'role_permissions',
        'user_roles',
        'academic_years',
        'semesters',
        'classrooms',
        'subjects',
        'subject_schedules',
        'academic_calendar',
        'schedule_substitutions',
        'student_profiles',
        'student_guardians',
    ];

    protected function setUp(): void
    {
        parent::setUp();

        if (env('TATAP_PG_TEST') !== '1') {
            $this->markTestSkipped('Set TATAP_PG_TEST=1 with a dedicated PostgreSQL test database.');
        }

        $database = (string) env('TATAP_PG_DATABASE', 'tatap_test');
        if (! str_contains($database, 'test')) {
            $this->fail("Refusing to migrate non-test database [{$database}]; name must contain \"test\".");
        }

        config([
            'database.default' => 'pgsql',
            'database.connections.pgsql' => [
                'driver' => 'pgsql',
                'url' => null,
                'host' => env('TATAP_PG_HOST', '127.0.0.1'),
                'port' => env('TATAP_PG_PORT', '5432'),
                'database' => $database,
                'username' => env('TATAP_PG_USERNAME', 'postgres'),
                'password' => env('TATAP_PG_PASSWORD', ''),
                'charset' => 'utf8',
                'prefix' => '',
                'prefix_indexes' => true,
                'search_path' => 'public',
                'sslmode' => 'prefer',
            ],
        ]);

        DB::purge('pgsql');
        DB::connection('pgsql')->getPdo();

        $exitCode = Artisan::call('migrate:fresh', ['--force' => true]);
        if ($exitCode !== 0) {
            $this->fail("migrate:fresh failed:\n".Artisan::output());
        }
    }

    public function test_group_a_rolls_back_without_dropping_framework_tables(): void
    {
        Artisan::call('migrate:rollback', ['--step' => 1, '--force' => true]);

        $this->assertFalse(Schema::hasTable('users'));
        $this->assertFalse(Schema::hasTable('student_guardians'));
        $this->assertTrue(Schema::hasTable('sessions'));

        Artisan::call('migrate', ['--force' => true]);
        $this->assertTrue(Schema::hasTable('users'));
    }

    public function test_group_a_tables_exist(): void
    {
        foreach (self::TABLES as $table) {
            $this->assertTrue(
                DB::table('information_schema.tables')
                    ->where('table_schema', 'public')
                    ->where('table_name', $table)
                    ->exists(),
                "Missing table [{$table}]."
            );
        }
    }

    public function test_canonical_column_types_match_contract(): void
    {
        $this->assertSame('uuid', $this->columnType('users', 'id'));
        $this->assertSame('smallint', $this->columnType('school_settings', 'id'));
        $this->assertSame('smallint', $this->columnType('subject_schedules', 'jp_start'));
        $this->assertSame('timestamp with time zone', $this->columnType('users', 'created_at'));
        $this->assertSame('timestamp with time zone', $this->columnType('school_settings', 'license_expires_at'));

        $numeric = DB::table('information_schema.columns')
            ->where('table_schema', 'public')
            ->where('table_name', 'school_settings')
            ->where('column_name', 'face_match_threshold')
            ->first();
        $this->assertSame('numeric', $numeric->data_type);
        $this->assertSame(4, (int) $numeric->numeric_precision);
        $this->assertSame(3, (int) $numeric->numeric_scale);
    }

    public function test_school_settings_is_a_singleton_with_positive_limits(): void
    {
        $this->insertSchoolSettings();

        $this->assertRejected('school_settings', [
            'npsn' => '99999999',
            'school_name' => 'Second School',
        ], 'school_settings must allow only id = 1.');

        $this->assertUpdateRejected('school_settings', ['geofence_radius_meters' => 0], 'geofence_radius_meters must be positive.');
        $this->assertUpdateRejected('school_settings', ['max_students' => 0], 'max_students must be positive.');
    }

    public function test_users_identity_is_unique_and_ids_are_generated(): void
    {
        $id = $this->makeUser('1234567890');
        $this->assertMatchesRegularExpression('/^[0-9a-f-]{36}$/', $id);

        $this->assertRejected('users', [
            'identity_number' => '1234567890',
            'full_name' => 'Duplicate NISN',
        ], 'users.identity_number must be unique.');
    }

    public function test_users_phone_partial_index_exists(): void
    {
        $definition = DB::table('pg_indexes')
            ->where('schemaname', 'public')
            ->where('tablename', 'users')
            ->where('indexname', 'users_phone_idx')
            ->value('indexdef');

        $this->assertNotNull($definition, 'users_phone_idx index is missing.');
        $this->assertStringContainsString('deleted_at IS NULL', $definition);
    }

    public function test_roles_and_permissions_are_unique_and_user_roles_require_existing_records(): void
    {
        DB::table('roles')->insert(['id' => 1, 'name' => 'super_admin', 'label' => 'Super Admin']);
        DB::table('permissions')->insert(['name' => 'school.settings']);

        $this->assertRejected('roles', ['id' => 11, 'name' => 'super_admin', 'label' => 'Duplicate'], 'roles.name must be unique.');
        $this->assertRejected('permissions', ['name' => 'school.settings'], 'permissions.name must be unique.');

        $userId = $this->makeUser('111');
        $this->assertRejected('user_roles', ['user_id' => $userId, 'role_id' => 99], 'user_roles.role_id must reference roles.');

        DB::table('user_roles')->insert(['user_id' => $userId, 'role_id' => 1]);
        $this->assertRejected('user_roles', ['user_id' => $userId, 'role_id' => 1], 'user_roles primary key must prevent duplicates.');
    }

    public function test_academic_year_and_semester_integrity(): void
    {
        $this->assertRejected('academic_years', [
            'name' => '2026/2027',
            'starts_on' => '2027-07-01',
            'ends_on' => '2027-06-30',
        ], 'academic_years.ends_on must be after starts_on.');

        $yearId = $this->makeAcademicYear();

        $this->assertRejected('academic_years', [
            'name' => '2026/2027',
            'starts_on' => '2026-07-01',
            'ends_on' => '2027-06-30',
        ], 'academic_years.name must be unique.');

        $this->makeSemester($yearId, 'Ganjil');
        $this->assertRejected('semesters', [
            'academic_year_id' => $yearId,
            'name' => 'Ganjil',
            'starts_on' => '2026-07-01',
            'ends_on' => '2026-12-31',
        ], 'semester name must be unique per academic year.');
    }

    public function test_classrooms_are_unique_per_year_and_reference_the_homeroom_teacher(): void
    {
        $yearId = $this->makeAcademicYear();
        $this->makeClassroom($yearId, 'XI IPA 2');

        $this->assertRejected('classrooms', [
            'academic_year_id' => $yearId,
            'grade_level' => 'XI',
            'name' => 'XI IPA 2',
        ], 'classroom name must be unique per academic year.');

        $this->assertRejected('classrooms', [
            'academic_year_id' => $yearId,
            'grade_level' => 'X',
            'name' => 'X IPA 1',
            'homeroom_teacher_id' => '00000000-0000-0000-0000-000000000000',
        ], 'homeroom_teacher_id must reference users.');
    }

    public function test_subject_schedules_enforce_slot_checks_and_uniqueness(): void
    {
        [$scheduleRow, $teacherA, $teacherB] = $this->scheduleFixture();
        DB::table('subject_schedules')->insert($scheduleRow);

        $this->assertRejected('subject_schedules', [...$scheduleRow, 'day_of_week' => 0], 'day_of_week must be 1..6.');
        $this->assertRejected('subject_schedules', [...$scheduleRow, 'jp_start' => 3, 'jp_end' => 2], 'jp_end must be >= jp_start.');
        $this->assertRejected('subject_schedules', [
            ...$scheduleRow,
            'jp_start' => 4,
            'jp_end' => 5,
            'start_time' => '09:00',
            'end_time' => '08:00',
        ], 'end_time must be after start_time.');
        $this->assertRejected('subject_schedules', [
            ...$scheduleRow,
            'teacher_id' => $teacherB,
        ], 'classroom slot must be unique per semester/day.');
        $this->assertRejected('subject_schedules', [
            ...$scheduleRow,
            'classroom_id' => $this->makeClassroom(1, 'XII IPA 1'),
        ], 'teacher slot must be unique per semester/day.');
    }

    public function test_academic_calendar_enforces_type_and_unique_date(): void
    {
        DB::table('academic_calendar')->insert(['date' => '2026-07-13', 'type' => 'SCHOOL_DAY']);

        $this->assertRejected('academic_calendar', ['date' => '2026-07-14', 'type' => 'HOLIDAY_EXTRA'], 'type must use the documented enum.');
        $this->assertRejected('academic_calendar', ['date' => '2026-07-13', 'type' => 'HOLIDAY'], 'academic_calendar.date must be unique.');
    }

    public function test_schedule_substitution_is_unique_per_schedule_and_date(): void
    {
        [$scheduleRow, $teacherA, $teacherB] = $this->scheduleFixture();
        $scheduleId = DB::table('subject_schedules')->insertGetId($scheduleRow);

        DB::table('schedule_substitutions')->insert([
            'schedule_id' => $scheduleId,
            'date' => '2026-08-03',
            'substitute_teacher_id' => $teacherB,
            'created_by' => $teacherA,
        ]);

        $this->assertRejected('schedule_substitutions', [
            'schedule_id' => $scheduleId,
            'date' => '2026-08-03',
            'substitute_teacher_id' => $teacherA,
            'created_by' => $teacherB,
        ], 'substitution must be unique per schedule and date.');
    }

    public function test_student_profiles_and_guardians_follow_user_lifecycle(): void
    {
        $yearId = $this->makeAcademicYear();
        $classroomId = $this->makeClassroom($yearId, 'X IPA 1');
        $studentId = $this->makeUser('SISWA-1');
        $guardianId = $this->makeUser('6281200000001');

        DB::table('student_profiles')->insert([
            'user_id' => $studentId,
            'classroom_id' => $classroomId,
        ]);
        DB::table('student_guardians')->insert([
            'student_id' => $studentId,
            'guardian_user_id' => $guardianId,
        ]);

        $this->assertRejected('student_profiles', [
            'user_id' => $studentId,
        ], 'student_profiles.user_id is the primary key.');
        $this->assertRejected('student_guardians', [
            'student_id' => $studentId,
            'guardian_user_id' => $guardianId,
        ], 'student_guardians composite key must prevent duplicates.');

        DB::table('users')->where('id', $studentId)->delete();

        $this->assertSame(0, DB::table('student_profiles')->where('user_id', $studentId)->count());
        $this->assertSame(0, DB::table('student_guardians')->where('student_id', $studentId)->count());
    }

    private function columnType(string $table, string $column): ?string
    {
        return DB::table('information_schema.columns')
            ->where('table_schema', 'public')
            ->where('table_name', $table)
            ->where('column_name', $column)
            ->value('data_type');
    }

    private function insertSchoolSettings(): void
    {
        DB::table('school_settings')->insert([
            'npsn' => '12345678',
            'school_name' => 'SMA TATAP',
        ]);
    }

    /**
     * @param  array<string, mixed>  $values
     */
    private function assertUpdateRejected(string $table, array $values, string $message): void
    {
        try {
            DB::table($table)->update($values);
        } catch (QueryException) {
            $this->addToAssertionCount(1);

            return;
        }

        $this->fail("Database accepted invalid update: {$message}");
    }

    private function makeUser(string $identityNumber): string
    {
        return (string) DB::table('users')->insertGetId([
            'identity_number' => $identityNumber,
            'full_name' => 'User '.$identityNumber,
        ], 'id');
    }

    private function makeAcademicYear(string $name = '2026/2027'): int
    {
        return (int) DB::table('academic_years')->insertGetId([
            'name' => $name,
            'starts_on' => '2026-07-01',
            'ends_on' => '2027-06-30',
        ], 'id');
    }

    private function makeSemester(int $academicYearId, string $name): int
    {
        return (int) DB::table('semesters')->insertGetId([
            'academic_year_id' => $academicYearId,
            'name' => $name,
            'starts_on' => '2026-07-01',
            'ends_on' => '2026-12-31',
        ], 'id');
    }

    private function makeClassroom(int $academicYearId, string $name): int
    {
        return (int) DB::table('classrooms')->insertGetId([
            'academic_year_id' => $academicYearId,
            'grade_level' => 'X',
            'name' => $name,
        ], 'id');
    }

    /**
     * @return array{0: array<string, mixed>, 1: string, 2: string}
     */
    private function scheduleFixture(): array
    {
        $yearId = $this->makeAcademicYear();
        $semesterId = $this->makeSemester($yearId, 'Ganjil');
        $classroomId = $this->makeClassroom($yearId, 'XI IPA 2');
        $subjectId = (int) DB::table('subjects')->insertGetId(['code' => 'MTK', 'name' => 'Matematika'], 'id');
        $teacherA = $this->makeUser('GURU-A');
        $teacherB = $this->makeUser('GURU-B');

        return [[
            'semester_id' => $semesterId,
            'classroom_id' => $classroomId,
            'subject_id' => $subjectId,
            'teacher_id' => $teacherA,
            'day_of_week' => 1,
            'jp_start' => 1,
            'jp_end' => 2,
            'start_time' => '07:00',
            'end_time' => '08:20',
        ], $teacherA, $teacherB];
    }

    /**
     * @param  array<string, mixed>  $row
     */
    private function assertRejected(string $table, array $row, string $message): void
    {
        try {
            DB::table($table)->insert($row);
        } catch (QueryException) {
            $this->addToAssertionCount(1);

            return;
        }

        $this->fail("Database accepted invalid row: {$message}");
    }
}
