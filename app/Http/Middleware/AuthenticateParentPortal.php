<?php

namespace App\Http\Middleware;

use App\Models\User;
use App\Support\ApiError;
use App\Support\PortalSession;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Child-scoped parent portal gate (03 §2.2, 12 F-27).
 *
 * The link token is the authority: every request rechecks the source token row
 * (deletion revokes it) and its expiry, plus active parent/child accounts and
 * the student_guardians relationship. Staff session middleware never runs here.
 */
class AuthenticateParentPortal
{
    public function handle(Request $request, Closure $next): Response
    {
        $session = $request->session();
        $parentId = $session->get(PortalSession::PARENT_USER_ID);
        $studentId = $session->get(PortalSession::STUDENT_ID);
        $purpose = $session->get(PortalSession::PURPOSE);
        $tokenId = $session->get(PortalSession::TOKEN_ID);
        $expiresAt = $session->get(PortalSession::EXPIRES_AT);
        $now = now()->getTimestamp();

        if (! is_string($parentId)
            || ! is_string($studentId)
            || ! is_string($tokenId)
            || $purpose !== PortalSession::PURPOSE_PARENT_VIEW
            || ! is_int($expiresAt)
            || $expiresAt <= $now) {
            return $this->reject($request);
        }

        $token = DB::table('magic_link_tokens')->where('id', $tokenId)->first();

        if ($token === null
            || $token->user_id !== $parentId
            || $token->student_id !== $studentId
            || $token->purpose !== PortalSession::PURPOSE_PARENT_VIEW
            || Carbon::parse($token->expires_at)->getTimestamp() <= $now) {
            return $this->reject($request);
        }

        $parent = User::query()->whereKey($parentId)->where('is_active', true)->first();
        $student = User::query()->whereKey($studentId)->where('is_active', true)->first();

        if ($parent === null
            || $student === null
            || ! $parent->hasRole('orang_tua')
            || ! $student->hasRole('siswa')
            || ! $this->isGuardianOf($parentId, $studentId)) {
            return $this->reject($request);
        }

        // Request-scoped principal for the subsequent permission middleware.
        $request->setUserResolver(static fn (): User => $parent);

        return $next($request);
    }

    private function isGuardianOf(string $parentId, string $studentId): bool
    {
        return DB::table('student_guardians')
            ->where('student_id', $studentId)
            ->where('guardian_user_id', $parentId)
            ->exists();
    }

    private function reject(Request $request): Response
    {
        PortalSession::forget($request);

        return ApiError::response('UNAUTHENTICATED', 'Sesi portal tidak valid atau sudah berakhir.', 401);
    }
}
