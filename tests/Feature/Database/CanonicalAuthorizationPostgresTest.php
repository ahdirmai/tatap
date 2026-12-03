<?php

namespace Tests\Feature\Database;

use Database\Seeders\CanonicalAuthorizationSeeder;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * PostgreSQL integration checks for the canonical RBAC seed contract.
 *
 * The database named by PG_TEST_DATABASE must be an isolated, manually
 * created test database. This suite runs migrations against it and never
 * drops the schema. Example:
 *
 *   TATAP_PG_TEST=1 \
 *   PG_TEST_HOST=127.0.0.1 PG_TEST_PORT=5432 \
 *   PG_TEST_DATABASE=tatap_test \
 *   PG_TEST_USERNAME=postgres PG_TEST_PASSWORD=secret \
 *   php artisan test --filter CanonicalAuthorizationPostgresTest
 */
class CanonicalAuthorizationPostgresTest extends TestCase
{
    private const CONNECTION = 'pg_test';

    private bool $databaseConfigured = false;

    private const ROLES = [
        ['id' => 1, 'name' => 'super_admin', 'label' => 'Super Admin (Vendor)'],
        ['id' => 2, 'name' => 'operator_tu', 'label' => 'Operator TU'],
        ['id' => 3, 'name' => 'kepala_sekolah', 'label' => 'Kepala Sekolah'],
        ['id' => 4, 'name' => 'wali_kelas', 'label' => 'Wali Kelas'],
        ['id' => 5, 'name' => 'guru_mapel', 'label' => 'Guru Mata Pelajaran'],
        ['id' => 6, 'name' => 'guru_piket', 'label' => 'Guru Piket'],
        ['id' => 7, 'name' => 'guru_bk', 'label' => 'Guru BK'],
        ['id' => 8, 'name' => 'satpam', 'label' => 'Satpam'],
        ['id' => 9, 'name' => 'siswa', 'label' => 'Siswa'],
        ['id' => 10, 'name' => 'orang_tua', 'label' => 'Orang Tua'],
    ];

