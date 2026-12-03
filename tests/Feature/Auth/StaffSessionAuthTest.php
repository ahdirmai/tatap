<?php

namespace Tests\Feature\Auth;

use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

class StaffSessionAuthTest extends AuthTestCase
{
    public function test_valid_staff_login_returns_profile_and_starts_a_database_session(): void
    {
        $user = $this->createUser('198765432109876543', ['operator_tu']);

        $response = $this->postJson('/api/v1/auth/login', [
            'identity_number' => $user->identity_number,
            'password' => 'secret-password',
        ]);

        $response->assertOk()
            ->assertJsonPath('data.id', $user->id)
            ->assertJsonPath('data.identity_number', $user->identity_number)
            ->assertJsonPath('data.full_name', $user->full_name)
            ->assertJsonPath('data.roles', ['operator_tu']);

        $this->assertArrayNotHasKey('password_hash', $response->json('data'));
        $this->assertArrayNotHasKey('totp_secret_encrypted', $response->json('data'));

        $sessionId = $response->getCookie(config('session.cookie'))->getValue();

        $this->assertSame(
            $user->id,
            DB::table('sessions')->where('id', $sessionId)->value('user_id'),
        );
        $this->assertNotNull($user->fresh()->last_login_at);
    }

    public function test_login_regenerates_a_client_supplied_session_id(): void
    {
        $user = $this->createUser('198765432109876543', ['operator_tu']);
        $fixedId = str_repeat('a', 40);

        $this->withUnencryptedCookie(config('session.cookie'), $fixedId);

        $response = $this->postJson('/api/v1/auth/login', [
            'identity_number' => $user->identity_number,
            'password' => 'secret-password',
        ]);

        $response->assertOk();

        $newId = $response->getCookie(config('session.cookie'))->getValue();

        $this->assertNotSame($fixedId, $newId);
        $this->assertDatabaseHas('sessions', ['id' => $newId, 'user_id' => $user->id], 'pg_test');
        $this->assertDatabaseMissing('sessions', ['id' => $fixedId], 'pg_test');
    }

    public function test_invalid_credentials_use_one_generic_response_without_account_leak(): void
    {
        $this->createUser('198765432109876543', ['operator_tu'], password: 'correct-password');
        $this->createUser('198765432109876544', ['operator_tu'], password: 'correct-password', active: false);
        $this->createUser('628123456789', ['orang_tua'], password: null);
        $this->createUser('198765432109876545', ['operator_tu'], password: 'correct-password')
            ->forceFill(['deleted_at' => now()])
            ->saveQuietly();

        $responses = [
            $this->postJson('/api/v1/auth/login', [
                'identity_number' => '198765432109876543',
                'password' => 'wrong-password',
            ]),
            $this->postJson('/api/v1/auth/login', [
                'identity_number' => '999999999999999999',
                'password' => 'correct-password',
            ]),
            $this->postJson('/api/v1/auth/login', [
                'identity_number' => '198765432109876544',
                'password' => 'correct-password',
            ]),
            $this->postJson('/api/v1/auth/login', [
                'identity_number' => '628123456789',
                'password' => 'correct-password',
            ]),
            $this->postJson('/api/v1/auth/login', [
                'identity_number' => '198765432109876545',
                'password' => 'correct-password',
            ]),
        ];

        foreach ($responses as $response) {
            $response->assertStatus(401)
                ->assertJsonPath('error.code', 'INVALID_CREDENTIALS')
                ->assertJsonStructure(['error' => ['code', 'message', 'request_id']]);
        }

        $bodies = array_map(
            static fn ($response): array => [
                $response->json('error.code'),
                $response->json('error.message'),
            ],
            $responses,
        );

        foreach ($bodies as $body) {
            $this->assertSame($bodies[0], $body);
        }

        $this->assertSame(0, DB::table('sessions')->whereNotNull('user_id')->count());
    }

    public function test_parent_accounts_are_always_denied_password_login(): void
    {
        $this->createUser('628123456789', ['orang_tua'], password: 'secret-password');

        $this->postJson('/api/v1/auth/login', [
            'identity_number' => '628123456789',
            'password' => 'secret-password',
        ])->assertStatus(401)->assertJsonPath('error.code', 'INVALID_CREDENTIALS');
    }

    public function test_login_is_rate_limited_to_five_attempts_per_minute_with_retry_after(): void
    {
        for ($attempt = 1; $attempt <= 5; $attempt++) {
            $this->postJson('/api/v1/auth/login', [
                'identity_number' => '999999999999999999',
                'password' => 'wrong-password',
            ])->assertStatus(401);
        }

        $response = $this->postJson('/api/v1/auth/login', [
            'identity_number' => '999999999999999999',
            'password' => 'wrong-password',
        ]);

        $response->assertStatus(429)
            ->assertJsonPath('error.code', 'RATE_LIMITED')
            ->assertHeader('Retry-After');

        $this->assertGreaterThan(0, (int) $response->headers->get('Retry-After'));
    }

