<?php

namespace Tests\Feature\Migrations;

use Illuminate\Support\Facades\DB;
use PDO;
use PDOException;
use Tests\TestCase;

/**
 * Verifies migration group B (biometrics/devices/attendance) against a real
 * PostgreSQL 16 + pgvector database. The full canonical schema (group A) is
 * covered by the integration run; this test creates only the FK parent
 * tables so the slice can be verified on its own.
 *
 * Run with:
 *   TATAP_PG_TEST=1 TATAP_PG_DATABASE=tatap_test php artisan test \
 *     tests/Feature/Migrations/BiometricAttendanceMigrationTest.php
 *
 * TATAP_PG_DATABASE is required and must contain "_test"; each test runs in
 * a generated schema and only that schema is removed.
 */
class BiometricAttendanceMigrationTest extends TestCase
{
    private const MIGRATION = '2026_12_03_000002_create_biometrics_attendance_tables.php';

    private ?PDO $pdo = null;

    private ?string $schemaName = null;

    private ?string $originalDefault = null;

    protected function setUp(): void
    {
        parent::setUp();

        $this->originalDefault = config('database.default');

        if (getenv('TATAP_PG_TEST') !== '1') {
            $this->markTestSkipped('Set TATAP_PG_TEST=1 with a PostgreSQL 16+pgvector test database to run schema integration tests.');
        }

        $database = getenv('TATAP_PG_DATABASE');
        if ($database === false || $database === '') {
            $this->fail('TATAP_PG_DATABASE must explicitly name a dedicated PostgreSQL test database.');
        }
        $this->assertStringContainsString('_test', $database, 'TATAP_PG_DATABASE must be a dedicated test database (name contains "_test").');

        config(['database.connections.tatap_pg' => [
            'driver' => 'pgsql',
            'host' => getenv('TATAP_PG_HOST') ?: '127.0.0.1',
            'port' => getenv('TATAP_PG_PORT') ?: '5432',
            'database' => $database,
            'username' => getenv('TATAP_PG_USERNAME') ?: 'postgres',
            'password' => getenv('TATAP_PG_PASSWORD') ?: '',
            'sslmode' => 'prefer',
        ]]);
        config(['database.default' => 'tatap_pg']);
        DB::purge('tatap_pg');

        $this->pdo = DB::connection('tatap_pg')->getPdo();
        $this->pdo->exec('CREATE EXTENSION IF NOT EXISTS vector');

        // Every test owns a throwaway schema; only that schema is dropped.
        $this->schemaName = 'tatap_test_'.bin2hex(random_bytes(6));
        $this->pdo->exec('CREATE SCHEMA "'.$this->schemaName.'"');
        $this->pdo->exec('SET search_path TO "'.$this->schemaName.'", public');

        // FK targets owned by migration group A.
        $this->pdo->exec('CREATE TABLE users (id UUID PRIMARY KEY DEFAULT gen_random_uuid())');
        $this->pdo->exec('CREATE TABLE classrooms (id SMALLINT PRIMARY KEY)');
        $this->pdo->exec('CREATE TABLE subject_schedules (id SMALLINT PRIMARY KEY)');
        $this->pdo->exec('INSERT INTO subject_schedules (id) VALUES (1)');

        $path = dirname(__DIR__, 3).'/database/migrations/'.self::MIGRATION;
        $this->assertFileExists($path, 'Group B migration is missing.');
        $migration = require $path;
        $migration->up();
    }

    protected function tearDown(): void
    {
        if ($this->schemaName !== null && $this->pdo !== null) {
            $this->pdo->exec('DROP SCHEMA IF EXISTS "'.$this->schemaName.'" CASCADE');
            $this->pdo->exec('SET search_path TO public');
        }

        DB::purge('tatap_pg');
        if ($this->originalDefault !== null) {
            config(['database.default' => $this->originalDefault]);
        }

        $this->pdo = null;
        $this->schemaName = null;

        parent::tearDown();
    }

