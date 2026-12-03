<?php

use App\Http\Controllers\HealthController;
use App\Http\Controllers\KioskPageController;
use App\Http\Controllers\ReadinessController;
use App\Http\Middleware\RequirePermission;
use App\Support\ApiError;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Exceptions\ThrottleRequestsException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\HttpException;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        commands: __DIR__.'/../routes/console.php',
        then: function (): void {
            // Probes stay outside the web group: no session, CSRF, or DB dependency for liveness.
            // Contract: 03 §4.7. Readiness components: 03 §4.7 + PLAT-02 staged license rule.
            Route::get('/health', HealthController::class);
            Route::get('/health/ready', ReadinessController::class);
            // Kiosk stays outside the web group: no session, CSRF, or Inertia.
            Route::get('/kiosk', KioskPageController::class)->name('kiosk');
        },
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->alias([
            'permission' => RequirePermission::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->render(function (ValidationException $e, Request $request) {
            if (! $request->is('api/*')) {
                return null;
            }

            return ApiError::response('VALIDATION_ERROR', $e->validator->errors()->first(), 422);
        });

        $exceptions->render(function (ThrottleRequestsException $e, Request $request) {
            if (! $request->is('api/*')) {
                return null;
            }

            return ApiError::response('RATE_LIMITED', 'Terlalu banyak percobaan. Coba lagi nanti.', 429, $e->getHeaders());
        });

        $exceptions->render(function (HttpException $e, Request $request) {
            if (! $request->is('api/*') || $e->getStatusCode() !== 419) {
                return null;
            }

            return ApiError::response('CSRF_TOKEN_MISMATCH', 'Token CSRF tidak valid. Muat ulang halaman.', 419);
        });
    })->create();