    /**
     * Hand-derived from Docs/Development Docs/03 §2.1.
     * A permission missing here, or assigned to the wrong role, is a seed bug.
     */
    private const PERMISSION_MATRIX = [
        'school.settings' => ['operator_tu'],
        'master.import' => ['operator_tu'],
        'master.manage' => ['operator_tu'],
        'master.view' => ['kepala_sekolah', 'wali_kelas', 'guru_mapel', 'guru_piket', 'guru_bk'],
        'calendar.manage' => ['operator_tu'],
        'calendar.view' => ['kepala_sekolah', 'wali_kelas', 'guru_mapel', 'guru_piket', 'guru_bk', 'siswa', 'orang_tua'],
        'inval.manage' => ['operator_tu', 'guru_piket'],
        'inval.view' => ['kepala_sekolah', 'wali_kelas', 'guru_mapel'],
        'device.manage' => ['operator_tu'],
        'device.view' => ['super_admin', 'kepala_sekolah', 'guru_piket', 'satpam'],
        'license.manage' => ['super_admin', 'operator_tu'],
        'backup.manage' => ['super_admin', 'operator_tu'],
        'audit.view' => ['super_admin', 'operator_tu', 'kepala_sekolah'],
        'consent.manage' => ['operator_tu', 'orang_tua'],
        'consent.view' => ['kepala_sekolah', 'wali_kelas'],
        'kiosk.configure' => ['operator_tu'],
        'kiosk.operate' => ['guru_piket', 'satpam'],
        'gatepass.issue' => ['guru_piket'],
        'gatepass.validate' => ['guru_piket', 'satpam'],
        'gatepass.view' => ['kepala_sekolah', 'wali_kelas', 'guru_bk', 'siswa', 'operator_tu'],
        'gate.monitor' => ['kepala_sekolah', 'wali_kelas', 'guru_piket', 'guru_bk', 'satpam', 'operator_tu'],
        'attendance.correct.today' => ['wali_kelas', 'guru_piket'],
        'attendance.correct.history' => ['kepala_sekolah'],
        'attendance.view' => ['kepala_sekolah', 'wali_kelas', 'guru_mapel', 'guru_piket', 'guru_bk', 'operator_tu'],
        'enrollment.manage' => ['operator_tu'],
        'enrollment.view' => ['kepala_sekolah', 'wali_kelas'],
        'session.open' => ['guru_mapel', 'guru_piket'],
        'session.journal' => ['wali_kelas', 'guru_mapel'],
        'session.view' => ['kepala_sekolah', 'wali_kelas', 'guru_mapel', 'guru_piket', 'operator_tu'],
        'session.attend' => ['wali_kelas', 'guru_mapel'],
        'bolos.followup' => ['guru_piket', 'guru_bk'],
        'bolos.view' => ['kepala_sekolah', 'wali_kelas', 'guru_mapel', 'guru_piket', 'guru_bk', 'operator_tu'],
        'leave.approve' => ['wali_kelas'],
        'leave.view' => ['kepala_sekolah', 'wali_kelas', 'guru_piket', 'guru_bk', 'operator_tu'],
        'earlywarning.view' => ['kepala_sekolah', 'wali_kelas', 'guru_bk'],
        'report.export' => ['kepala_sekolah', 'wali_kelas', 'operator_tu'],
        'violation.manage' => ['guru_bk'],
        'violation.view' => ['kepala_sekolah', 'wali_kelas', 'guru_piket', 'operator_tu'],
        'sp.issue' => ['guru_bk'],
        'document.request' => ['operator_tu', 'wali_kelas', 'guru_mapel', 'guru_piket', 'guru_bk'],
        'document.decide' => ['kepala_sekolah'],
        'document.view' => ['kepala_sekolah', 'operator_tu', 'wali_kelas', 'guru_mapel', 'guru_piket', 'guru_bk'],
        'student.card' => ['siswa'],
        'gps.attend' => ['siswa'],
        'gps.manage' => ['operator_tu'],
        'gps.view' => ['kepala_sekolah', 'wali_kelas', 'orang_tua'],
        'leave.submit' => ['siswa', 'orang_tua'],
        'portal.view' => ['orang_tua'],
        'history.view' => ['kepala_sekolah', 'wali_kelas', 'guru_bk', 'siswa', 'orang_tua'],
        'dashboard.executive' => ['kepala_sekolah'],
        'dashboard.operational' => ['super_admin', 'operator_tu'],
        'notification.manage' => ['operator_tu'],
        'profile.manage' => ['super_admin', 'operator_tu', 'kepala_sekolah', 'wali_kelas', 'guru_mapel', 'guru_piket', 'guru_bk', 'satpam', 'siswa', 'orang_tua'],
        'pwa.access' => ['super_admin', 'operator_tu', 'kepala_sekolah', 'wali_kelas', 'guru_mapel', 'guru_piket', 'guru_bk', 'satpam', 'siswa', 'orang_tua'],
        'support.access' => ['super_admin'],
    ];

    protected function setUp(): void
    {
        parent::setUp();

        if (getenv('TATAP_PG_TEST') !== '1') {
            $this->markTestSkipped('Set TATAP_PG_TEST=1 and PG_TEST_* variables to run PostgreSQL integration tests.');
        }

        $missing = array_values(array_filter(
            ['PG_TEST_HOST', 'PG_TEST_DATABASE', 'PG_TEST_USERNAME'],
            static fn (string $name): bool => getenv($name) === false || getenv($name) === '',
        ));

        if ($missing !== []) {
            $this->markTestSkipped('Missing PostgreSQL test configuration: '.implode(', ', $missing).'.');
        }

        $database = (string) getenv('PG_TEST_DATABASE');

        if (strcasecmp($database, 'tatap') === 0 || stripos($database, 'test') === false) {
            $this->fail('PG_TEST_DATABASE must be a dedicated test database (name contains "test") and must not be the shared tatap database.');
        }

        config([
            'database.default' => self::CONNECTION,
            'database.connections.'.self::CONNECTION => [
                'driver' => 'pgsql',
                'host' => getenv('PG_TEST_HOST'),
                'port' => getenv('PG_TEST_PORT') ?: '5432',
                'database' => $database,
                'username' => getenv('PG_TEST_USERNAME'),
                'password' => getenv('PG_TEST_PASSWORD') ?: '',
                'charset' => 'utf8',
                'prefix' => '',
                'prefix_indexes' => true,
                'search_path' => 'public',
                'sslmode' => getenv('PG_TEST_SSLMODE') ?: 'prefer',
            ],
        ]);

        DB::purge(self::CONNECTION);

        try {
            DB::connection(self::CONNECTION)->getPdo();
        } catch (\Throwable $e) {
            $this->fail('Cannot connect to the PostgreSQL test database: '.$e->getMessage());
        }

        $this->databaseConfigured = true;

        $this->artisan('migrate', ['--database' => self::CONNECTION, '--force' => true])->assertSuccessful();

        $schema = DB::connection(self::CONNECTION)->getSchemaBuilder();

        foreach (['roles', 'permissions', 'role_permissions', 'user_roles'] as $table) {
            if (! $schema->hasTable($table)) {
                $this->fail("Table [{$table}] is missing after migrations; land the PLAT-03 schema migrations before running this suite.");
            }
        }

        DB::connection(self::CONNECTION)->beginTransaction();

        // Dedicated test database: start every test from empty canonical tables.
        DB::connection(self::CONNECTION)->table('user_roles')->delete();
        DB::connection(self::CONNECTION)->table('role_permissions')->delete();
        DB::connection(self::CONNECTION)->table('roles')->delete();
        DB::connection(self::CONNECTION)->table('permissions')->delete();
    }