    public function test_password_hash_is_argon2id_and_rehashed_on_login_when_parameters_change(): void
    {
        $oldHash = password_hash('secret-password', PASSWORD_ARGON2ID, [
            'memory_cost' => 8192,
            'time_cost' => 1,
            'threads' => 1,
        ]);

        $user = $this->createUser('198765432109876543', ['operator_tu'], passwordHash: $oldHash);

        $this->assertSame('argon2id', password_get_info($user->password_hash)['algoName']);

        $this->login($user);

        $newHash = $user->fresh()->password_hash;

        $this->assertNotSame($oldHash, $newHash);
        $this->assertSame('argon2id', password_get_info($newHash)['algoName']);
        $this->assertTrue(Hash::check('secret-password', $newHash));
    }

    public function test_idle_timeout_is_server_enforced_and_activity_extends_it(): void
    {
        $user = $this->createUser('198765432109876543', ['operator_tu']);
        $login = $this->login($user);

        $this->assertDatabaseHas('sessions', ['id' => $login['id']], 'pg_test');

        Carbon::setTestNow(Carbon::now()->addMinutes(119));
        $this->getJson('/api/v1/me')->assertOk();

        // 240 minutes after login, only 121 minutes after the last authenticated request.
        Carbon::setTestNow(Carbon::now()->addMinutes(121));
        $this->getJson('/api/v1/me')
            ->assertStatus(401)
            ->assertJsonPath('error.code', 'UNAUTHENTICATED');

        $this->assertDatabaseMissing('sessions', ['id' => $login['id']], 'pg_test');
    }

    public function test_absolute_twelve_hour_timeout_is_enforced_even_with_activity(): void
    {
        $user = $this->createUser('198765432109876543', ['operator_tu']);
        $login = $this->login($user);
        $loginAt = Carbon::now();

        // Stay active (each gap < 120 minutes) through 11h54m after login.
        foreach ([119, 238, 357, 476, 595, 714] as $minutes) {
            Carbon::setTestNow($loginAt->copy()->addMinutes($minutes));
            $this->getJson('/api/v1/me')->assertOk();
        }

        Carbon::setTestNow($loginAt->copy()->addMinutes(721));

        // The Laravel session row is still alive; only the server-side login timestamp expires it.
        $this->assertDatabaseHas('sessions', ['id' => $login['id']], 'pg_test');

        $this->getJson('/api/v1/me')
            ->assertStatus(401)
            ->assertJsonPath('error.code', 'UNAUTHENTICATED');
    }

    public function test_inactive_account_cannot_reuse_an_existing_session(): void
    {
        $user = $this->createUser('198765432109876543', ['operator_tu']);
        $login = $this->login($user);

        $user->forceFill(['is_active' => false])->save();

        // A real request resolves the guard anew; the test process keeps it cached.
        $this->app['auth']->forgetGuards();

        $this->getJson('/api/v1/me')
            ->assertStatus(401)
            ->assertJsonPath('error.code', 'UNAUTHENTICATED');

        $this->assertDatabaseMissing('sessions', ['id' => $login['id']], 'pg_test');
    }

    public function test_soft_deleted_account_cannot_reuse_an_existing_session(): void
    {
        $user = $this->createUser('198765432109876543', ['operator_tu']);
        $login = $this->login($user);

        $user->forceFill(['deleted_at' => now()])->saveQuietly();

        // A real request resolves the guard anew; the test process keeps it cached.
        $this->app['auth']->forgetGuards();

        $this->getJson('/api/v1/me')
            ->assertStatus(401)
            ->assertJsonPath('error.code', 'UNAUTHENTICATED');

        $this->assertDatabaseMissing('sessions', ['id' => $login['id']], 'pg_test');
    }

    public function test_logout_destroys_the_server_session_and_old_cookie_is_rejected(): void
    {
        $user = $this->createUser('198765432109876543', ['operator_tu']);
        $login = $this->login($user);

        $this->postJson('/api/v1/auth/logout')->assertNoContent();

        $this->assertDatabaseMissing('sessions', ['id' => $login['id']], 'pg_test');

        $this->getJson('/api/v1/me')
            ->assertStatus(401)
            ->assertJsonPath('error.code', 'UNAUTHENTICATED');
    }

