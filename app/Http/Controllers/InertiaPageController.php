<?php

namespace App\Http\Controllers;

use App\Services\NavigationResolver;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response as InertiaResponse;

/**
 * Serves all 39 canonical TATAP Inertia pages (12_ROUTE_AND_API_MAP.md §2).
 *
 * Authorization is enforced server-side via route middleware + explicit
 * permission checks; pages hydrate from live PostgreSQL state and call
 * canonical /api/v1/* endpoints for mutations and live queries.
 */
class InertiaPageController extends Controller
{
    public function root(Request $request, NavigationResolver $nav): RedirectResponse
    {
        if ($request->user() !== null) {
            return redirect($nav->defaultHomeForUser($request->user()));
        }

        return redirect('/login');
    }

    public function login(Request $request, NavigationResolver $nav): InertiaResponse|RedirectResponse
    {
        if ($request->user() !== null) {
            return redirect($nav->defaultHomeForUser($request->user()));
        }

        return Inertia::render('Login');
    }

    public function appHome(Request $request, NavigationResolver $nav): RedirectResponse
    {
        return redirect($nav->defaultHomeForUser($request->user()));
    }

    public function setup(): InertiaResponse
    {
        return Inertia::render('Setup');
    }

    public function dashboard(): InertiaResponse
    {
        return Inertia::render('ExecutiveDashboard');
    }

    public function operations(): InertiaResponse
    {
        return Inertia::render('OperationsDashboard');
    }

    public function notifications(): InertiaResponse
    {
        return Inertia::render('NotificationsWorkspace');
    }

    public function devices(): InertiaResponse
    {
        return Inertia::render('DevicesWorkspace');
    }

    public function masterIndex(): RedirectResponse
    {
        return redirect('/app/master/students');
    }

    public function master(string $entity): InertiaResponse
    {
        $allowed = [
            'students', 'siswa',
            'teachers', 'guru',
            'classrooms', 'rombel',
            'subjects', 'mapel',
            'schedules', 'jadwal',
            'guardians', 'orang_tua',
            'academic_years', 'tahun_ajaran',
            'violation_types', 'tata_tertib',
            'documents_templates', 'dokumen_template',
        ];
        abort_unless(in_array($entity, $allowed, true), 404);

        return Inertia::render('DataMaster', ['entity' => $entity]);
    }

    public function masterImport(Request $request): InertiaResponse
    {
        return Inertia::render('DapodikImport', [
            'initialEntity' => $request->query('entity', 'SISWA'),
        ]);
    }

    public function masterPromotion(): InertiaResponse
    {
        return Inertia::render('ClassPromotion');
    }

    public function enrollment(): InertiaResponse
    {
        return Inertia::render('BiometricEnrollment');
    }

    public function calendar(Request $request): InertiaResponse
    {
        $user = $request->user();
        $isParentPortal = $user === null && $request->attributes->get('portal_session') !== null;

        return Inertia::render('AcademicCalendar', [
            'canManage' => $user !== null && $user->hasPermission('calendar.manage'),
            'isPortal' => $isParentPortal,
        ]);
    }

    public function inval(Request $request): InertiaResponse
    {
        return Inertia::render('InvalSubstitution', [
            'canManage' => $request->user()?->hasPermission('inval.manage') ?? false,
        ]);
    }

    public function reports(): InertiaResponse
    {
        return Inertia::render('ReportsExport');
    }

    public function settings(): InertiaResponse
    {
        return Inertia::render('SettingsWorkspace');
    }

    public function gate(Request $request): InertiaResponse
    {
        $user = $request->user();

        return Inertia::render('GateMonitor', [
            'canFollowUp' => $user?->hasPermission('attendance.correct.today') ?? false,
            'isSatpamOnly' => $user !== null && $user->roleNames() === ['satpam'],
        ]);
    }

    public function gatePasses(Request $request): InertiaResponse
    {
        $user = $request->user();

        return Inertia::render('GatePasses', [
            'canIssue' => $user?->hasPermission('gatepass.issue') ?? false,
            'canValidate' => $user?->hasPermission('gatepass.validate') ?? false,
        ]);
    }

