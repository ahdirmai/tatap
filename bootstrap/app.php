<?php

use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Route;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        commands: __DIR__.'/../routes/console.php',
        then: function (): void {
            // Health is deliberately outside web middleware: it never starts a session or requires auth.
            Route::get('/health', fn () => response()->json(['status' => 'ok']));
            Route::get('/health/ready', function () {
                $components = [];

                try {
                    DB::connection()->select('select 1');
                    $components['database'] = 'ok';
                } catch (Throwable) {
                    $components['database'] = 'failed';
                }

                try {
                    Cache::store('readiness')->put('readiness', 'ok', 5);
                    $components['valkey'] = Cache::store('readiness')->get('readiness') === 'ok'
                        ? 'ok'
                        : 'failed';
                } catch (Throwable) {
                    $components['valkey'] = 'failed';
                }

                $biometricUrl = (string) config('tatap.biometric.url', '');
                if ($biometricUrl === '') {
                    $components['biometric'] = 'ok';
                } else {
                    try {
                        $response = Http::timeout((int) config('tatap.biometric.timeout', 2))
                            ->get(rtrim($biometricUrl, '/').'/health');
                        $components['biometric'] = $response->successful() ? 'ok' : 'failed';
                    } catch (Throwable) {
                        $components['biometric'] = 'failed';
                    }
                }

                $ready = ! in_array('failed', $components, true);

                return response()->json([
                    'status' => $ready ? 'ok' : 'degraded',
                    'components' => $components,
                ], $ready ? 200 : 503);
            });
        },
    )
    ->withMiddleware(function (Middleware $middleware): void {
        //
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        //
    })->create();
