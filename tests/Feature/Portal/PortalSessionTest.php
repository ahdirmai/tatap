<?php

namespace Tests\Feature\Portal;

use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;
use Tests\Feature\Auth\AuthTestCase;

/**
 * COM-04: one-use Magic Link exchange into a child-scoped parent portal session.
 *
 * Contract: 03 §2.2/§4.2, 12 §3 F-27, 10 §3.7, 08 ML-01..03.
 *
 *   TATAP_PG_TEST=1 PG_TEST_DATABASE=tatap_test PG_TEST_USERNAME=<role> \
 *   php artisan test tests/Feature/Portal
 */
class PortalSessionTest extends AuthTestCase
{
    private const GENERIC_CODE = 'MAGIC_LINK_INVALID';

    private const GENERIC_MESSAGE = 'Tautan tidak valid atau sudah kedaluwarsa. Minta tautan baru ke sekolah.';

    /**
     * @var array<string, int>
     */
    private array $classrooms = [];

    protected function setUp(): void
    {
        parent::setUp();

        // Time jumps must not race Laravel's probabilistic session GC.
        config(['session.lottery' => [0, 100]]);
    }

    public function test_valid_link_exchanges_once_into_a_child_scoped_portal_session(): void
    {
        [$parent, $student] = $this->parentAndStudent('6287700000001', '0098700078', 'XI IPA 2');
        $link = $this->issueLink($parent, $student);

        $response = $this->postJson('/api/v1/portal/session', ['token' => $link['raw']]);

        $response->assertOk()
            ->assertJsonPath('data.expires_at', fn ($value): bool => Carbon::parse($value)->getTimestamp() === $link['expires_at']->getTimestamp());

        $this->assertStringContainsString('no-store', (string) $response->headers->get('Cache-Control'));

        $this->assertNotNull(
            DB::table('magic_link_tokens')->where('id', $link['id'])->value('used_at'),
            'Exchanged Magic Link must be marked used.',
        );

        $this->adoptSession($response);

        $child = $this->getJson('/api/v1/portal/child')
            ->assertOk()
            ->assertJsonPath('data.child.id', $student->id)
            ->assertJsonPath('data.child.full_name', $student->full_name)
            ->assertJsonPath('data.child.classroom', 'XI IPA 2');

        $this->assertStringContainsString('no-store', (string) $child->headers->get('Cache-Control'));
    }

    public function test_replayed_link_is_rejected_generically_and_opens_no_session(): void
    {
        [$parent, $student] = $this->parentAndStudent();
        $link = $this->issueLink($parent, $student);

        $this->postJson('/api/v1/portal/session', ['token' => $link['raw']])->assertOk();

        // Replay from a different browser session: no portal session may be created.
        $this->flushSession();
        $this->withUnencryptedCookie(config('session.cookie'), str_repeat('r', 40));

        $this->assertGenericFailure($this->postJson('/api/v1/portal/session', ['token' => $link['raw']]));

        $this->getJson('/api/v1/portal/child')->assertStatus(401);

        $this->assertSame(
            1,
            DB::table('magic_link_tokens')->where('id', $link['id'])->whereNotNull('used_at')->count(),
            'A replay must not consume or reopen the token.',
        );
    }

    public function test_unknown_malformed_expired_and_revoked_links_share_one_generic_response(): void
    {
        [$parent, $student] = $this->parentAndStudent('6287700000002', '0098700079', 'XI IPA 3');

        $expired = $this->issueLink($parent, $student, expiresAt: now()->subSecond());
        $revoked = $this->issueLink($parent, $student);
        DB::table('magic_link_tokens')->where('id', $revoked['id'])->delete();

        $requests = [
            ['token' => Str::random(48)],
            ['token' => $expired['raw']],
            ['token' => $revoked['raw']],
            ['token' => ''],
            [],
            ['token' => ['not-a-string']],
            ['token' => str_repeat('x', 600)],
        ];

        foreach ($requests as $payload) {
            $this->assertGenericFailure($this->postJson('/api/v1/portal/session', $payload));
        }
    }

    public function test_inactive_parent_or_child_missing_role_or_missing_guardian_relationship_is_rejected(): void
    {
        $activeParent = $this->parent('6287700000010');
        $activeStudent = $this->student('0098700080', 'XII');

        $inactiveParent = $this->parent('6287700000011', active: false);
        $inactiveStudent = $this->student('0098700081', 'XII', active: false);
        $nonParent = $this->createUser('6287700000012', ['siswa'], password: null);
        $nonStudent = $this->createUser('0098700082', ['operator_tu']);

        $this->linkGuardian($activeStudent, $activeParent);
        $this->linkGuardian($activeStudent, $inactiveParent);
        $this->linkGuardian($inactiveStudent, $activeParent);
        $this->linkGuardian($activeStudent, $nonParent);

        $cases = [
            $this->issueLink($inactiveParent, $activeStudent), // inactive parent
            $this->issueLink($activeParent, $inactiveStudent), // inactive child
            $this->issueLink($nonParent, $activeStudent),       // parent account without orang_tua
            $this->issueLink($activeParent, $nonStudent),       // child account without siswa
            $this->issueLink($activeParent, $this->student('0098700083', 'XII')), // no guardian row
        ];

        foreach ($cases as $link) {
            $this->assertGenericFailure($this->postJson('/api/v1/portal/session', ['token' => $link['raw']]));
        }
    }

