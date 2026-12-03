<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use RuntimeException;

/**
 * Canonical RBAC data from Docs/Development Docs/03 §2.1.
 *
 * Production authorization reads these rows; this class is the single source
 * of truth for the seed. Role ids are stable (SMALLINT PK) and permission
 * names are unique, matching the approved schema.
 */
class CanonicalAuthorizationSeeder extends Seeder
{
    /**
     * @var list<array{id: int, name: string, label: string}>
     */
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
     * Permission name => roles that hold it, exactly as listed in 03 §2.1.
     * "semua peran" (profile.manage, pwa.access) expands to all ten roles.
     *
     * @var array<string, list<string>>
     */
    private const PERMISSION_ROLES = [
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

    public function run(): void
    {
        DB::table('roles')->upsert(self::ROLES, ['id'], ['name', 'label']);

        $permissions = array_map(
            static fn (string $name): array => ['name' => $name],
            array_keys(self::PERMISSION_ROLES),
        );

        DB::table('permissions')->upsert($permissions, ['name'], ['name']);

        $permissionIds = DB::table('permissions')
            ->whereIn('name', array_keys(self::PERMISSION_ROLES))
            ->pluck('id', 'name');

        if ($permissionIds->count() !== count(self::PERMISSION_ROLES)) {
            throw new RuntimeException('Canonical permissions are incomplete after upsert.');
        }

        $roleIds = array_column(self::ROLES, 'id', 'name');

        $assignments = [];

        foreach (self::PERMISSION_ROLES as $permission => $roleNames) {
            foreach ($roleNames as $roleName) {
                $assignments[] = [
                    'role_id' => $roleIds[$roleName],
                    'permission_id' => (int) $permissionIds[$permission],
                ];
            }
        }

        // Remove stale assignments only from canonical roles. Rows for
        // non-canonical roles, and the permissions themselves, are untouched.
        DB::table('role_permissions')
            ->whereIn('role_id', array_values($roleIds))
            ->whereNotIn('permission_id', $permissionIds->map(static fn ($id): int => (int) $id)->values()->all())
            ->delete();

        DB::table('role_permissions')->insertOrIgnore($assignments);
    }
}
