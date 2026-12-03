<?php

namespace App\Http\Middleware;

use App\Services\LicenseService;
use App\Support\ApiError;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Blocks administrative mutations with 403 LICENSE_READ_ONLY when the derived
 * license state is READ_ONLY. Never blocks reads or kiosk/gate attendance routes (03 §2.2).
 */
class EnforceLicenseWriteAccess
{
    public function __construct(
        private readonly LicenseService $licenseService,
    ) {}

    public function handle(Request $request, Closure $next): Response
    {
        if ($request->isMethodSafe()) {
            return $next($request);
        }

        if ($request->is('api/v1/kiosk/*') || $request->is('kiosk/*')) {
            return $next($request);
        }

        if ($this->licenseService->isReadOnly()) {
            return ApiError::response(
                'LICENSE_READ_ONLY',
                'Lisensi dalam mode baca-saja. Aktifkan lisensi valid untuk mengubah konfigurasi.',
                403,
            );
        }

        return $next($request);
    }
}
