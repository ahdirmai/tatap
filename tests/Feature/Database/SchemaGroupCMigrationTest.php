<?php

namespace Tests\Feature\Database;

use Illuminate\Database\Connection;
use Illuminate\Database\QueryException;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * PostgreSQL-only contract test for PLAT-03 migration group C.
 *
 * Run against a dedicated PostgreSQL 16 database (no pgvector needed for this
 * group; group A/B own the vector extension and their own tables):
 *
 *   TATAP_PG_TEST=1 TATAP_PG_DATABASE=tatap_schema_c_test \
 *   TATAP_PG_PORT=5432 php artisan test --filter=SchemaGroupCMigrationTest
 *
 * The test creates and drops its own schema in that database. It stubs the
 * canonical `users` table because group A owns it; every other prerequisite
 * object used here is created by this group's migration.
 */
class SchemaGroupCMigrationTest extends TestCase
{
    private const MIGRATION = '2026_12_03_000003_create_discipline_documents_notifications_and_audit_tables.php';

    /** @var list<string> */
    private const TABLES = [
        'violation_types',
        'violations',
        'warning_letters',
        'document_requests',
        'wa_templates',
        'notifications_outbox',
        'webhook_events',
        'magic_link_tokens',
        'consents',
        'attendance_corrections',
        'audit_logs',
        'import_batches',
        'enrollment_reviews',
        'data_subject_requests',
    ];

    /** @var array<string, list<string>> */
    private const NAMED_INDEXES = [
        'violations' => ['violations_student_idx'],
        'document_requests' => ['document_requests_status_idx'],
        'notifications_outbox' => ['notifications_outbox_status_idx'],
        'consents' => ['consents_active_unique'],
        'audit_logs' => ['audit_logs_entity_idx'],
        'import_batches' => ['import_batches_status_idx'],
        'enrollment_reviews' => ['enrollment_reviews_status_idx'],
        'data_subject_requests' => ['data_subject_requests_status_idx'],
    ];

    private ?Connection $db = null;

    private ?string $schema = null;

    private ?string $previousDefault = null;

    private ?object $migration = null;

    private string $userOne = '';

    private string $userTwo = '';

    private int $violationTypeId = 0;

    protected function setUp(): void
    {
        parent::setUp();

        if (! filter_var(getenv('TATAP_PG_TEST') ?: '0', FILTER_VALIDATE_BOOL)) {
            $this->markTestSkipped('Set TATAP_PG_TEST=1 and TATAP_PG_* for a dedicated PostgreSQL test database.');
        }

        $database = (string) getenv('TATAP_PG_DATABASE');
        if (! preg_match('/(?:^|_)test(?:$|_)/', $database)) {
            $this->fail('TATAP_PG_DATABASE must name a dedicated database containing "test".');
        }

        $this->previousDefault = DB::getDefaultConnection();
        $this->schema = 'schema_c_'.bin2hex(random_bytes(6));

        config(['database.connections.schema_c_test' => [
            'driver' => 'pgsql',
            'host' => getenv('TATAP_PG_HOST') ?: '127.0.0.1',
            'port' => getenv('TATAP_PG_PORT') ?: '5432',
            'database' => $database,
            'username' => getenv('TATAP_PG_USERNAME') ?: 'postgres',
            'password' => getenv('TATAP_PG_PASSWORD') ?: '',
            'charset' => 'utf8',
            'prefix' => '',
        ]]);

        DB::purge('schema_c_test');
        $this->db = DB::connection('schema_c_test');
        $this->assertSame('pgsql', $this->db->getDriverName());

        $this->db->statement('CREATE SCHEMA "'.$this->schema.'"');
        $this->db->statement('SET search_path TO "'.$this->schema.'", public');

        // Group A owns the canonical users table; stub only what group C FKs need.
        $this->db->statement('CREATE TABLE users (id UUID PRIMARY KEY DEFAULT gen_random_uuid())');
        $this->userOne = $this->insertUser();
        $this->userTwo = $this->insertUser();

        DB::setDefaultConnection('schema_c_test');

        $path = database_path('migrations/'.self::MIGRATION);
        $this->assertFileExists($path, 'Group C migration file is missing.');
        $this->migration = require $path;
        $this->migration->up();

        $this->violationTypeId = (int) $this->db->table('violation_types')->insertGetId([
            'code' => 'BASE',
            'name' => 'Base violation',
            'points' => 1,
        ]);
    }

