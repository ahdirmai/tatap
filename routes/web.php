<?php

// Domain routes are added by their owning feature tasks.
// PLAT-02 adds the real liveness/readiness contract; `/health` is registered
// in bootstrap/app.php for the PLAT-01 bootstrap smoke test.

use App\Http\Controllers\AuthController;
use App\Http\Middleware\AuthenticateStaffSession;
use Illuminate\Support\Facades\Route;

Route::prefix('api/v1')->group(function (): void {
    Route::post('auth/login', [AuthController::class, 'login'])->middleware('throttle:login');

    Route::middleware([AuthenticateStaffSession::class, 'permission:profile.manage'])->group(function (): void {
        Route::post('auth/logout', [AuthController::class, 'logout']);
        Route::get('me', [AuthController::class, 'show']);
        Route::patch('me', [AuthController::class, 'update']);
    });
});