    public function test_face_embeddings_is_128_dimension_vector_without_hnsw_index(): void
    {
        $this->assertSame('vector(128)', $this->columnType('face_embeddings', 'embedding'));

        $student = $this->user();
        $vector128 = '['.implode(',', array_fill(0, 128, '0.5')).']';
        $this->insert('face_embeddings', [
            'user_id' => $student,
            'embedding' => $vector128,
            'model_version' => 'sface-2021dec',
        ]);

        $this->assertSame(1, $this->rowCount('face_embeddings'));
        $this->assertSame(128, (int) $this->scalar('SELECT vector_dims(embedding) FROM face_embeddings'));

        $this->assertRejected('22000', fn () => $this->insert('face_embeddings', [
            'user_id' => $student,
            'embedding' => '['.implode(',', array_fill(0, 127, '0.5')).']',
            'model_version' => 'sface-2021dec',
        ]), 'vector must enforce exactly 128 dimensions');

        $this->assertRejected('23502', fn () => $this->insert('face_embeddings', [
            'user_id' => $student,
            'embedding' => $vector128,
        ]), 'model_version is mandatory');

        $hnsw = (int) $this->scalar(
            "SELECT count(*) FROM pg_index i
             JOIN pg_class c ON c.oid = i.indexrelid
             JOIN pg_am a ON a.oid = c.relam
             WHERE i.indrelid = 'face_embeddings'::regclass AND a.amname = 'hnsw'"
        );
        $this->assertSame(0, $hnsw, 'HNSW must not be created in v1.0');
        $this->assertTrue($this->indexExists('face_embeddings_user_active_idx'));
    }

    public function test_devices_enforces_unique_code_and_present_secret(): void
    {
        $this->insert('devices', ['code' => 'KIOSK-GERBANG-01', 'name' => 'Gerbang 1', 'secret_encrypted' => 'ciphertext']);

        $this->assertRejected('23505', fn () => $this->insert('devices', [
            'code' => 'KIOSK-GERBANG-01', 'name' => 'Gerbang 2', 'secret_encrypted' => 'ciphertext',
        ]), 'device code must be unique');

        $this->assertRejected('23502', fn () => $this->insert('devices', [
            'code' => 'KIOSK-GERBANG-02', 'name' => 'Gerbang 2',
        ]), 'secret_encrypted must not be null');

        $this->assertSame('true', $this->scalar("SELECT is_active::text FROM devices WHERE code = 'KIOSK-GERBANG-01'"));
    }

    public function test_leave_requests_enforces_domain_and_date_order(): void
    {
        $student = $this->user();
        $this->insert('leave_requests', [
            'student_id' => $student,
            'submitted_by' => $student,
            'leave_type' => 'SAKIT',
            'start_date' => '2026-12-01',
            'end_date' => '2026-12-02',
        ]);

        $this->assertRejected('23514', fn () => $this->insert('leave_requests', [
            'student_id' => $student, 'submitted_by' => $student, 'leave_type' => 'CUTI',
            'start_date' => '2026-12-01', 'end_date' => '2026-12-02',
        ]), 'unknown leave_type must be rejected');

        $this->assertRejected('23514', fn () => $this->insert('leave_requests', [
            'student_id' => $student, 'submitted_by' => $student, 'leave_type' => 'IZIN',
            'start_date' => '2026-12-03', 'end_date' => '2026-12-02',
        ]), 'end_date before start_date must be rejected');

        $this->assertSame('PENDING', $this->scalar('SELECT status FROM leave_requests'));
        $this->assertTrue($this->indexExists('leave_requests_status_idx'));
    }

