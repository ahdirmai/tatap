<?php

namespace Tests\Feature\Auth;

use App\Models\User;
use Database\Seeders\CanonicalAuthorizationSeeder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/**
 * PostgreSQL-backed auth/RBAC tests against the canonical PLAT-03 schema.
 *
 *   TATAP_PG_TEST=1 PG_TEST_HOST=127.0.0.1 PG_TEST_DATABASE=tatap_test \
 *   PG_TEST_USERNAME=postgres php artisan test tests/Feature/Auth
 */
abstract class AuthTestCase extends TestCase
{
    private const CONNECTION = 'pg_test';

    private static bool $migrated = false;

    private bool $databaseConfigured = false;

    protected function setUp(): void
    {
        parent::setUp();

        if (getenv('TATAP_PG_TEST') !== '1') {
            $this->markTestSkipped('Set TATAP_PG_TEST=1 and PG_TEST_* variables to run auth tests.');
        }

        $database = (string) (getenv('PG_TEST_DATABASE') ?: 'tatap_test');

        if (strcasecmp($database, 'tatap') === 0 || stripos($database, 'test') === false) {
            $this->fail('PG_TEST_DATABASE must be a dedicated test database (name contains "test").');
        }

        config([
            'database.default' => self::CONNECTION,
            'database.connections.'.self::CONNECTION => [
                'driver' => 'pgsql',
                'host' => getenv('PG_TEST_HOST') ?: '127.0.0.1',
                'port' => getenv('PG_TEST_PORT') ?: '5432',
                'database' => $database,
                'username' => getenv('PG_TEST_USERNAME') ?: 'postgres',
                'password' => getenv('PG_TEST_PASSWORD') ?: '',
                'charset' => 'utf8',
                'prefix' => '',
                'prefix_indexes' => true,
                'search_path' => 'public',
                'sslmode' => getenv('PG_TEST_SSLMODE') ?: 'prefer',
                'timezone' => '+00:00',
            ],
            // Prove server-side session expiry instead of relying on the array driver.
            'session.driver' => 'database',
        ]);

        DB::purge(self::CONNECTION);
        $this->databaseConfigured = true;

        try {
            DB::connection(self::CONNECTION)->getPdo();
        } catch (\Throwable $e) {
            $this->fail('Cannot connect to the PostgreSQL test database: '.$e->getMessage());
        }

        if (! self::$migrated) {
            $this->artisan('migrate', ['--database' => self::CONNECTION, '--force' => true])->assertSuccessful();
            self::$migrated = true;
        }

        DB::connection(self::CONNECTION)->beginTransaction();

        $this->seed(CanonicalAuthorizationSeeder::class);

        // Cookies must travel on JSON requests to replay a real login session.
        $this->withCredentials();
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();

        if ($this->databaseConfigured && DB::connection(self::CONNECTION)->transactionLevel() > 0) {
            DB::connection(self::CONNECTION)->rollBack();
        }

        parent::tearDown();
    }

    /**
     * @param  list<string>  $roles
     */
    protected function createUser(
        string $identityNumber,
        array $roles = [],
        ?string $password = 'secret-password',
        bool $active = true,
        ?string $passwordHash = null,
    ): User {
        $user = User::create([
            'identity_number' => $identityNumber,
            'full_name' => 'Pengguna '.$identityNumber,
            'password_hash' => $passwordHash ?? $password,
            'is_active' => $active,
        ]);

        if ($roles !== []) {
            $roleIds = DB::table('roles')->whereIn('name', $roles)->pluck('id', 'name');

            DB::table('user_roles')->insert(
                array_map(
                    static fn (string $role): array => [
                        'user_id' => $user->id,
                        'role_id' => $roleIds[$role],
                    ],
                    $roles,
                ),
            );
        }

        return $user;
    }

    /**
     * Perform a real login and replay its cookie on following requests.
     *
     * @return array{id: string, response: TestResponse}
     */
    protected function login(User $user, string $password = 'secret-password'): array
    {
        $response = $this->postJson('/api/v1/auth/login', [
            'identity_number' => $user->identity_number,
            'password' => $password,
        ]);

        $response->assertOk();

        $cookieName = config('session.cookie');
        $rawCookie = $response->getCookie($cookieName, false);

        $this->assertNotNull($rawCookie, 'Login did not set a session cookie.');

        $this->withUnencryptedCookie($cookieName, $rawCookie->getValue());

        return [
            'id' => $response->getCookie($cookieName)->getValue(),
            'response' => $response,
        ];
    }
}
