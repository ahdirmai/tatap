<?php

namespace App\Http\Middleware;

use App\Support\ApiError;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Fail-closed permission check against persisted role_permissions (03 §2.1).
 */
class RequirePermission
{
    public function handle(Request $request, Closure $next, string $permission): Response
    {
        $user = $request->user();

        if ($user === null) {
            return ApiError::response('UNAUTHENTICATED', 'Sesi tidak valid atau sudah berakhir.', 401);
        }

        if (! $user->hasPermission($permission)) {
            return ApiError::response('FORBIDDEN', 'Anda tidak memiliki izin untuk aksi ini.', 403);
        }

        return $next($request);
    }
}