    public function test_wrong_purpose_or_missing_student_binding_is_rejected(): void
    {
        [$parent, $student] = $this->parentAndStudent();

        $wrongPurpose = $this->issueLink($parent, $student, purpose: 'STAFF_VIEW');
        $unbound = $this->issueLink($parent, null);

        $this->assertGenericFailure($this->postJson('/api/v1/portal/session', ['token' => $wrongPurpose['raw']]));
        $this->assertGenericFailure($this->postJson('/api/v1/portal/session', ['token' => $unbound['raw']]));
    }

    public function test_client_supplied_student_id_never_changes_the_child_scope(): void
    {
        [$parent, $studentA] = $this->parentAndStudent('6287700000020', '0098700090', 'XI IPA 2');
        [, $studentB] = $this->parentAndStudent('6287700000021', '0098700091', 'XI IPA 3');

        $link = $this->issueLink($parent, $studentA);

        $response = $this->postJson('/api/v1/portal/session', [
            'token' => $link['raw'],
            'student_id' => $studentB->id,
        ])->assertOk();

        $this->adoptSession($response);

        $injected = $this->getJson('/api/v1/portal/child?student_id='.$studentB->id)
            ->assertOk()
            ->assertJsonPath('data.child.id', $studentA->id);

        $body = $injected->getContent();
        $this->assertStringNotContainsString($studentB->id, $body);
        $this->assertStringNotContainsString($studentB->full_name, $body);
    }

    public function test_guardian_with_two_children_can_only_read_the_child_bound_to_the_exchanged_link(): void
    {
        $parent = $this->parent('6287700000030');
        $studentA = $this->student('0012345700', 'X IPA 1');
        $studentB = $this->student('0012345701', 'X IPA 2');
        $this->linkGuardian($studentA, $parent);
        $this->linkGuardian($studentB, $parent);

        $link = $this->issueLink($parent, $studentB);
        $this->adoptSession($this->postJson('/api/v1/portal/session', ['token' => $link['raw']])->assertOk());

        $response = $this->getJson('/api/v1/portal/child')->assertOk()
            ->assertJsonPath('data.child.id', $studentB->id);

        $this->assertStringNotContainsString($studentA->id, $response->getContent());
        $this->assertStringNotContainsString($studentA->full_name, $response->getContent());
    }

    public function test_unrelated_child_link_is_rejected_and_discloses_no_child_data(): void
    {
        [$parent] = $this->parentAndStudent('6287700000040', '0012345710', 'XI');
        $unrelatedChild = $this->student('0012345711', 'XII');

        $link = $this->issueLink($parent, $unrelatedChild);

        $response = $this->postJson('/api/v1/portal/session', ['token' => $link['raw']]);

        $this->assertGenericFailure($response);

        $this->assertStringNotContainsString($unrelatedChild->full_name, $response->getContent());
        $this->assertStringNotContainsString('0012345711', $response->getContent());
    }

    public function test_session_ends_at_the_source_link_expiry_without_staff_idle_or_absolute_limits(): void
    {
        [$parent, $student] = $this->parentAndStudent();
        $link = $this->issueLink($parent, $student, expiresAt: now()->addHours(24));

        $this->adoptSession($this->postJson('/api/v1/portal/session', ['token' => $link['raw']])->assertOk());

        // Portal sessions have no 120-minute idle / 12-hour absolute timeout.
        Carbon::setTestNow(Carbon::now()->addHours(23));

        $this->getJson('/api/v1/portal/child')->assertOk();

        Carbon::setTestNow($link['expires_at']->copy()->addSecond());

        $this->getJson('/api/v1/portal/child')->assertStatus(401);
    }

    public function test_token_revocation_and_account_deactivation_end_an_existing_session(): void
    {
        [$parent, $student] = $this->parentAndStudent('6287700000050', '0012345720', 'XI');
        $link = $this->issueLink($parent, $student);
        $this->adoptSession($this->postJson('/api/v1/portal/session', ['token' => $link['raw']])->assertOk());

        DB::table('magic_link_tokens')->where('id', $link['id'])->delete();
        $this->getJson('/api/v1/portal/child')->assertStatus(401);

        // A fresh link proves inactive parent and child are also rejected per request.
        $second = $this->issueLink($parent, $student);
        $this->adoptSession($this->postJson('/api/v1/portal/session', ['token' => $second['raw']])->assertOk());

        $parent->forceFill(['is_active' => false])->save();
        $this->getJson('/api/v1/portal/child')->assertStatus(401);
    }