    public function test_gate_passes_enforces_token_status_and_validity_window(): void
    {
        $student = $this->user();
        $this->insert('gate_passes', [
            'student_id' => $student, 'issued_by' => $student, 'reason' => 'Dinas',
            'token_hash' => str_repeat('a', 64), 'valid_from' => '2026-12-01 07:00+07',
            'valid_until' => '2026-12-01 12:00+07',
        ]);

        $this->assertRejected('23505', fn () => $this->insert('gate_passes', [
            'student_id' => $student, 'issued_by' => $student, 'reason' => 'Dinas',
            'token_hash' => str_repeat('a', 64), 'valid_from' => '2026-12-01 07:00+07',
            'valid_until' => '2026-12-01 12:00+07',
        ]), 'token_hash must be unique');

        $this->assertRejected('23514', fn () => $this->insert('gate_passes', [
            'student_id' => $student, 'issued_by' => $student, 'reason' => 'Dinas',
            'token_hash' => str_repeat('b', 64), 'valid_from' => '2026-12-01 12:00+07',
            'valid_until' => '2026-12-01 07:00+07',
        ]), 'valid_until must be after valid_from');

        $this->assertRejected('23514', fn () => $this->insert('gate_passes', [
            'student_id' => $student, 'issued_by' => $student, 'reason' => 'Dinas',
            'token_hash' => str_repeat('c', 64), 'valid_from' => '2026-12-01 07:00+07',
            'valid_until' => '2026-12-01 12:00+07', 'status' => 'USED',
        ]), 'unknown gate pass status must be rejected');

        $this->assertSame('ACTIVE', $this->scalar('SELECT status FROM gate_passes'));
        $this->assertTrue($this->indexExists('gate_passes_student_idx'));
    }

    public function test_gate_pass_logs_allows_one_valid_scan_per_checkpoint_and_cascades(): void
    {
        $user = $this->user();
        $gatePass = $this->gatePass($user);

        $this->insert('gate_pass_logs', ['gate_pass_id' => $gatePass, 'checkpoint' => 'OUT', 'result' => 'VALID']);
        $this->assertRejected('23505', fn () => $this->insert('gate_pass_logs', [
            'gate_pass_id' => $gatePass, 'checkpoint' => 'OUT', 'result' => 'VALID',
        ]), 'only one VALID scan per checkpoint');

        $this->insert('gate_pass_logs', ['gate_pass_id' => $gatePass, 'checkpoint' => 'OUT', 'result' => 'EXPIRED']);
        $this->assertSame(2, $this->rowCount('gate_pass_logs'));

        $this->assertRejected('23514', fn () => $this->insert('gate_pass_logs', [
            'gate_pass_id' => $gatePass, 'checkpoint' => 'IN', 'result' => 'VALID',
        ]), 'checkpoint must be OUT or RETURN');

        $this->pdo->exec("DELETE FROM gate_passes WHERE id = '{$gatePass}'");
        $this->assertSame(0, $this->rowCount('gate_pass_logs'), 'logs cascade with gate pass');
    }

    public function test_gate_events_enforces_idempotency_and_domain(): void
    {
        $student = $this->user();
        $eventId = $this->uuid();
        $this->insert('gate_events', [
            'client_event_id' => $eventId, 'user_id' => $student, 'direction' => 'IN',
            'method' => 'FACE_REC', 'status' => 'ON_TIME', 'attended_on' => '2026-12-03',
            'occurred_at' => '2026-12-03 07:00+07',
        ]);

        $this->assertRejected('23505', fn () => $this->insert('gate_events', [
            'client_event_id' => $eventId, 'user_id' => $student, 'direction' => 'IN',
            'method' => 'FACE_REC', 'status' => 'ON_TIME', 'attended_on' => '2026-12-03',
            'occurred_at' => '2026-12-03 07:00+07',
        ]), 'client_event_id is the idempotency key');

        foreach ([['direction' => 'XX'], ['method' => 'FINGERPRINT'], ['status' => 'MAYBE']] as $override) {
            $this->assertRejected('23514', fn () => $this->insert('gate_events', array_merge([
                'client_event_id' => $this->uuid(), 'user_id' => $student, 'direction' => 'OUT',
                'method' => 'DYNAMIC_QR', 'status' => 'NORMAL_LEAVE', 'attended_on' => '2026-12-03',
                'occurred_at' => '2026-12-03 13:00+07',
            ], $override)), 'gate event domain value must be rejected');
        }

        $this->assertRejected('23502', fn () => $this->insert('gate_events', [
            'client_event_id' => $this->uuid(), 'direction' => 'IN', 'method' => 'FACE_REC',
            'status' => 'ON_TIME', 'attended_on' => '2026-12-03', 'occurred_at' => '2026-12-03 07:00+07',
        ]), 'gate event cannot exist without a user');

        $this->assertTrue($this->indexExists('gate_events_user_time_idx'));
        $this->assertTrue($this->indexExists('gate_events_day_idx'));
    }