    protected function tearDown(): void
    {
        if ($this->db !== null && $this->schema !== null) {
            try {
                $this->db->statement('DROP SCHEMA IF EXISTS "'.$this->schema.'" CASCADE');
            } finally {
                if ($this->previousDefault !== null) {
                    DB::setDefaultConnection($this->previousDefault);
                }
                DB::purge('schema_c_test');
            }
        }

        parent::tearDown();
    }

    public function test_migration_creates_exactly_the_group_c_tables(): void
    {
        $this->assertSame($this->sortedTables(), $this->schemaTablesExceptUsers());

        foreach (self::TABLES as $table) {
            $this->assertTrue($this->db->getSchemaBuilder()->hasTable($table), "Missing table {$table}");
        }
    }

    public function test_canonical_named_indexes_exist(): void
    {
        foreach (self::NAMED_INDEXES as $table => $indexes) {
            foreach ($indexes as $index) {
                $exists = $this->db->table('pg_indexes')
                    ->where('schemaname', $this->schema)
                    ->where('tablename', $table)
                    ->where('indexname', $index)
                    ->exists();

                $this->assertTrue($exists, "Missing index {$index} on {$table}");
            }
        }
    }

    public function test_audit_logs_id_is_bigint_identity(): void
    {
        $identity = $this->db->table('information_schema.columns')
            ->where('table_schema', $this->schema)
            ->where('table_name', 'audit_logs')
            ->where('column_name', 'id')
            ->value('is_identity');

        $this->assertSame('YES', $identity);

        $this->db->table('audit_logs')->insert([
            'actor_id' => null,
            'action' => 'test.action',
            'entity_type' => 'test',
        ]);

        $this->assertSame(1, (int) DB::scalar('SELECT count(*) FROM audit_logs'));
        $this->assertGreaterThan(0, (int) DB::scalar('SELECT max(id) FROM audit_logs'));
    }

    public function test_active_consent_is_unique_until_revoked(): void
    {
        $consent = ['user_id' => $this->userOne, 'type' => 'BIOMETRIC', 'granted_by' => $this->userTwo];
        $this->db->table('consents')->insert($consent + ['granted_at' => Carbon::now()]);

        $this->assertSqlState('23505', function () use ($consent): void {
            $this->db->table('consents')->insert($consent + ['granted_at' => Carbon::now()]);
        });

        $this->db->table('consents')->where('user_id', $this->userOne)->update(['revoked_at' => Carbon::now()]);

        $this->db->table('consents')->insert($consent + ['granted_at' => Carbon::now()]);
        $this->assertSame(2, $this->db->table('consents')->where('user_id', $this->userOne)->count());
        $this->assertSame(1, $this->db->table('consents')->whereNull('revoked_at')->count());

        $this->db->table('consents')->insert([
            'user_id' => $this->userOne,
            'type' => 'WA_NOTIFICATION',
            'granted_by' => $this->userTwo,
        ]);
        $this->assertSame(2, $this->db->table('consents')->whereNull('revoked_at')->count());
    }

    public function test_outbox_dedupe_key_is_unique_and_nullable(): void
    {
        $base = [
            'recipient' => '628000000000',
            'template' => 'attendance_in',
            'payload' => '{}',
            'dedupe_key' => 'attendance:2026-12-03:student-1',
        ];
        $this->db->table('notifications_outbox')->insert($base);

        $this->assertSqlState('23505', function () use ($base): void {
            $this->db->table('notifications_outbox')->insert($base);
        });

        $this->db->table('notifications_outbox')->insert(array_merge($base, ['dedupe_key' => null]));
        $this->db->table('notifications_outbox')->insert(array_merge($base, ['dedupe_key' => null]));
        $this->assertSame(3, $this->db->table('notifications_outbox')->count());
    }

