<?php

// Domain routes are added by their owning feature tasks.
// PLAT-02 adds the real liveness/readiness contract; `/health` is registered
// in bootstrap/app.php for the PLAT-01 bootstrap smoke test.

use App\Http\Controllers\AuthController;
use App\Http\Controllers\PortalSessionController;
use App\Http\Middleware\AuthenticateParentPortal;
use App\Http\Middleware\AuthenticateStaffSession;
use Illuminate\Foundation\Http\Middleware\ValidateCsrfToken;
use Illuminate\Support\Facades\Route;

// The web group already starts the session; ValidateCsrfToken is repeated here
// so the /api/v1 mutation contract is explicit at the route boundary.
Route::prefix('api/v1')->middleware(ValidateCsrfToken::class)->group(function (): void {
    Route::post('auth/login', [AuthController::class, 'login'])->middleware('throttle:login');

    Route::middleware([AuthenticateStaffSession::class, 'permission:profile.manage'])->group(function (): void {
        Route::post('auth/logout', [AuthController::class, 'logout']);
        Route::get('me', [AuthController::class, 'show']);
        Route::patch('me', [AuthController::class, 'update']);
    });

    // Parent portal (03 §2.2, 12 F-27): staff middleware never applies here.
    Route::post('portal/session', [PortalSessionController::class, 'exchange']);

    // Logout stays callable after expiry/revocation so it remains idempotent.
    Route::post('portal/logout', [PortalSessionController::class, 'logout']);

    Route::middleware([AuthenticateParentPortal::class, 'permission:portal.view'])->group(function (): void {
        Route::get('portal/child', [PortalSessionController::class, 'child']);
    });
});

foreach (['tatap_platform_bio_wa.php', 'tatap_data_master.php', 'tatap_academic_eng.php', 'tatap_pages.php'] as $routePartial) {
    $partialPath = __DIR__.'/'.$routePartial;
    if (is_file($partialPath)) {
        require $partialPath;
    }
}