    public function test_inactive_child_ends_an_existing_session(): void
    {
        [$parent, $student] = $this->parentAndStudent('6287700000051', '0012345721', 'XI');
        $link = $this->issueLink($parent, $student);
        $this->adoptSession($this->postJson('/api/v1/portal/session', ['token' => $link['raw']])->assertOk());

        $student->forceFill(['is_active' => false])->save();

        $this->getJson('/api/v1/portal/child')->assertStatus(401);
    }

    public function test_logout_is_idempotent_and_clears_only_portal_keys(): void
    {
        $staff = $this->createUser('198765432109876543', ['operator_tu']);
        $this->login($staff);

        [$parent, $student] = $this->parentAndStudent('6287700000060', '0012345730', 'XI');
        $link = $this->issueLink($parent, $student);

        $exchange = $this->postJson('/api/v1/portal/session', ['token' => $link['raw']])->assertOk();
        $this->adoptSession($exchange);
        $sessionId = $this->currentSessionId();

        // Staff auth in the same framework session still works after the portal exchange.
        $this->getJson('/api/v1/me')->assertOk();

        $logout = $this->postJson('/api/v1/portal/logout')->assertNoContent();
        $this->assertStringContainsString('no-store', (string) $logout->headers->get('Cache-Control'));

        $this->getJson('/api/v1/portal/child')->assertStatus(401);

        // Staff session must survive a portal logout.
        $this->getJson('/api/v1/me')->assertOk();

        // Repeated portal logout is still successful.
        $this->postJson('/api/v1/portal/logout')->assertNoContent();

        $this->assertDatabaseHas('sessions', ['id' => $sessionId], 'pg_test');
    }

    public function test_portal_and_staff_authentication_are_isolated(): void
    {
        $staff = $this->createUser('198765432109876543', ['operator_tu']);
        $this->login($staff);

        // A staff session grants nothing on the portal surface.
        $this->getJson('/api/v1/portal/child')->assertStatus(401);

        // A portal-only session grants nothing on the staff surface.
        $this->flushSession();
        $this->withUnencryptedCookie(config('session.cookie'), str_repeat('s', 40));

        [$parent, $student] = $this->parentAndStudent('6287700000070', '0012345740', 'XI');
        $link = $this->issueLink($parent, $student);
        $this->adoptSession($this->postJson('/api/v1/portal/session', ['token' => $link['raw']])->assertOk());

        $this->getJson('/api/v1/portal/child')->assertOk();
        $this->getJson('/api/v1/me')->assertStatus(401);
    }

    public function test_exchange_regenerates_a_client_supplied_session_id(): void
    {
        [$parent, $student] = $this->parentAndStudent();
        $link = $this->issueLink($parent, $student);

        $fixedId = str_repeat('p', 40);
        $this->withUnencryptedCookie(config('session.cookie'), $fixedId);

        $response = $this->postJson('/api/v1/portal/session', ['token' => $link['raw']])->assertOk();

        $newId = $response->getCookie(config('session.cookie'))->getValue();

        $this->assertNotSame($fixedId, $newId);
        $this->assertDatabaseMissing('sessions', ['id' => $fixedId], 'pg_test');
        $this->assertDatabaseHas('sessions', ['id' => $newId], 'pg_test');
    }

    public function test_exchange_requires_csrf_and_accepts_the_xsrf_cookie(): void
    {
        [$parent, $student] = $this->parentAndStudent();
        $link = $this->issueLink($parent, $student);

        // The testing environment bypasses CSRF; disable that bypass to exercise the route.
        $this->app['env'] = 'local';

        try {
            $primer = $this->getJson('/api/v1/portal/child')->assertStatus(401);
            $session = $primer->getCookie(config('session.cookie'), false);
            $xsrf = $primer->getCookie('XSRF-TOKEN', false);

            $this->assertNotNull($session);
            $this->assertNotNull($xsrf);

            $this->withUnencryptedCookie(config('session.cookie'), $session->getValue());

            $this->postJson('/api/v1/portal/session', ['token' => $link['raw']])
                ->assertStatus(419)
                ->assertJsonPath('error.code', 'CSRF_TOKEN_MISMATCH');

            $this->withHeader('X-XSRF-TOKEN', $xsrf->getValue())
                ->postJson('/api/v1/portal/session', ['token' => $link['raw']])
                ->assertOk();
        } finally {
            $this->app['env'] = 'testing';
        }
    }

