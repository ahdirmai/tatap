<?php

use App\Http\Controllers\InertiaPageController;
use App\Http\Middleware\AuthenticateParentPortal;
use App\Http\Middleware\AuthenticateStaffSession;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

// Public & entry pages
Route::get('/', [InertiaPageController::class, 'root'])->name('home');
Route::get('/login', [InertiaPageController::class, 'login'])->name('login');
Route::get('/status', [InertiaPageController::class, 'statusError'])->name('status.error');

// Parent Magic Link Portal (browser-only, child-scoped, isolated from staff session)
Route::get('/portal/masuk', [InertiaPageController::class, 'portalExchange'])->name('portal.exchange');
Route::get('/portal/keluar', [InertiaPageController::class, 'portalExpired'])->name('portal.expired');
Route::middleware([AuthenticateParentPortal::class, 'permission:portal.view'])->group(function (): void {
    Route::get('/portal', [InertiaPageController::class, 'portalHome'])->name('portal.home');
    Route::get('/portal/izin', [InertiaPageController::class, 'portalLeave'])->name('portal.leave');
    Route::get('/portal/consent', [InertiaPageController::class, 'portalConsent'])->name('portal.consent');
});

// Setup wizard (T2)
Route::middleware([AuthenticateStaffSession::class, 'permission:school.settings'])->group(function (): void {
    Route::get('/setup', [InertiaPageController::class, 'setup'])->name('setup');
});