    public function test_logout_rotates_the_csrf_token(): void
    {
        $user = $this->createUser('198765432109876543', ['operator_tu']);
        $login = $this->login($user);

        $oldToken = $this->sessionToken($login['id']);

        $response = $this->postJson('/api/v1/auth/logout')->assertNoContent();

        $newId = $response->getCookie(config('session.cookie'))->getValue();

        $this->assertNotSame($oldToken, $this->sessionToken($newId));
    }

    public function test_session_mutations_require_csrf_and_accept_the_xsrf_cookie(): void
    {
        $user = $this->createUser('198765432109876543', ['operator_tu']);
        $login = $this->login($user);

        $xsrf = $login['response']->getCookie('XSRF-TOKEN', false);
        $this->assertNotNull($xsrf);

        // Valid CSRF is normally skipped in the testing environment; disable that bypass.
        $this->app['env'] = 'local';

        try {
            $this->patchJson('/api/v1/me', ['full_name' => 'Blocked'])
                ->assertStatus(419)
                ->assertJsonPath('error.code', 'CSRF_TOKEN_MISMATCH');

            $this->withHeader('X-XSRF-TOKEN', 'not-a-valid-token')
                ->patchJson('/api/v1/me', ['full_name' => 'Blocked'])
                ->assertStatus(419);

            $this->withHeader('X-XSRF-TOKEN', $xsrf->getValue())
                ->patchJson('/api/v1/me', ['full_name' => 'Allowed'])
                ->assertOk()
                ->assertJsonPath('data.full_name', 'Allowed');
        } finally {
            $this->app['env'] = 'testing';
        }

        $this->assertSame('Allowed', $user->fresh()->full_name);
    }

    public function test_login_requires_csrf_when_the_test_bypass_is_disabled(): void
    {
        $user = $this->createUser('198765432109876543', ['operator_tu']);

        $this->app['env'] = 'local';

        try {
            $primer = $this->getJson('/api/v1/me')->assertStatus(401);

            $session = $primer->getCookie(config('session.cookie'), false);
            $xsrf = $primer->getCookie('XSRF-TOKEN', false);

            $this->assertNotNull($session);
            $this->assertNotNull($xsrf);

            $this->withUnencryptedCookie(config('session.cookie'), $session->getValue());

            $credentials = [
                'identity_number' => $user->identity_number,
                'password' => 'secret-password',
            ];

            $this->postJson('/api/v1/auth/login', $credentials)
                ->assertStatus(419)
                ->assertJsonPath('error.code', 'CSRF_TOKEN_MISMATCH');

            $this->withHeader('X-XSRF-TOKEN', $xsrf->getValue())
                ->postJson('/api/v1/auth/login', $credentials)
                ->assertOk();
        } finally {
            $this->app['env'] = 'testing';
        }
    }

    public function test_unauthenticated_requests_receive_a_401_envelope(): void
    {
        $this->getJson('/api/v1/me')
            ->assertStatus(401)
            ->assertJsonPath('error.code', 'UNAUTHENTICATED');

        $this->postJson('/api/v1/auth/logout')
            ->assertStatus(401)
            ->assertJsonPath('error.code', 'UNAUTHENTICATED');
    }

    public function test_profile_update_changes_only_self_editable_fields(): void
    {
        $user = $this->createUser('198765432109876543', ['guru_mapel']);
        $other = $this->createUser('198765432109876544', ['operator_tu']);

        $this->login($user);

        $this->patchJson('/api/v1/me', [
            'full_name' => 'Nama Baru',
            'phone_wa' => '628111222333',
            'identity_number' => $other->identity_number,
            'is_active' => false,
            'roles' => ['super_admin'],
        ])->assertOk()
            ->assertJsonPath('data.full_name', 'Nama Baru')
            ->assertJsonPath('data.phone_wa', '628111222333')
            ->assertJsonPath('data.identity_number', $user->identity_number)
            ->assertJsonPath('data.is_active', true)
            ->assertJsonPath('data.roles', ['guru_mapel']);

        $this->assertSame('198765432109876544', $other->fresh()->identity_number);
        $this->assertTrue($other->fresh()->is_active);
        $this->assertSame('198765432109876543', $user->fresh()->identity_number);
    }

    public function test_profile_read_ignores_other_user_identifiers(): void
    {
        $user = $this->createUser('198765432109876543', ['guru_mapel']);
        $other = $this->createUser('198765432109876544', ['operator_tu']);

        $this->login($user);

        $this->getJson('/api/v1/me?user_id='.$other->id)
            ->assertOk()
            ->assertJsonPath('data.id', $user->id)
            ->assertJsonPath('data.identity_number', $user->identity_number);
    }

    private function sessionToken(string $sessionId): ?string
    {
        $payload = DB::table('sessions')->where('id', $sessionId)->value('payload');

        return $payload === null
            ? null
            : (unserialize(base64_decode($payload))['_token'] ?? null);
    }
}