    public function test_failure_response_leaks_no_token_or_child_or_parent_identity(): void
    {
        [$parent, $student] = $this->parentAndStudent('6287799999999', '0098799999', 'XIII');
        $link = $this->issueLink($parent, $student, expiresAt: now()->subMinute());

        $response = $this->assertGenericFailure(
            $this->postJson('/api/v1/portal/session', ['token' => $link['raw']]),
        );

        $body = $response->getContent();

        $this->assertStringNotContainsString($link['raw'], $body);
        $this->assertStringNotContainsString($parent->full_name, $body);
        $this->assertStringNotContainsString($student->full_name, $body);
        $this->assertStringNotContainsString($student->identity_number, $body);
        $this->assertStringNotContainsString((string) $parent->phone_wa, $body);
    }

    /**
     * @return array{0: User, 1: User}
     */
    private function parentAndStudent(
        string $phone = '6287700000000',
        string $nisn = '0098700070',
        string $classroom = 'XI IPA 1',
    ): array {
        $parent = $this->parent($phone);
        $student = $this->student($nisn, $classroom);
        $this->linkGuardian($student, $parent);

        return [$parent, $student];
    }

    private function parent(string $phone = '6287700000000', bool $active = true): User
    {
        $parent = $this->createUser($phone, ['orang_tua'], password: null, active: $active);
        $parent->forceFill(['phone_wa' => $phone])->saveQuietly();

        return $parent;
    }

    private function student(string $nisn = '0098700070', string $classroom = 'XI IPA 1', bool $active = true): User
    {
        $student = $this->createUser($nisn, ['siswa'], active: $active);
        $student->forceFill(['full_name' => 'Siswa '.$nisn])->saveQuietly();

        $classroomId = $this->classroomId($classroom);

        DB::table('student_profiles')->insert([
            'user_id' => $student->id,
            'classroom_id' => $classroomId,
        ]);

        return $student;
    }

    private function classroomId(string $name): int
    {
        $cached = $this->classrooms[$name] ?? null;

        if ($cached !== null) {
            return $cached;
        }

        $yearId = DB::table('academic_years')->where('name', '2026/2027')->value('id');

        if ($yearId === null) {
            $yearId = DB::table('academic_years')->insertGetId([
                'name' => '2026/2027',
                'starts_on' => '2026-07-01',
                'ends_on' => '2027-06-30',
                'is_active' => true,
            ]);
        }

        $classroomId = DB::table('classrooms')
            ->where('academic_year_id', $yearId)
            ->where('name', $name)
            ->value('id');

        return $this->classrooms[$name] = $classroomId !== null
            ? (int) $classroomId
            : DB::table('classrooms')->insertGetId([
                'academic_year_id' => $yearId,
                'grade_level' => 'XI',
                'name' => $name,
            ]);
    }

    private function linkGuardian(User $student, User $guardian): void
    {
        DB::table('student_guardians')->insert([
            'student_id' => $student->id,
            'guardian_user_id' => $guardian->id,
            'relation' => 'wali',
            'is_primary' => true,
        ]);
    }

    /**
     * @return array{id: string, raw: string, expires_at: Carbon}
     */
    private function issueLink(
        User $parent,
        ?User $student,
        ?Carbon $expiresAt = null,
        string $purpose = 'PARENT_VIEW',
    ): array {
        $raw = 'ml_'.Str::random(48);
        $expiresAt ??= now()->addHours(24);

        $id = DB::table('magic_link_tokens')->insertGetId([
            'user_id' => $parent->id,
            'student_id' => $student?->id,
            'token_hash' => hash('sha256', $raw),
            'purpose' => $purpose,
            'expires_at' => $expiresAt,
        ]);

        return ['id' => $id, 'raw' => $raw, 'expires_at' => $expiresAt];
    }

    private function adoptSession(TestResponse $response): void
    {
        $cookie = $response->getCookie(config('session.cookie'), false);
        $this->assertNotNull($cookie, 'Response did not issue a session cookie.');

        $this->withUnencryptedCookie(config('session.cookie'), $cookie->getValue());
    }

    private function assertGenericFailure(TestResponse $response): TestResponse
    {
        $response->assertStatus(401)
            ->assertJsonPath('error.code', self::GENERIC_CODE)
            ->assertJsonPath('error.message', self::GENERIC_MESSAGE)
            ->assertJsonStructure(['error' => ['code', 'message', 'request_id']]);

        $this->assertStringContainsString('no-store', (string) $response->headers->get('Cache-Control'));

        return $response;
    }

    private function currentSessionId(): string
    {
        return (string) DB::table('sessions')->orderByDesc('last_activity')->value('id');
    }
}