    public function test_gate_scan_attempts_records_rejections_without_identity(): void
    {
        $device = $this->device();
        $eventId = $this->uuid();
        $this->insert('gate_scan_attempts', [
            'client_event_id' => $eventId, 'device_id' => $device, 'direction' => 'IN',
            'method' => 'FACE_REC', 'result' => 'NO_MATCH', 'attended_on' => '2026-12-03',
            'occurred_at' => '2026-12-03 07:00+07',
        ]);

        $this->assertSame(0, (int) $this->scalar(
            "SELECT count(*) FROM information_schema.columns
             WHERE table_schema = current_schema() AND table_name = 'gate_scan_attempts' AND column_name IN ('user_id', 'capture_path')"
        ), 'rejected scans must not persist identity or capture');
        $this->assertRejected('23505', fn () => $this->insert('gate_scan_attempts', [
            'client_event_id' => $eventId, 'device_id' => $device, 'direction' => 'IN',
            'method' => 'FACE_REC', 'result' => 'NO_MATCH', 'attended_on' => '2026-12-03',
            'occurred_at' => '2026-12-03 07:00+07',
        ]), 'rejected scans are idempotent too');

        $this->assertRejected('23514', fn () => $this->insert('gate_scan_attempts', [
            'client_event_id' => $this->uuid(), 'device_id' => $device, 'direction' => 'IN',
            'method' => 'MANUAL', 'result' => 'NO_MATCH', 'attended_on' => '2026-12-03',
            'occurred_at' => '2026-12-03 07:00+07',
        ]), 'scan attempts only cover face/QR');

        $this->assertRejected('23514', fn () => $this->insert('gate_scan_attempts', [
            'client_event_id' => $this->uuid(), 'device_id' => $device, 'direction' => 'IN',
            'method' => 'DYNAMIC_QR', 'result' => 'LATE', 'attended_on' => '2026-12-03',
            'occurred_at' => '2026-12-03 07:00+07',
        ]), 'only rejection reasons are valid results');

        $this->assertTrue($this->indexExists('gate_scan_attempts_device_time_idx'));
    }

    public function test_attendance_days_is_unique_per_student_per_date(): void
    {
        $student = $this->user();
        $this->insert('attendance_days', [
            'user_id' => $student, 'attendance_date' => '2026-12-03', 'day_status' => 'HADIR',
        ]);

        $this->assertRejected('23505', fn () => $this->insert('attendance_days', [
            'user_id' => $student, 'attendance_date' => '2026-12-03', 'day_status' => 'ALPHA',
        ]), 'one aggregate row per student per day');

        $this->assertRejected('23514', fn () => $this->insert('attendance_days', [
            'user_id' => $student, 'attendance_date' => '2026-12-04', 'day_status' => 'LIBUR',
        ]), 'unknown day_status must be rejected');

        $this->assertRejected('23514', fn () => $this->insert('attendance_days', [
            'user_id' => $student, 'attendance_date' => '2026-12-04', 'day_status' => 'HADIR',
            'departure_status' => 'LATE',
        ]), 'unknown departure_status must be rejected');

        $this->assertSame(0, (int) $this->scalar("SELECT late_minutes FROM attendance_days WHERE attendance_date = '2026-12-03'"));
        $this->assertSame('NONE', $this->scalar("SELECT departure_status FROM attendance_days WHERE attendance_date = '2026-12-03'"));
        $this->assertTrue($this->indexExists('attendance_days_date_status_idx'));
        $this->assertTrue($this->indexExists('attendance_days_class_date_idx'));
    }