    public function corrections(Request $request): InertiaResponse
    {
        $user = $request->user();

        return Inertia::render('AttendanceCorrections', [
            'canCorrectHistory' => $user?->hasPermission('attendance.correct.history') ?? false,
        ]);
    }

    public function teaching(): InertiaResponse
    {
        return Inertia::render('TeacherSessions');
    }

    public function teachingSession(string $session): InertiaResponse
    {
        return Inertia::render('LessonAttendance', ['sessionId' => $session]);
    }

    public function teachingClose(string $session): InertiaResponse
    {
        return Inertia::render('TeachingJournalClose', ['sessionId' => $session]);
    }

    public function leave(Request $request): InertiaResponse
    {
        return Inertia::render('LeaveApproval', [
            'canApprove' => $request->user()?->hasPermission('leave.approve') ?? false,
        ]);
    }

    public function leaveNew(): InertiaResponse
    {
        return Inertia::render('StudentLeaveSubmit');
    }

    public function earlyWarning(Request $request): InertiaResponse
    {
        $user = $request->user();

        return Inertia::render('EarlyWarning', [
            'canExport' => $user?->hasPermission('report.export') ?? false,
        ]);
    }

    public function discipline(Request $request): InertiaResponse
    {
        $user = $request->user();

        return Inertia::render('DisciplineRadar', [
            'canManage' => $user?->hasPermission('violation.manage') ?? false,
            'canIssueSp' => $user?->hasPermission('sp.issue') ?? false,
            'canFollowUp' => $user?->hasPermission('bolos.followup') ?? false,
        ]);
    }

    public function documents(Request $request): InertiaResponse
    {
        $user = $request->user();

        return Inertia::render('DocumentsApproval', [
            'canRequest' => $user?->hasPermission('document.request') ?? false,
            'canDecide' => $user?->hasPermission('document.decide') ?? false,
            'initialMode' => $request->query('mode', 'list'),
        ]);
    }

    public function studentCard(): InertiaResponse
    {
        return Inertia::render('StudentCard');
    }

    public function history(): InertiaResponse
    {
        return Inertia::render('StudentHistory');
    }

    public function platformWhatsApp(): InertiaResponse
    {
        return Inertia::render('PlatformWhatsApp');
    }

    public function profile(): InertiaResponse
    {
        return Inertia::render('ProfilePage');
    }

    public function printSheet(Request $request, string $template): InertiaResponse
    {
        $allowed = ['rekap', 'sp', 'gate-pass', 'kartu', 'eksekutif'];
        abort_unless(in_array($template, $allowed, true), 404);

        return Inertia::render('PrintPreview', [
            'template' => $template,
            'refId' => $request->query('id'),
        ]);
    }

    public function portalExchange(Request $request): InertiaResponse
    {
        return Inertia::render('PortalMagicLink', [
            'token' => (string) $request->query('token', ''),
            'screen' => 'exchange',
        ]);
    }

    public function portalHome(): InertiaResponse
    {
        return Inertia::render('PortalMagicLink', ['screen' => 'proof']);
    }

    public function portalLeave(): InertiaResponse
    {
        return Inertia::render('PortalMagicLink', ['screen' => 'leave']);
    }

    public function portalConsent(): InertiaResponse
    {
        return Inertia::render('PortalMagicLink', ['screen' => 'consent']);
    }

    public function portalExpired(): InertiaResponse
    {
        return Inertia::render('PortalMagicLink', ['screen' => 'expired']);
    }

    public function statusError(Request $request): InertiaResponse
    {
        return Inertia::render('StatusError', [
            'code' => (int) $request->query('code', 404),
            'title' => (string) $request->query('title', 'Halaman tidak ditemukan'),
            'message' => (string) $request->query('message', 'Tautan yang Anda buka tidak tersedia atau aksesnya dibatasi.'),
        ]);
    }
}