    protected function tearDown(): void
    {
        if ($this->databaseConfigured && DB::connection(self::CONNECTION)->transactionLevel() > 0) {
            DB::connection(self::CONNECTION)->rollBack();
        }

        parent::tearDown();
    }

    public function test_seeder_installs_the_exact_canonical_roles(): void
    {
        $this->seed(CanonicalAuthorizationSeeder::class);

        $actual = DB::connection(self::CONNECTION)
            ->table('roles')
            ->orderBy('id')
            ->get(['id', 'name', 'label'])
            ->map(static fn (object $role): array => [
                'id' => (int) $role->id,
                'name' => $role->name,
                'label' => $role->label,
            ])
            ->all();

        $this->assertSame(self::ROLES, $actual);
    }

    public function test_seeder_installs_the_exact_canonical_permission_matrix(): void
    {
        $this->seed(CanonicalAuthorizationSeeder::class);

        $actual = [];

        $rows = DB::connection(self::CONNECTION)
            ->table('role_permissions as rp')
            ->join('roles as r', 'r.id', '=', 'rp.role_id')
            ->join('permissions as p', 'p.id', '=', 'rp.permission_id')
            ->orderBy('p.name')
            ->orderBy('r.name')
            ->get(['p.name as permission', 'r.name as role']);

        foreach ($rows as $row) {
            $actual[$row->permission][] = $row->role;
        }

        $expected = self::PERMISSION_MATRIX;

        foreach ($expected as &$roleNames) {
            sort($roleNames);
        }
        unset($roleNames);

        ksort($expected);
        ksort($actual);

        $this->assertSame($expected, $actual);
    }

    public function test_reseed_removes_stale_assignment_between_canonical_rows(): void
    {
        $this->seed(CanonicalAuthorizationSeeder::class);

        $roleId = DB::connection(self::CONNECTION)->table('roles')->where('name', 'satpam')->value('id');
        $permissionId = DB::connection(self::CONNECTION)->table('permissions')->where('name', 'school.settings')->value('id');
        DB::connection(self::CONNECTION)->table('role_permissions')->insert([
            'role_id' => $roleId,
            'permission_id' => $permissionId,
        ]);

        $this->seed(CanonicalAuthorizationSeeder::class);

        $this->assertDatabaseMissing('role_permissions', [
            'role_id' => $roleId,
            'permission_id' => $permissionId,
        ], self::CONNECTION);
    }

    public function test_repeated_seeding_leaves_identical_rows(): void
    {
        $this->seed(CanonicalAuthorizationSeeder::class);
        $first = $this->snapshot();

        $this->seed(CanonicalAuthorizationSeeder::class);

        $this->assertSame($first, $this->snapshot());
    }

    public function test_seeder_synchronizes_only_canonical_role_assignments(): void
    {
        $this->seed(CanonicalAuthorizationSeeder::class);

        $connection = DB::connection(self::CONNECTION);

        $connection->table('roles')->insert([
            'id' => 99,
            'name' => 'noncanonical_role',
            'label' => 'Noncanonical Role',
        ]);
        $connection->table('permissions')->insert(['name' => 'noncanonical.permission']);

        $permissionId = (int) $connection->table('permissions')
            ->where('name', 'noncanonical.permission')
            ->value('id');

        $connection->table('role_permissions')->insert([
            ['role_id' => 99, 'permission_id' => $permissionId],
            ['role_id' => 1, 'permission_id' => $permissionId],
        ]);

        $this->seed(CanonicalAuthorizationSeeder::class);

        $this->assertSame(1, $connection->table('roles')->where('id', 99)->count());
        $this->assertSame(1, $connection->table('permissions')->where('name', 'noncanonical.permission')->count());
        $this->assertSame(
            1,
            $connection->table('role_permissions')
                ->where('role_id', 99)
                ->where('permission_id', $permissionId)
                ->count(),
            'Seeding must not delete assignments belonging to non-canonical roles.',
        );
        $this->assertSame(
            0,
            $connection->table('role_permissions')
                ->where('role_id', 1)
                ->where('permission_id', $permissionId)
                ->count(),
            'Seeding must remove stale assignments from canonical roles.',
        );
    }

