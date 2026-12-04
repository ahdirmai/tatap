<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Support\Facades\DB;

/**
 * Server-side navigation allowlist resolver (10 §2, UI-ADR-012, 12 §2.1, D-02..D-06).
 *
 * The frontend never derives navigation from roles or permissions; it only
 * renders the ordered allowlist returned by this resolver.
 */
final class NavigationResolver
{
    /**
     * @return list<array{id: string, href: string, badge?: int}>
     */
    public function forUser(User $user): array
    {
        $roles = $user->roleNames();
        $perms = array_flip($user->permissionNames());
        $links = [];

        $add = static function (string $id, string $href, ?int $badge = null) use (&$links): void {
            foreach ($links as $existing) {
                if ($existing['id'] === $id) {
                    return;
                }
            }
            $item = ['id' => $id, 'href' => $href];
            if ($badge !== null && $badge > 0) {
                $item['badge'] = $badge;
            }
            $links[] = $item;
        };

        $pendingDocs = isset($perms['document.decide'])
            ? DB::table('document_requests')->where('status', 'PENDING')->count()
            : 0;

        $pendingLeaves = isset($perms['leave.approve'])
            ? DB::table('leave_requests')->where('status', 'PENDING')->count()
            : 0;

        $bolosCount = (isset($perms['bolos.followup']) || isset($perms['violation.manage']))
            ? DB::table('lesson_attendances')->where('status', 'BOLOS_JP')->count()
            : 0;

        // Per-role canonical allowlist (10 §2 & 12 §2.1):
        foreach ($roles as $role) {
            match ($role) {
                'super_admin' => (function () use ($add): void {
                    $add('operations', '/app/operations');
                    $add('devices', '/app/devices');
                    $add('platform-wa', '/app/platform/whatsapp');
                    $add('settings', '/app/settings');
                })(),
                'operator_tu' => (function () use ($add): void {
                    $add('operations', '/app/operations');
                    $add('master', '/app/master/students');
                    $add('enrollment', '/app/enrollment');
                    $add('calendar', '/app/calendar');
                    $add('inval', '/app/inval');
                    $add('devices', '/app/devices');
                    $add('reports', '/app/reports');
                    $add('settings', '/app/settings');
                })(),
                'kepala_sekolah' => (function () use ($add, $pendingDocs): void {
                    $add('dashboard', '/app/dashboard');
                    $add('documents', '/app/documents', $pendingDocs);
                    $add('early-warning', '/app/early-warning');
                    $add('gate', '/app/gate');
                    $add('corrections', '/app/corrections');
                    $add('calendar', '/app/calendar');
                    $add('reports', '/app/reports');
                })(),
                'guru_piket' => (function () use ($add): void {
                    $add('gate', '/app/gate');
                    $add('gate-passes', '/app/gate-passes');
                    $add('corrections', '/app/corrections');
                    $add('inval', '/app/inval');
                    $add('calendar', '/app/calendar');
                    $add('kiosk', '/kiosk');
                })(),
                'guru_bk' => (function () use ($add, $bolosCount): void {
                    $add('discipline', '/app/discipline', $bolosCount);
                    $add('early-warning', '/app/early-warning');
                    $add('gate', '/app/gate');
                    $add('calendar', '/app/calendar');
                })(),
                'wali_kelas' => (function () use ($add, $pendingLeaves): void {
                    $add('leave', '/app/leave', $pendingLeaves);
                    $add('early-warning', '/app/early-warning');
                    $add('teaching', '/app/teaching');
                    $add('gate', '/app/gate');
                    $add('corrections', '/app/corrections');
                    $add('calendar', '/app/calendar');
                })(),
                'guru_mapel' => (function () use ($add): void {
                    $add('teaching', '/app/teaching');
                    $add('calendar', '/app/calendar');
                })(),
                'satpam' => (function () use ($add): void {
                    // D-04: satpam never receives /app/devices or diagnostic nav.
                    $add('gate', '/app/gate');
                    $add('gate-passes', '/app/gate-passes');
                    $add('kiosk', '/kiosk');
                })(),
                'siswa' => (function () use ($add): void {
                    $add('card', '/app/card');
                    $add('leave-new', '/app/leave/new');
                    $add('history', '/app/history');
                    $add('calendar', '/app/calendar');
                })(),
                default => null,
            };
        }

        // Enforce D-02 explicit calendar.view allowlist for non-parent staff/student
        if (isset($perms['calendar.view']) && ! in_array('orang_tua', $roles, true)) {
            $add('calendar', '/app/calendar');
        }

        // Enforce D-05 explicit early-warning allowlist
        if (isset($perms['earlywarning.view'])) {
            $add('early-warning', '/app/early-warning');
        }

        return $links;
    }

    public function defaultHomeForUser(User $user): string
    {
        $roles = $user->roleNames();

        foreach (['operator_tu', 'super_admin', 'kepala_sekolah', 'guru_piket', 'guru_bk', 'wali_kelas', 'guru_mapel', 'satpam', 'siswa'] as $priorityRole) {
            if (in_array($priorityRole, $roles, true)) {
                return match ($priorityRole) {
                    'operator_tu', 'super_admin' => '/app/operations',
                    'kepala_sekolah' => '/app/dashboard',
                    'guru_piket', 'satpam' => '/app/gate',
                    'guru_bk' => '/app/discipline',
                    'wali_kelas' => '/app/leave',
                    'guru_mapel' => '/app/teaching',
                    'siswa' => '/app/card',
                };
            }
        }

        return '/app/operations';
    }
}
