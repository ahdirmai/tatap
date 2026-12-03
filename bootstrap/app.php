<?php

use App\Http\Controllers\HealthController;
use App\Http\Controllers\ReadinessController;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        commands: __DIR__.'/../routes/console.php',
        then: function (): void {
            // Probes stay outside the web group: no session, CSRF, or DB dependency for liveness.
            // Contract: 03 §4.7. Readiness components: 03 §4.7 + PLAT-02 staged license rule.
            Route::get('/health', HealthController::class);
            Route::get('/health/ready', ReadinessController::class);
        },
    )
    ->withMiddleware(function (Middleware $middleware): void {
        //
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        //
    })->create();
