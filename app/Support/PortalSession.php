<?php

namespace App\Support;

use Illuminate\Http\Request;

/**
 * Server-side parent portal session keys (03 §2.2, 12 F-27).
 *
 * Portal claims live in the same framework session transport as staff auth but
 * under their own namespace and middleware; logout clears only these keys.
 */
final class PortalSession
{
    public const PARENT_USER_ID = 'portal.parent_user_id';

    public const STUDENT_ID = 'portal.student_id';

    public const PURPOSE = 'portal.purpose';

    public const TOKEN_ID = 'portal.token_id';

    public const EXPIRES_AT = 'portal.expires_at';

    public const PURPOSE_PARENT_VIEW = 'PARENT_VIEW';

    /**
     * @return list<string>
     */
    public static function keys(): array
    {
        return [
            self::PARENT_USER_ID,
            self::STUDENT_ID,
            self::PURPOSE,
            self::TOKEN_ID,
            self::EXPIRES_AT,
        ];
    }

    public static function forget(Request $request): void
    {
        $request->session()->forget(self::keys());
    }
}
