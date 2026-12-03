<?php

// Domain routes are added by their owning feature tasks.
// PLAT-02 adds the real liveness/readiness contract; `/health` is registered
// in bootstrap/app.php for the PLAT-01 bootstrap smoke test.

use App\Http\Controllers\AuthController;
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
});
