<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Support\ApiError;
use App\Support\PortalSession;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * Parent portal Magic Link exchange and child-scoped session (03 §2.2/§4.2, 12 F-27).
 *
 * The posted token is hashed and atomically consumed. The child is whatever the
 * token row binds; a client-supplied student_id is ignored.
 */
class PortalSessionController extends Controller
{
    private const GENERIC_MESSAGE = 'Tautan tidak valid atau sudah kedaluwarsa. Minta tautan baru ke sekolah.';

    public function exchange(Request $request): JsonResponse
    {
        $token = $this->consumeToken($request->input('token'));

        if ($token === null
            || $token->purpose !== PortalSession::PURPOSE_PARENT_VIEW
            || $token->student_id === null) {
            return $this->invalid();
        }

        $parent = User::query()->whereKey($token->user_id)->where('is_active', true)->first();
        $student = User::query()->whereKey($token->student_id)->where('is_active', true)->first();

        if ($parent === null
            || $student === null
            || ! $parent->hasRole('orang_tua')
            || ! $student->hasRole('siswa')
            || ! $this->isGuardianOf($parent->id, $student->id)) {
            return $this->invalid();
        }

        $expiresAt = Carbon::parse($token->expires_at);

        $request->session()->regenerate();
        $request->session()->put([
            PortalSession::PARENT_USER_ID => $parent->id,
            PortalSession::STUDENT_ID => $student->id,
            PortalSession::PURPOSE => PortalSession::PURPOSE_PARENT_VIEW,
            PortalSession::TOKEN_ID => $token->id,
            PortalSession::EXPIRES_AT => $expiresAt->getTimestamp(),
        ]);

        return response()
            ->json(['data' => ['expires_at' => $expiresAt->toIso8601String()]])
            ->header('Cache-Control', 'no-store');
    }

    public function child(Request $request): JsonResponse
    {
        $child = DB::table('users as u')
            ->leftJoin('student_profiles as sp', 'sp.user_id', '=', 'u.id')
            ->leftJoin('classrooms as c', 'c.id', '=', 'sp.classroom_id')
            ->where('u.id', $request->session()->get(PortalSession::STUDENT_ID))
            ->where('u.is_active', true)
            ->whereNull('u.deleted_at')
            ->select('u.id', 'u.full_name', 'c.name as classroom')
            ->first();

        if ($child === null) {
            return ApiError::response('UNAUTHENTICATED', 'Sesi portal tidak valid atau sudah berakhir.', 401);
        }

        $timezone = (string) (DB::table('school_settings')->where('id', 1)->value('timezone') ?: 'Asia/Jakarta');
        $today = Carbon::now($timezone)->toDateString();
        $gateEvent = DB::table('gate_events')
            ->where('user_id', $child->id)
            ->where('attended_on', $today)
            ->orderByDesc('occurred_at')
            ->first(['direction', 'status', 'occurred_at']);

        return response()
            ->json([
                'data' => [
                    'child' => [
                        'id' => $child->id,
                        'full_name' => $child->full_name,
                        'classroom' => $child->classroom,
                    ],
                    'gate_today' => $gateEvent === null ? null : [
                        'direction' => $gateEvent->direction,
                        'status' => $gateEvent->status,
                        'occurred_at' => Carbon::parse($gateEvent->occurred_at)->toIso8601String(),
                    ],
                ],
            ])
            ->header('Cache-Control', 'no-store');
    }

    public function logout(Request $request): Response
    {
        PortalSession::forget($request);

        return response()->noContent()->header('Cache-Control', 'no-store');
    }

    /**
     * Consume the raw token exactly once (atomic under concurrent requests).
     */
    private function consumeToken(mixed $raw): ?object
    {
        if (! is_string($raw) || $raw === '' || strlen($raw) > 512) {
            return null;
        }

        $now = now();

        return DB::selectOne(
            'UPDATE magic_link_tokens
             SET used_at = ?
             WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?
             RETURNING id, user_id, student_id, purpose, expires_at',
            [$now, hash('sha256', $raw), $now],
        );
    }

    private function isGuardianOf(string $parentId, string $studentId): bool
    {
        return DB::table('student_guardians')
            ->where('student_id', $studentId)
            ->where('guardian_user_id', $parentId)
            ->exists();
    }

    private function invalid(): JsonResponse
    {
        return ApiError::response('MAGIC_LINK_INVALID', self::GENERIC_MESSAGE, 401);
    }
}