    public function test_teaching_sessions_enforces_daily_slot_and_time_order(): void
    {
        $teacher = $this->user();
        $this->insert('teaching_sessions', [
            'schedule_id' => 1, 'teacher_id' => $teacher, 'session_date' => '2026-12-03',
            'opened_at' => '2026-12-03 07:00+07', 'verification_method' => 'FACE_REC',
        ]);

        $this->assertRejected('23505', fn () => $this->insert('teaching_sessions', [
            'schedule_id' => 1, 'teacher_id' => $teacher, 'session_date' => '2026-12-03',
            'opened_at' => '2026-12-03 08:00+07',
        ]), 'one session per schedule per date');

        $this->assertRejected('23514', fn () => $this->insert('teaching_sessions', [
            'schedule_id' => 1, 'teacher_id' => $teacher, 'session_date' => '2026-12-04',
            'opened_at' => '2026-12-04 08:00+07', 'closed_at' => '2026-12-04 07:00+07',
        ]), 'closed_at before opened_at must be rejected');

        $this->assertRejected('23514', fn () => $this->insert('teaching_sessions', [
            'schedule_id' => 1, 'teacher_id' => $teacher, 'session_date' => '2026-12-04',
            'opened_at' => '2026-12-04 07:00+07', 'verification_method' => 'GPS',
        ]), 'unknown verification_method must be rejected');

        $this->assertRejected('23502', fn () => $this->insert('teaching_sessions', [
            'schedule_id' => 1, 'teacher_id' => $teacher, 'session_date' => '2026-12-04',
        ]), 'opened_at is mandatory');

        $this->assertNull($this->scalar('SELECT closed_at FROM teaching_sessions'));
    }

    public function test_lesson_attendances_is_unique_per_session_and_student(): void
    {
        $teacher = $this->user();
        $student = $this->user();
        $session = $this->teachingSession($teacher);

        $this->insert('lesson_attendances', [
            'session_id' => $session, 'student_id' => $student, 'status' => 'HADIR',
        ]);

        $this->assertRejected('23505', fn () => $this->insert('lesson_attendances', [
            'session_id' => $session, 'student_id' => $student, 'status' => 'ALPHA',
        ]), 'one lesson attendance per student per session');

        $this->assertRejected('23514', fn () => $this->insert('lesson_attendances', [
            'session_id' => $session, 'student_id' => $this->user(), 'status' => 'TELAT',
        ]), 'unknown lesson status must be rejected');

        $this->assertTrue($this->indexExists('lesson_attendances_student_idx'));

        $this->pdo->exec("DELETE FROM teaching_sessions WHERE id = '{$session}'");
        $this->assertSame(0, $this->rowCount('lesson_attendances'), 'lesson attendance cascades with session');
    }

    public function test_cascades_follow_student_lifecycle(): void
    {
        $student = $this->user();
        $this->insert('attendance_days', [
            'user_id' => $student, 'attendance_date' => '2026-12-03', 'day_status' => 'HADIR',
        ]);
        $this->insert('face_embeddings', [
            'user_id' => $student,
            'embedding' => '['.implode(',', array_fill(0, 128, '0')).']',
            'model_version' => 'sface-2021dec',
        ]);
        $this->insert('leave_requests', [
            'student_id' => $student, 'submitted_by' => $student, 'leave_type' => 'IZIN',
            'start_date' => '2026-12-03', 'end_date' => '2026-12-03',
        ]);

        $this->pdo->exec("DELETE FROM users WHERE id = '{$student}'");

        $this->assertSame(0, $this->rowCount('attendance_days'));
        $this->assertSame(0, $this->rowCount('face_embeddings'));
        $this->assertSame(0, $this->rowCount('leave_requests'));
    }

