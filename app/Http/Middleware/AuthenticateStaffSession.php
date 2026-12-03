<?php

namespace App\Http\Middleware;

use App\Support\ApiError;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\Response;

/**
 * Staff/student session gate: authenticated, active account, idle < 120 minutes,
 * and absolute < 12 hours from login (03 §2.2). Parent portal sessions are a
 * separate child-session mechanism and never pass through this middleware.
 */
class AuthenticateStaffSession
{
    private const IDLE_MINUTES = 120;

    private const ABSOLUTE_HOURS = 12;

    public function handle(Request $request, Closure $next): Response
    {
        $guard = Auth::guard('web');
        $user = $guard->user();

        if ($user === null) {
            return $this->reject($request);
        }

        $session = $request->session();
        $loginAt = $session->get('auth.login_at');
        $lastSeenAt = $session->get('auth.last_seen_at');
        $now = now()->getTimestamp();

        $expired = ! is_int($loginAt)
            || ! is_int($lastSeenAt)
            || $now - $lastSeenAt >= self::IDLE_MINUTES * 60
            || $now - $loginAt >= self::ABSOLUTE_HOURS * 3600;

        if ($expired || ! $user->is_active) {
            return $this->reject($request);
        }

        $session->put('auth.last_seen_at', $now);

        return $next($request);
    }

    private function reject(Request $request): Response
    {
        Auth::guard('web')->logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        if (! $request->is('api/*')) {
            return redirect()->guest('/login');
        }

        return ApiError::response('UNAUTHENTICATED', 'Sesi tidak valid atau sudah berakhir.', 401);
    }
}
