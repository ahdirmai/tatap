<?php

use App\Http\Controllers\AttendanceCorrectionController;
use App\Http\Controllers\CalendarController;
use App\Http\Controllers\DisciplineController;
use App\Http\Controllers\DocumentRequestController;
use App\Http\Controllers\GateMonitorController;
use App\Http\Controllers\GatePassController;
use App\Http\Controllers\LeaveRequestController;
use App\Http\Controllers\ReportDashboardController;
use App\Http\Controllers\SubstitutionController;
use App\Http\Controllers\TeachingSessionController;
use App\Http\Controllers\VerifyDocumentController;
use App\Http\Middleware\AuthenticateParentPortal;
use App\Http\Middleware\AuthenticateStaffSession;
use Illuminate\Cookie\Middleware\AddQueuedCookiesToResponse;
use Illuminate\Cookie\Middleware\EncryptCookies;
use Illuminate\Foundation\Http\Middleware\ValidateCsrfToken;
use Illuminate\Session\Middleware\StartSession;
use Illuminate\Support\Facades\Route;
use Illuminate\View\Middleware\ShareErrorsFromSession;

/*
|--------------------------------------------------------------------------
| Academic Operations, Discipline, Documents & Reporting API Routes
|--------------------------------------------------------------------------
| Auto-required by routes/web.php. Covers F-04, F-05, F-12..F-14, F-16..F-23,
| F-26, F-28..F-30, plus public /verify/{code} and parent portal D-02/F-26.
*/

Route::prefix('api/v1')->middleware(ValidateCsrfToken::class)->group(function (): void {
    // Staff & Student session-authenticated endpoints.
    Route::middleware(AuthenticateStaffSession::class)->group(function (): void {
        // F-04: Academic Calendar
        Route::get('calendar', [CalendarController::class, 'index']);
        Route::post('calendar', [CalendarController::class, 'store'])->middleware('permission:calendar.manage');
        Route::patch('calendar/{id?}', [CalendarController::class, 'update'])->middleware('permission:calendar.manage');
        Route::delete('calendar/{id?}', [CalendarController::class, 'destroy'])->middleware('permission:calendar.manage');

        // F-05: Substitutions / Inval
        Route::get('substitutions', [SubstitutionController::class, 'index']);
        Route::post('substitutions', [SubstitutionController::class, 'store'])->middleware('permission:inval.manage');
        Route::delete('substitutions/{id}', [SubstitutionController::class, 'destroy'])->middleware('permission:inval.manage');

        // F-13: Gate Monitor & Late Follow-up
        Route::get('gate/feed', [GateMonitorController::class, 'feed'])->middleware('permission:gate.monitor');
        Route::post('gate/reasons', [GateMonitorController::class, 'storeLateReason'])->middleware('permission:attendance.correct.today');
        Route::patch('attendance/{id}/late-followup', [GateMonitorController::class, 'markLateFollowup'])->middleware('permission:attendance.correct.today');

        // F-12: Gate Passes
        Route::get('gate-passes', [GatePassController::class, 'index']);
        Route::post('gate-passes', [GatePassController::class, 'store'])->middleware('permission:gatepass.issue');
        Route::post('gate-passes/{id}/return', [GatePassController::class, 'markReturn']);

        // F-14: Audited Attendance Corrections
        Route::get('attendance/corrections', [AttendanceCorrectionController::class, 'index']);
        Route::post('attendance/corrections', [AttendanceCorrectionController::class, 'store']);

        // F-16 / F-17 / F-18: Teaching Sessions, Lesson Attendance & Anti-Bolos
        Route::get('teacher/sessions', [TeachingSessionController::class, 'index']);
        Route::post('teacher/check-in', [TeachingSessionController::class, 'checkIn'])->middleware('permission:session.open');
        Route::post('teacher/sessions/open', [TeachingSessionController::class, 'open'])->middleware('permission:session.open');
        Route::put('teacher/sessions/{id}/attendance', [TeachingSessionController::class, 'saveAttendance'])->middleware('permission:session.attend');
        Route::post('teacher/sessions/{id}/close', [TeachingSessionController::class, 'close'])->middleware('permission:session.journal');
        Route::get('attendance', [TeachingSessionController::class, 'attendanceList']);

        // F-19 / F-26: Leave Requests
        Route::get('leave-requests', [LeaveRequestController::class, 'index']);
        Route::post('leave-requests', [LeaveRequestController::class, 'store'])->middleware('permission:leave.submit');
        Route::get('leave-requests/{id}/attachment', [LeaveRequestController::class, 'attachment']);
        Route::post('leave-requests/{id}/decide', [LeaveRequestController::class, 'decide'])->middleware('permission:leave.approve');

        // F-18 / F-20 / F-22: Early Warning, Violations, Bolos Follow-up & SP 1-3
        Route::get('early-warning', [DisciplineController::class, 'earlyWarning'])->middleware('permission:earlywarning.view');
        Route::get('violations', [DisciplineController::class, 'violationsIndex']);
        Route::post('violations', [DisciplineController::class, 'storeViolation'])->middleware('permission:violation.manage');
        Route::post('violations/{id}/void', [DisciplineController::class, 'voidViolation'])->middleware('permission:violation.manage');
        Route::post('discipline/followups', [DisciplineController::class, 'storeBolosFollowup'])->middleware('permission:bolos.followup');
        Route::get('warning-letters', [DisciplineController::class, 'warningLettersIndex']);
        Route::post('warning-letters', [DisciplineController::class, 'storeWarningLetter'])->middleware('permission:sp.issue');

        // F-23: School Document Requests & Principal Approval
        Route::get('documents', [DocumentRequestController::class, 'index']);
        Route::post('documents', [DocumentRequestController::class, 'store'])->middleware('permission:document.request');
        Route::post('documents/{id}/decide', [DocumentRequestController::class, 'decide'])->middleware('permission:document.decide');

        // F-21 / F-28 / F-29 / F-30: Reports, History & Dashboards
        Route::get('reports/attendance/export', [ReportDashboardController::class, 'exportAttendance'])->middleware('permission:report.export');
        Route::get('history', [ReportDashboardController::class, 'history'])->middleware('permission:history.view');
        Route::get('dashboard/executive', [ReportDashboardController::class, 'executiveDashboard'])->middleware('permission:dashboard.executive');
        Route::get('dashboard/operations', [ReportDashboardController::class, 'operationalDashboard'])->middleware('permission:dashboard.operational');
    });

    // Parent portal endpoints (D-02 read-only calendar, F-26 child-bound leave requests).
    Route::middleware(AuthenticateParentPortal::class)->group(function (): void {
        Route::get('portal/calendar', [CalendarController::class, 'index'])->middleware('permission:calendar.view');
        Route::get('portal/leave-requests', [LeaveRequestController::class, 'portalIndex'])->middleware('permission:leave.submit');
        Route::post('portal/leave-requests', [LeaveRequestController::class, 'portalStore'])->middleware('permission:leave.submit');
        Route::get('portal/leave-requests/{id}/attachment', [LeaveRequestController::class, 'portalAttachment'])->middleware('permission:leave.submit');
    });
});

// Public PII-free document verification (PRINT-02, 12 §1): no session/auth/CSRF, rate-limited.
Route::get('/verify/{code}', VerifyDocumentController::class)
    ->withoutMiddleware([
        EncryptCookies::class,
        AddQueuedCookiesToResponse::class,
        StartSession::class,
        ShareErrorsFromSession::class,
        ValidateCsrfToken::class,
    ])
    ->middleware('throttle:60,1');
