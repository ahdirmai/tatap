<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Support\ApiError;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;

/**
 * Staff/student authentication (03 §2.2, §4.2; 12 F-32).
 *
 * Parent accounts are rejected here: their only access path is a Magic Link
 * child session, implemented by a separate slice.
 */
class AuthController extends Controller
{
    private const INVALID_CREDENTIALS_MESSAGE = 'Identitas atau kata sandi salah.';

    /**
     * Argon2id hash used only to equalize timing when the account cannot log in.
     */
    private const DUMMY_HASH = '$argon2id$v=19$m=65536,t=4,p=1$NWlkb1YxMVVqYkd3N1pTYg$bZgZId/spO6j+b4p15JrQbdSuaZIfUBWldscZy127Lw';

    public function login(Request $request): JsonResponse
    {
        $credentials = $request->validate([
            'identity_number' => ['required', 'string', 'max:30'],
            'password' => ['required', 'string'],
        ]);

        $user = User::where('identity_number', $credentials['identity_number'])->first();

        if ($user === null
            || $user->password_hash === null
            || ! $user->is_active
            || $user->hasRole('orang_tua')) {
            Hash::check($credentials['password'], self::DUMMY_HASH);

            return ApiError::response('INVALID_CREDENTIALS', self::INVALID_CREDENTIALS_MESSAGE, 401);
        }

        if (! Auth::guard('web')->attempt($credentials, false)) {
            return ApiError::response('INVALID_CREDENTIALS', self::INVALID_CREDENTIALS_MESSAGE, 401);
        }

        $user = Auth::guard('web')->user();
        $now = now();

        $request->session()->put('auth.login_at', $now->getTimestamp());
        $request->session()->put('auth.last_seen_at', $now->getTimestamp());

        $user->forceFill(['last_login_at' => $now])->save();

        return $this->profileResponse($user);
    }

    public function logout(Request $request): Response
    {
        Auth::guard('web')->logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return response()->noContent()->header('Cache-Control', 'no-store');
    }

    public function show(Request $request): JsonResponse
    {
        return $this->profileResponse($request->user());
    }

    public function update(Request $request): JsonResponse
    {
        $data = $request->validate([
            'full_name' => ['sometimes', 'required', 'string', 'max:120'],
            'phone_wa' => ['sometimes', 'nullable', 'string', 'max:20'],
        ]);

        $user = $request->user();
        $user->fill($data)->save();

        return $this->profileResponse($user);
    }

    private function profileResponse(User $user): JsonResponse
    {
        return response()->json([
            'data' => [
                'id' => $user->id,
                'identity_number' => $user->identity_number,
                'full_name' => $user->full_name,
                'photo_path' => $user->photo_path,
                'phone_wa' => $user->phone_wa,
                'is_active' => $user->is_active,
                'last_login_at' => $user->last_login_at?->toIso8601String(),
                'roles' => $user->roleNames(),
                'permissions' => $user->permissionNames(),
            ],
        ])->header('Cache-Control', 'no-store');
    }
}
