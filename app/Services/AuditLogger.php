<?php

namespace App\Services;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Canonical audit trail writer for 03 §2 audit_logs (PLAT-08).
 */
final class AuditLogger
{
    /**
     * @param  array<string, mixed>|null  $before
     * @param  array<string, mixed>|null  $after
     */
    public static function record(
        ?string $actorId,
        string $action,
        string $entityType,
        ?string $entityId = null,
        ?array $before = null,
        ?array $after = null,
        ?Request $request = null,
    ): void {
        $req = $request ?? (app()->bound('request') ? request() : null);

        DB::table('audit_logs')->insert([
            'actor_id' => $actorId,
            'action' => mb_substr($action, 0, 60),
            'entity_type' => mb_substr($entityType, 0, 50),
            'entity_id' => $entityId,
            'before' => $before !== null ? json_encode($before, JSON_UNESCAPED_UNICODE) : null,
            'after' => $after !== null ? json_encode($after, JSON_UNESCAPED_UNICODE) : null,
            'ip' => $req?->ip(),
            'user_agent' => $req?->userAgent(),
            'created_at' => now(),
        ]);
    }
}