    public function test_down_drops_only_group_b_tables(): void
    {
        $migration = require dirname(__DIR__, 3).'/database/migrations/'.self::MIGRATION;
        $migration->down();

        foreach ([
            'face_embeddings', 'devices', 'leave_requests', 'gate_passes', 'gate_pass_logs',
            'gate_events', 'gate_scan_attempts', 'attendance_days', 'teaching_sessions',
            'lesson_attendances',
        ] as $table) {
            $this->assertSame(0, (int) $this->scalar("SELECT count(*) FROM pg_class WHERE relname = '{$table}' AND relkind = 'r' AND relnamespace = current_schema()::regnamespace"), "{$table} should be dropped");
        }

        $this->assertNotNull($this->scalar('SELECT to_regclass(\'users\')'));

        $rerun = require dirname(__DIR__, 3).'/database/migrations/'.self::MIGRATION;
        $rerun->up();
        $this->assertNotNull($this->scalar("SELECT to_regclass('face_embeddings')"), 'migration can be re-run after rollback');
    }

    private function createUser(): string
    {
        $id = $this->uuid();
        $this->pdo->exec("INSERT INTO users (id) VALUES ('{$id}')");

        return $id;
    }

    private function user(): string
    {
        return $this->createUser();
    }

    private function device(): string
    {
        return $this->returning("INSERT INTO devices (code, name, secret_encrypted) VALUES ('KIOSK-".substr($this->uuid(), 0, 8)."', 'Kiosk', 'ciphertext') RETURNING id");
    }

    private function gatePass(string $user): string
    {
        return $this->returning("INSERT INTO gate_passes (student_id, issued_by, reason, token_hash, valid_from, valid_until)
            VALUES ('{$user}', '{$user}', 'Dinas', '".bin2hex(random_bytes(32))."', now(), now() + interval '1 hour') RETURNING id");
    }

    private function teachingSession(string $teacher): string
    {
        return $this->returning("INSERT INTO teaching_sessions (schedule_id, teacher_id, session_date, opened_at)
            VALUES (1, '{$teacher}', '".date('Y-m-d')."', now()) RETURNING id");
    }

    private function uuid(): string
    {
        return (string) $this->scalar('SELECT gen_random_uuid()');
    }

    private function returning(string $sql): string
    {
        return (string) $this->scalar($sql);
    }

    private function scalar(string $sql): mixed
    {
        $value = $this->pdo->query($sql)->fetchColumn();
        $this->assertNotFalse($value, "Query returned no row: {$sql}");

        return $value;
    }

    private function rowCount(string $table): int
    {
        return $this->countWhere($table, 'true');
    }

    private function countWhere(string $table, string $where): int
    {
        return (int) $this->scalar("SELECT count(*) FROM {$table} WHERE {$where}");
    }

    private function insert(string $table, array $values): void
    {
        $columns = implode(', ', array_keys($values));
        $placeholders = implode(', ', array_fill(0, count($values), '?'));
        $this->pdo->prepare("INSERT INTO {$table} ({$columns}) VALUES ({$placeholders})")
            ->execute(array_values($values));
    }

    private function columnType(string $table, string $column): string
    {
        $stmt = $this->pdo->prepare(
            'SELECT format_type(a.atttypid, a.atttypmod)
             FROM pg_attribute a
             WHERE a.attrelid = ?::regclass AND a.attname = ? AND NOT a.attisdropped'
        );
        $stmt->execute([$table, $column]);
        $type = $stmt->fetchColumn();
        $this->assertNotFalse($type, "Column {$table}.{$column} is missing");

        return (string) $type;
    }

    private function indexExists(string $index): bool
    {
        return (int) $this->scalar("SELECT count(*) FROM pg_indexes WHERE schemaname = current_schema() AND indexname = '{$index}'") === 1;
    }

    private function assertRejected(string $sqlState, callable $operation, string $message): void
    {
        try {
            $operation();
        } catch (PDOException $e) {
            $this->assertSame($sqlState, (string) $e->getCode(), $message.' (got: '.$e->getMessage().')');

            return;
        }

        $this->fail($message.': statement was accepted');
    }
}