    public function test_canonical_tables_reject_duplicate_names_ids_and_orphan_assignments(): void
    {
        $this->seed(CanonicalAuthorizationSeeder::class);

        $connection = DB::connection(self::CONNECTION);
        $permissionId = (int) $connection->table('permissions')->where('name', 'school.settings')->value('id');

        $this->assertRejected(
            static fn () => DB::connection(self::CONNECTION)->table('roles')->insert([
                'id' => 11,
                'name' => 'super_admin',
                'label' => 'Duplicate role name',
            ]),
            'roles.name must reject a duplicate role name.',
        );

        $this->assertRejected(
            static fn () => DB::connection(self::CONNECTION)->table('roles')->insert([
                'id' => 1,
                'name' => 'replacement_role',
                'label' => 'Duplicate role id',
            ]),
            'roles.id must reject a duplicate role id.',
        );

        $this->assertRejected(
            static fn () => DB::connection(self::CONNECTION)->table('permissions')->insert(['name' => 'school.settings']),
            'permissions.name must reject a duplicate permission name.',
        );

        $this->assertRejected(
            static fn () => DB::connection(self::CONNECTION)->table('role_permissions')->insert([
                'role_id' => 9999,
                'permission_id' => $permissionId,
            ]),
            'role_permissions.role_id must reject an unknown role.',
        );

        $this->assertRejected(
            static fn () => DB::connection(self::CONNECTION)->table('role_permissions')->insert([
                'role_id' => 1,
                'permission_id' => 9999,
            ]),
            'role_permissions.permission_id must reject an unknown permission.',
        );

        $this->assertRejected(
            static fn () => DB::connection(self::CONNECTION)->table('role_permissions')->insert([
                'role_id' => 2,
                'permission_id' => $permissionId,
            ]),
            'role_permissions must reject a duplicate role/permission pair.',
        );
    }

    public function test_database_seeder_installs_canonical_authorization_without_demo_accounts(): void
    {
        $connection = DB::connection(self::CONNECTION);
        $connection->table('users')->delete();

        $this->seed(DatabaseSeeder::class);

        $this->assertSame(count(self::ROLES), $connection->table('roles')->count());
        $this->assertSame(count(self::PERMISSION_MATRIX), $connection->table('permissions')->count());
        $this->assertSame(0, $connection->table('users')->count(), 'DatabaseSeeder must not create demo user accounts.');
    }

    /**
     * @return array{roles: array<int, array{id: int, name: string, label: string}>, permissions: array<int, array{id: int, name: string}>, role_permissions: array<int, array{role_id: int, permission_id: int}>}
     */
    private function snapshot(): array
    {
        $connection = DB::connection(self::CONNECTION);

        return [
            'roles' => $connection->table('roles')
                ->orderBy('id')
                ->get(['id', 'name', 'label'])
                ->map(static fn (object $role): array => [
                    'id' => (int) $role->id,
                    'name' => $role->name,
                    'label' => $role->label,
                ])
                ->all(),
            'permissions' => $connection->table('permissions')
                ->orderBy('id')
                ->get(['id', 'name'])
                ->map(static fn (object $permission): array => [
                    'id' => (int) $permission->id,
                    'name' => $permission->name,
                ])
                ->all(),
            'role_permissions' => $connection->table('role_permissions')
                ->orderBy('role_id')
                ->orderBy('permission_id')
                ->get(['role_id', 'permission_id'])
                ->map(static fn (object $row): array => [
                    'role_id' => (int) $row->role_id,
                    'permission_id' => (int) $row->permission_id,
                ])
                ->all(),
        ];
    }

    private function assertRejected(\Closure $write, string $reason): void
    {
        try {
            DB::connection(self::CONNECTION)->transaction(static fn () => $write());
        } catch (QueryException) {
            $this->addToAssertionCount(1);

            return;
        }

        $this->fail($reason);
    }
}
