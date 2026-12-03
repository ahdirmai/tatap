<?php

namespace Tests\Feature\Auth;

class RbacPermissionTest extends AuthTestCase
{
    public function test_permission_names_match_the_canonical_matrix_for_a_role(): void
    {
        $user = $this->createUser('198765432109876543', ['guru_bk']);

        $expected = [
            'attendance.view',
            'bolos.followup',
            'bolos.view',
            'calendar.view',
            'document.request',
            'document.view',
            'earlywarning.view',
            'gate.monitor',
            'gatepass.view',
            'history.view',
            'leave.view',
            'master.view',
            'profile.manage',
            'pwa.access',
            'sp.issue',
            'violation.manage',
        ];

        $this->assertSame($expected, $user->permissionNames());
    }

    public function test_multiple_roles_are_unioned(): void
    {
        $user = $this->createUser('198765432109876543', ['wali_kelas', 'guru_piket']);

        $this->assertTrue($user->hasPermission('leave.approve'));        // wali_kelas only
        $this->assertTrue($user->hasPermission('inval.manage'));         // guru_piket only
        $this->assertTrue($user->hasPermission('attendance.correct.today')); // both
        $this->assertTrue($user->hasPermission('master.view'));          // wali_kelas only
        $this->assertFalse($user->hasPermission('audit.view'));
        $this->assertFalse($user->hasPermission('student.card'));
    }

    public function test_unassigned_and_noncanonical_permissions_are_denied(): void
    {
        $user = $this->createUser('198765432109876543', ['siswa']);

        $this->assertTrue($user->hasPermission('profile.manage'));
        $this->assertFalse($user->hasPermission('master.manage'));
        $this->assertFalse($user->hasPermission('not.a.permission'));
    }

    public function test_authenticated_user_without_roles_is_forbidden_by_permission_middleware(): void
    {
        $user = $this->createUser('198765432109876543');

        $this->login($user);

        $this->getJson('/api/v1/me')
            ->assertStatus(403)
            ->assertJsonPath('error.code', 'FORBIDDEN');
    }

    public function test_permission_middleware_allows_a_canonical_holder_to_read_own_profile(): void
    {
        $user = $this->createUser('198765432109876543', ['operator_tu']);

        $this->login($user);

        $this->getJson('/api/v1/me')
            ->assertOk()
            ->assertJsonPath('data.id', $user->id);
    }
}
