<?php

namespace App\Http\Controllers;

use App\Services\AuditLogger;
use App\Support\ApiError;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Throwable;

/**
 * Filterable paginated audit log viewer (F-08) and audited 4h super_admin support session (F-07/F-08).
 */
class AuditController extends Controller
{
    private const SUPPORT_DURATION_HOURS = 4;

    public function index(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'action' => ['sometimes', 'nullable', 'string', 'max:60'],
            'entity_type' => ['sometimes', 'nullable', 'string', 'max:50'],
            'entity_id' => ['sometimes', 'nullable', 'string', 'max:120'],
            'actor_id' => ['sometimes', 'nullable', 'uuid'],
            'from' => ['sometimes', 'nullable', 'string', 'max:40'],
            'to' => ['sometimes', 'nullable', 'string', 'max:40'],
            'page' => ['sometimes', 'integer', 'min:1'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
        ]);

        $timezone = (string) (DB::table('school_settings')->where('id', 1)->value('timezone') ?: 'Asia/Jakarta');

        $fromTs = null;
        $toTs = null;

        try {
            if (! empty($validated['from'])) {
                $fromRaw = (string) $validated['from'];
                $fromTs = preg_match('/^\d{4}-\d{2}-\d{2}$/', $fromRaw)
                    ? Carbon::createFromFormat('Y-m-d', $fromRaw, $timezone)->startOfDay()
                    : Carbon::parse($fromRaw);
            }
            if (! empty($validated['to'])) {
                $toRaw = (string) $validated['to'];
                $toTs = preg_match('/^\d{4}-\d{2}-\d{2}$/', $toRaw)
                    ? Carbon::createFromFormat('Y-m-d', $toRaw, $timezone)->endOfDay()
                    : Carbon::parse($toRaw);
            }
        } catch (Throwable) {
            return ApiError::response('VALIDATION_ERROR', 'Format filter tanggal from/to tidak valid.', 422);
        }

        if ($fromTs !== null && $toTs !== null && $fromTs->gt($toTs)) {
            return ApiError::response('VALIDATION_ERROR', 'Rentang tanggal tidak valid: from harus <= to.', 422);
        }

        $query = DB::table('audit_logs as al')
            ->leftJoin('users as u', 'u.id', '=', 'al.actor_id');

        if (! empty($validated['action'])) {
            $query->where('al.action', $validated['action']);
        }
        if (! empty($validated['entity_type'])) {
            $query->where('al.entity_type', $validated['entity_type']);
        }
        if (! empty($validated['entity_id'])) {
            $query->where('al.entity_id', $validated['entity_id']);
        }
        if (! empty($validated['actor_id'])) {
            $query->where('al.actor_id', $validated['actor_id']);
        }
        if ($fromTs !== null) {
            $query->where('al.created_at', '>=', $fromTs);
        }
        if ($toTs !== null) {
            $query->where('al.created_at', '<=', $toTs);
        }

        $page = (int) ($validated['page'] ?? 1);
        $perPage = (int) ($validated['per_page'] ?? 25);
        $total = (clone $query)->count();

        $rows = $query
            ->orderByDesc('al.created_at')
            ->orderByDesc('al.id')
            ->offset(($page - 1) * $perPage)
            ->limit($perPage)
            ->select(
                'al.id',
                'al.actor_id',
                'u.full_name as actor_name',
                'u.identity_number as actor_identity_number',
                'al.action',
                'al.entity_type',
                'al.entity_id',
                'al.before',
                'al.after',
                'al.ip',
                'al.user_agent',
                'al.created_at',
            )
            ->get()
            ->map(static fn (object $row): array => [
                'id' => (int) $row->id,
                'actor_id' => $row->actor_id,
                'actor_name' => $row->actor_name,
                'actor_identity_number' => $row->actor_identity_number,
                'action' => $row->action,
                'entity_type' => $row->entity_type,
                'entity_id' => $row->entity_id,
                'before' => is_string($row->before) ? json_decode($row->before, true) : $row->before,
                'after' => is_string($row->after) ? json_decode($row->after, true) : $row->after,
                'ip' => $row->ip,
                'user_agent' => $row->user_agent,
                'created_at' => Carbon::parse($row->created_at)->toIso8601String(),
            ])
            ->all();

        return response()->json([
            'data' => $rows,
            'meta' => [
                'page' => $page,
                'per_page' => $perPage,
                'total' => $total,
                'last_page' => max(1, (int) ceil($total / $perPage)),
            ],
        ])->header('Cache-Control', 'no-store');
    }

    public function startSupportSession(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'reason' => ['required', 'string', 'min:5', 'max:500'],
            'ticket_ref' => ['sometimes', 'nullable', 'string', 'max:64'],
        ]);

        $actor = $request->user();
        $sessionId = (string) Str::uuid();
        $startedAt = now();
        $expiresAt = $startedAt->copy()->addHours(self::SUPPORT_DURATION_HOURS);

        $sessionData = [
            'session_id' => $sessionId,
            'actor_id' => $actor->id,
            'reason' => trim($validated['reason']),
            'ticket_ref' => isset($validated['ticket_ref']) ? trim((string) $validated['ticket_ref']) : null,
            'started_at' => $startedAt->toIso8601String(),
            'expires_at' => $expiresAt->toIso8601String(),
            'duration_hours' => self::SUPPORT_DURATION_HOURS,
        ];

        Cache::put("tatap:support_session:{$actor->id}", $sessionData, $expiresAt);

        AuditLogger::record(
            actorId: $actor->id,
            action: 'support.session.started',
            entityType: 'support_session',
            entityId: $sessionId,
            before: null,
            after: $sessionData,
            request: $request,
        );

        return response()->json(['data' => $sessionData], 201)
            ->header('Cache-Control', 'no-store');
    }
}