    public function test_webhook_provider_event_pair_is_unique(): void
    {
        $event = ['provider' => 'WAHA', 'event_id' => 'evt-1', 'event_type' => 'message', 'payload' => '{}'];
        $this->db->table('webhook_events')->insert($event);

        $this->assertSqlState('23505', function () use ($event): void {
            $this->db->table('webhook_events')->insert($event);
        });

        $this->db->table('webhook_events')->insert(array_merge($event, ['provider' => 'CLOUD_API']));
        $this->assertSame(2, $this->db->table('webhook_events')->count());
    }

    public function test_unique_business_codes_are_enforced(): void
    {
        $cases = [
            'violation_types' => [
                ['code' => 'LATE', 'name' => 'Terlambat', 'points' => 5],
                ['code' => 'LATE', 'name' => 'Duplicate', 'points' => 5],
            ],
            'warning_letters' => [
                ['student_id' => $this->userOne, 'level' => 1, 'verification_code' => 'WL-1', 'issued_by' => $this->userTwo],
                ['student_id' => $this->userOne, 'level' => 1, 'verification_code' => 'WL-1', 'issued_by' => $this->userTwo],
            ],
            'wa_templates' => [
                ['code' => 'attendance_in', 'name' => 'Attendance in', 'body' => 'Halo'],
                ['code' => 'attendance_in', 'name' => 'Duplicate', 'body' => 'Halo'],
            ],
            'magic_link_tokens' => [
                ['user_id' => $this->userOne, 'token_hash' => str_repeat('a', 64), 'expires_at' => Carbon::now()->addHour()],
                ['user_id' => $this->userOne, 'token_hash' => str_repeat('a', 64), 'expires_at' => Carbon::now()->addHour()],
            ],
            'document_requests' => [
                ['type' => 'SURAT_TUGAS', 'requested_by' => $this->userOne, 'title' => 'Surat', 'verification_code' => 'DOC-1'],
                ['type' => 'SURAT_TUGAS', 'requested_by' => $this->userOne, 'title' => 'Surat', 'verification_code' => 'DOC-1'],
            ],
        ];

        foreach ($cases as $table => $rows) {
            $this->db->table($table)->insert($rows[0]);
            $this->assertSqlState('23505', function () use ($table, $rows): void {
                $this->db->table($table)->insert($rows[1]);
            }, "Duplicate accepted by {$table}");
        }
    }

    public function test_check_constraints_reject_invalid_rows(): void
    {
        $cases = [
            ['violation_types', ['code' => 'ZERO', 'name' => 'Zero', 'points' => 0], '23514'],
            ['violations', $this->violationRow(['source_type' => 'EMAIL']), '23514'],
            ['violations', $this->violationRow(['points' => 0]), '23514'],
            ['warning_letters', ['student_id' => $this->userOne, 'level' => 4, 'verification_code' => 'WL-4', 'issued_by' => $this->userTwo], '23514'],
            ['document_requests', ['type' => 'SURAT', 'requested_by' => $this->userOne, 'title' => 'X'], '23514'],
            ['document_requests', ['type' => 'SURAT_TUGAS', 'requested_by' => $this->userOne, 'title' => 'X', 'status' => 'DONE'], '23514'],
            ['wa_templates', ['code' => 'promo', 'name' => 'Promo', 'body' => 'X', 'category' => 'MARKETING'], '23514'],
            ['notifications_outbox', $this->outboxRow(['channel' => 'SMS']), '23514'],
            ['notifications_outbox', $this->outboxRow(['provider' => 'TWILIO']), '23514'],
            ['notifications_outbox', $this->outboxRow(['status' => 'DEAD']), '23514'],
            ['webhook_events', ['provider' => 'SMTP', 'event_id' => 'e1', 'event_type' => 'x', 'payload' => '{}'], '23514'],
            ['webhook_events', ['provider' => 'WAHA', 'event_id' => 'e2', 'event_type' => 'x', 'payload' => '{}', 'status' => 'DEAD'], '23514'],
            ['consents', ['user_id' => $this->userOne, 'type' => 'MARKETING', 'granted_by' => $this->userTwo], '23514'],
            ['attendance_corrections', ['target_type' => 'GRADE', 'target_id' => $this->userOne, 'old_value' => '{}', 'new_value' => '{}', 'reason' => 'x', 'corrected_by' => $this->userTwo], '23514'],
            ['import_batches', ['entity' => 'NILAI', 'created_by' => $this->userOne], '23514'],
            ['import_batches', ['entity' => 'SISWA', 'status' => 'DONE', 'created_by' => $this->userOne], '23514'],
            ['import_batches', ['entity' => 'SISWA', 'policy' => 'MERGE', 'created_by' => $this->userOne], '23514'],
            ['enrollment_reviews', ['user_id' => $this->userOne, 'reason' => 'BLURRY'], '23514'],
            ['enrollment_reviews', ['user_id' => $this->userOne, 'reason' => 'BLUR', 'status' => 'DONE'], '23514'],
            ['data_subject_requests', ['student_id' => $this->userOne, 'requested_by' => $this->userTwo, 'request_type' => 'COPY'], '23514'],
            ['data_subject_requests', ['student_id' => $this->userOne, 'requested_by' => $this->userTwo, 'request_type' => 'EXPORT', 'status' => 'DONE'], '23514'],
        ];

        foreach ($cases as [$table, $row, $state]) {
            $this->assertSqlState($state, function () use ($table, $row): void {
                $this->db->table($table)->insert($row);
            }, "Invalid row accepted by {$table}: ".json_encode($row));
        }
    }