// Staff & Student Application Pages (/app/*)
Route::prefix('app')->middleware([AuthenticateStaffSession::class])->group(function (): void {
    Route::get('/', [InertiaPageController::class, 'appHome'])->name('app.home');
    Route::get('/profile', [InertiaPageController::class, 'profile'])
        ->middleware('permission:profile.manage');

    Route::get('/dashboard', [InertiaPageController::class, 'dashboard'])
        ->middleware('permission:dashboard.executive');

    Route::get('/operations', [InertiaPageController::class, 'operations'])
        ->middleware('permission:dashboard.operational');

    Route::get('/operations/notifications', [InertiaPageController::class, 'notifications'])
        ->middleware('permission:notification.manage');

    Route::get('/devices', function (Request $request) {
        $user = $request->user();
        // D-04: pure satpam has no /app/devices surface
        if ($user === null || ($user->roleNames() === ['satpam']) || (! $user->hasPermission('device.view') && ! $user->hasPermission('device.manage'))) {
            abort(403);
        }

        return app(InertiaPageController::class)->devices();
    });

    Route::get('/master', [InertiaPageController::class, 'masterIndex']);
    Route::get('/master/impor', [InertiaPageController::class, 'masterImport'])
        ->middleware('permission:master.import');
    Route::get('/master/promosi', function (Request $request) {
        $user = $request->user();
        abort_unless($user && ($user->hasPermission('master.import') || $user->hasPermission('master.manage')), 403);

        return app(InertiaPageController::class)->masterPromotion();
    });
    Route::get('/master/{entity}', function (Request $request, string $entity) {
        $user = $request->user();
        abort_unless($user && ($user->hasPermission('master.view') || $user->hasPermission('master.manage')), 403);

        return app(InertiaPageController::class)->master($entity);
    });

    Route::get('/enrollment', function (Request $request) {
        $user = $request->user();
        abort_unless($user && ($user->hasPermission('enrollment.view') || $user->hasPermission('enrollment.manage')), 403);

        return app(InertiaPageController::class)->enrollment();
    });

    Route::get('/inval', function (Request $request) {
        $user = $request->user();
        abort_unless($user && ($user->hasPermission('inval.view') || $user->hasPermission('inval.manage')), 403);

        return app(InertiaPageController::class)->inval($request);
    });

    Route::get('/reports', [InertiaPageController::class, 'reports'])
        ->middleware('permission:report.export');

    Route::get('/platform/whatsapp', function (Request $request) {
        abort_unless($request->user()?->hasRole('super_admin') ?? false, 403);

        return app(InertiaPageController::class)->platformWhatsApp();
    });

    Route::get('/settings', function (Request $request) {
        $user = $request->user();
        abort_unless(
            $user && (
                $user->hasPermission('school.settings')
                || $user->hasPermission('license.manage')
                || $user->hasPermission('backup.manage')
                || $user->hasPermission('audit.view')
            ),
            403
        );

        return app(InertiaPageController::class)->settings();
    });

    Route::get('/gate', [InertiaPageController::class, 'gate'])
        ->middleware('permission:gate.monitor');

    Route::get('/gate-passes', function (Request $request) {
        $user = $request->user();
        abort_unless(
            $user && ($user->hasPermission('gatepass.issue') || $user->hasPermission('gatepass.validate') || $user->hasPermission('gatepass.view')),
            403
        );

        return app(InertiaPageController::class)->gatePasses($request);
    });

    Route::get('/corrections', function (Request $request) {
        $user = $request->user();
        abort_unless(
            $user && ($user->hasPermission('attendance.correct.today') || $user->hasPermission('attendance.correct.history')),
            403
        );

        return app(InertiaPageController::class)->corrections($request);
    });

    Route::get('/teaching', function (Request $request) {
        $user = $request->user();
        abort_unless($user && ($user->hasPermission('session.open') || $user->hasPermission('session.view')), 403);

        return app(InertiaPageController::class)->teaching();
    });
    Route::get('/teaching/{session}', [InertiaPageController::class, 'teachingSession'])
        ->middleware('permission:session.attend');
    Route::get('/teaching/{session}/close', [InertiaPageController::class, 'teachingClose'])
        ->middleware('permission:session.journal');

    Route::get('/leave', function (Request $request) {
        $user = $request->user();
        abort_unless($user && ($user->hasPermission('leave.view') || $user->hasPermission('leave.approve')), 403);

        return app(InertiaPageController::class)->leave($request);
    });
    Route::get('/leave/new', [InertiaPageController::class, 'leaveNew'])
        ->middleware('permission:leave.submit');

    Route::get('/early-warning', [InertiaPageController::class, 'earlyWarning'])
        ->middleware('permission:earlywarning.view');

    Route::get('/discipline', function (Request $request) {
        $user = $request->user();
        abort_unless(
            $user && (
                $user->hasPermission('violation.view')
                || $user->hasPermission('violation.manage')
                || $user->hasPermission('sp.issue')
                || $user->hasPermission('bolos.followup')
            ),
            403
        );

        return app(InertiaPageController::class)->discipline($request);
    });

    Route::get('/documents', function (Request $request) {
        $user = $request->user();
        abort_unless(
            $user && ($user->hasPermission('document.view') || $user->hasPermission('document.request') || $user->hasPermission('document.decide')),
            403
        );

        return app(InertiaPageController::class)->documents($request);
    });

    Route::get('/card', [InertiaPageController::class, 'studentCard'])
        ->middleware('permission:student.card');

    Route::get('/history', [InertiaPageController::class, 'history'])
        ->middleware('permission:history.view');

    Route::get('/print/{template}', [InertiaPageController::class, 'printSheet']);
});

// D-02 exception: /app/calendar is accessible to staff/student with calendar.view/manage AND parent portal sessions!
Route::get('/app/calendar', function (Request $request) {
    $user = $request->user();
    if ($user !== null) {
        abort_unless($user->hasPermission('calendar.view') || $user->hasPermission('calendar.manage'), 403);

        return app(InertiaPageController::class)->calendar($request);
    }

    // Check child-scoped parent portal session
    if ($request->session()->has('portal.student_id')) {
        $request->attributes->set('portal_session', [
            'student_id' => $request->session()->get('portal.student_id'),
        ]);

        return app(InertiaPageController::class)->calendar($request);
    }

    return redirect('/login');
});