    public function test_user_foreign_keys_reject_unknown_users_and_cascade_where_specified(): void
    {
        $this->assertSqlState('23503', function (): void {
            $this->db->table('violations')->insert($this->violationRow([
                'student_id' => '00000000-0000-0000-0000-000000000000',
            ]));
        });

        $this->db->table('violations')->insert($this->violationRow());
        $this->db->table('warning_letters')->insert([
            'student_id' => $this->userOne, 'level' => 1, 'verification_code' => 'WL-CASCADE', 'issued_by' => $this->userTwo,
        ]);

        $this->db->table('users')->where('id', $this->userOne)->delete();

        $this->assertSame(0, $this->db->table('violations')->where('student_id', $this->userOne)->count());
        $this->assertSame(0, $this->db->table('warning_letters')->where('student_id', $this->userOne)->count());
        $this->assertSame(1, $this->db->table('users')->count());
    }

    public function test_migration_rolls_back_and_reapplies(): void
    {
        $this->migration->down();

        foreach (self::TABLES as $table) {
            $this->assertFalse($this->db->getSchemaBuilder()->hasTable($table), "Rollback kept {$table}");
        }
        $this->assertTrue($this->db->getSchemaBuilder()->hasTable('users'));

        $this->migration->up();

        $this->assertSame($this->sortedTables(), $this->schemaTablesExceptUsers());
    }

    /** @return list<string> */
    private function sortedTables(): array
    {
        $tables = self::TABLES;
        sort($tables);

        return $tables;
    }

    /** @return list<string> */
    private function schemaTablesExceptUsers(): array
    {
        $tables = $this->db->table('information_schema.tables')
            ->where('table_schema', $this->schema)
            ->where('table_type', 'BASE TABLE')
            ->where('table_name', '!=', 'users')
            ->orderBy('table_name')
            ->pluck('table_name')
            ->all();

        return array_values($tables);
    }

    private function insertUser(): string
    {
        $id = (string) str()->uuid();

        $this->db->table('users')->insert(['id' => $id]);

        return $id;
    }

    /** @param array<string, mixed> $overrides */
    private function violationRow(array $overrides = []): array
    {
        return $overrides + [
            'student_id' => $this->userOne,
            'violation_type_id' => $this->violationTypeId,
            'source_type' => 'MANUAL',
            'points' => 5,
            'occurred_at' => Carbon::now(),
            'recorded_by' => $this->userTwo,
        ];
    }

    /** @param array<string, mixed> $overrides */
    private function outboxRow(array $overrides = []): array
    {
        return $overrides + [
            'recipient' => '628000000000',
            'template' => 'attendance_in',
            'payload' => '{}',
        ];
    }

    private function assertSqlState(string $expected, callable $callback, string $message = ''): void
    {
        try {
            $callback();
        } catch (QueryException $exception) {
            $this->assertSame($expected, (string) $exception->getCode(), $message.' ('.$exception->getMessage().')');

            return;
        }

        $this->fail($message !== '' ? $message : "Expected SQLSTATE {$expected}, statement succeeded.");
    }
}
