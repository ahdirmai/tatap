<?php

namespace App\Services;

use Carbon\CarbonInterface;
use Illuminate\Database\QueryException;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Throwable;

/**
 * Canonical state transitions for gate_events + attendance_days + parent WA notifications (03 §3.1-3.2).
 */
class GateAttendanceService
{
    private const PROTECTED_DAY_STATUSES = ['SAKIT', 'IZIN', 'DISPENSASI'];

    public function __construct(
        private readonly AttendanceDateResolver $dateResolver,
        private readonly NotificationOutboxService $outbox,
    ) {}

    /**
     * Record a gate event idempotently by `client_event_id`, update `attendance_days`,
     * and enqueue parent WA notification with a fresh 24h one-time Magic Link token.
     *
     * @return array{
     *     duplicate: bool,
     *     gate_event: object,
     *     attendance_day: ?object,
     *     user: array{id: string, name: string, role: string, classroom: ?string},
     *     late_minutes: int,
     *     notifications_enqueued: int
     * }
     */
    public function recordGateEvent(
        string $clientEventId,
        string $userId,
        ?string $deviceId,
        string $direction,
        string $method,
        CarbonInterface $occurredAt,
        ?float $similarity = null,
        ?float $spoofScore = null,
        ?string $capturePath = null,
        ?string $gatePassToken = null,
        bool $syncedOffline = false,
        bool $forceProvisional = false,
    ): array {
        $existing = DB::table('gate_events')
            ->where('client_event_id', $clientEventId)
            ->first();

        if ($existing !== null) {
            return $this->buildExistingResult($existing);
        }

        $settings = DB::table('school_settings')->where('id', 1)->first();
        $timezone = ($settings !== null && is_string($settings->timezone) && $settings->timezone !== '')
            ? $settings->timezone
            : 'Asia/Jakarta';
        $schoolName = ($settings !== null && is_string($settings->school_name) && $settings->school_name !== '')
            ? $settings->school_name
            : 'Sekolah TATAP';

        $localOccurredAt = Carbon::instance($occurredAt)->setTimezone($timezone);
        $attendedOn = $localOccurredAt->format('Y-m-d');
        $schedule = $this->dateResolver->resolve($attendedOn);

        $gatePassId = null;
        $lateMinutes = 0;

        if ($forceProvisional) {
            $eventStatus = 'PROVISIONAL';
        } elseif ($direction === 'IN') {
            if (! $schedule['late_eligible'] || $schedule['late_after_time'] === null) {
                $eventStatus = 'ON_TIME';
            } else {
                $lateCutoff = Carbon::parse($attendedOn.' '.$schedule['late_after_time'], $timezone);
                if ($localOccurredAt->gt($lateCutoff)) {
                    $eventStatus = 'LATE';
                    $lateMinutes = max(1, (int) floor($lateCutoff->diffInSeconds($localOccurredAt) / 60));
                } else {
                    $eventStatus = 'ON_TIME';
                }
            }
        } else {
            // OUT
            $gatePassId = $this->resolveActiveGatePassId($userId, $occurredAt, $gatePassToken);

            if ($schedule['dismissal_time'] === null) {
                $eventStatus = 'NORMAL_LEAVE';
            } else {
                $dismissalCutoff = Carbon::parse($attendedOn.' '.$schedule['dismissal_time'], $timezone);
                $eventStatus = $localOccurredAt->lt($dismissalCutoff) ? 'EARLY_LEAVE' : 'NORMAL_LEAVE';
            }
        }

        $gateEventId = (string) Str::uuid();
        $now = now();
        $occurredAtIso = $occurredAt->toIso8601String();
        $nowIso = $now->toIso8601String();

        try {
            $attendanceDay = DB::transaction(function () use (
                $gateEventId,
                $clientEventId,
                $userId,
                $deviceId,
                $direction,
                $method,
                $eventStatus,
                $similarity,
                $spoofScore,
                $capturePath,
                $gatePassId,
                $attendedOn,
                $occurredAtIso,
                $nowIso,
                $syncedOffline,
                $lateMinutes,
            ): ?object {
                DB::table('gate_events')->insert([
                    'id' => $gateEventId,
                    'client_event_id' => $clientEventId,
                    'user_id' => $userId,
                    'device_id' => $deviceId,
                    'direction' => $direction,
                    'method' => $method,
                    'status' => $eventStatus,
                    'similarity' => $similarity,
                    'spoof_score' => $spoofScore,
                    'capture_path' => $capturePath,
                    'gate_pass_id' => $gatePassId,
                    'attended_on' => $attendedOn,
                    'occurred_at' => $occurredAtIso,
                    'received_at' => $nowIso,
                    'synced_offline' => $syncedOffline,
                    'created_at' => $nowIso,
                ]);

                // 03 §4.5: PROVISIONAL offline events wait for piket review before updating attendance_days.
                if ($eventStatus === 'PROVISIONAL') {
                    return DB::table('attendance_days')
                        ->where('user_id', $userId)
                        ->where('attendance_date', $attendedOn)
                        ->first();
                }

                return $this->upsertAttendanceDay(
                    $userId,
                    $attendedOn,
                    $direction,
                    $eventStatus,
                    $occurredAtIso,
                    $lateMinutes,
                    $nowIso,
                );
            });
        } catch (QueryException $e) {
            if ($e->getCode() === '23505') {
                $raceExisting = DB::table('gate_events')
                    ->where('client_event_id', $clientEventId)
                    ->first();
                if ($raceExisting !== null) {
                    return $this->buildExistingResult($raceExisting);
                }
            }

            throw $e;
        }

        $gateEvent = DB::table('gate_events')->where('id', $gateEventId)->first();
        $userSummary = $this->loadPublicUserSummary($userId);

        $notificationsEnqueued = 0;
        if ($eventStatus !== 'PROVISIONAL') {
            $notificationsEnqueued = $this->enqueueParentNotifications(
                gateEventId: $gateEventId,
                studentId: $userId,
                studentName: $userSummary['name'],
                classroom: $userSummary['classroom'] ?? '-',
                schoolName: $schoolName,
                direction: $direction,
                eventStatus: $eventStatus,
                lateMinutes: $lateMinutes,
                localOccurredAt: $localOccurredAt,
                attendedOn: $attendedOn,
            );
        }

        return [
            'duplicate' => false,
            'gate_event' => $gateEvent,
            'attendance_day' => $attendanceDay,
            'user' => $userSummary,
            'late_minutes' => $lateMinutes,
            'notifications_enqueued' => $notificationsEnqueued,
        ];
    }

    private function upsertAttendanceDay(
        string $userId,
        string $attendedOn,
        string $direction,
        string $eventStatus,
        string $occurredAtIso,
        int $lateMinutes,
        string $nowIso,
    ): object {
        $existing = DB::table('attendance_days')
            ->where('user_id', $userId)
            ->where('attendance_date', $attendedOn)
            ->lockForUpdate()
            ->first();

        $classroomId = DB::table('student_profiles')
            ->where('user_id', $userId)
            ->value('classroom_id');

        if ($direction === 'IN') {
            $targetDayStatus = $eventStatus === 'LATE' ? 'TERLAMBAT' : 'HADIR';

            if ($existing === null) {
                $id = (string) Str::uuid();
                DB::table('attendance_days')->insert([
                    'id' => $id,
                    'user_id' => $userId,
                    'classroom_id' => $classroomId,
                    'attendance_date' => $attendedOn,
                    'day_status' => $targetDayStatus,
                    'departure_status' => 'NONE',
                    'first_in_at' => $occurredAtIso,
                    'last_out_at' => null,
                    'late_minutes' => $lateMinutes,
                    'updated_at' => $nowIso,
                ]);
            } else {
                $updates = ['updated_at' => $nowIso];

                // Never overwrite approved SAKIT/IZIN/DISPENSASI or an existing first_in_at.
                if ($existing->first_in_at === null) {
                    $updates['first_in_at'] = $occurredAtIso;
                }

                if (! in_array($existing->day_status, self::PROTECTED_DAY_STATUSES, true)
                    && in_array($existing->day_status, ['BELUM_HADIR', 'ALPHA'], true)) {
                    $updates['day_status'] = $targetDayStatus;
                    $updates['late_minutes'] = $lateMinutes;
                }

                DB::table('attendance_days')
                    ->where('id', $existing->id)
                    ->update($updates);
            }
        } else {
            $departureStatus = $eventStatus === 'EARLY_LEAVE' ? 'EARLY' : 'NORMAL';

            if ($existing === null) {
                $id = (string) Str::uuid();
                DB::table('attendance_days')->insert([
                    'id' => $id,
                    'user_id' => $userId,
                    'classroom_id' => $classroomId,
                    'attendance_date' => $attendedOn,
                    'day_status' => 'HADIR',
                    'departure_status' => $departureStatus,
                    'first_in_at' => null,
                    'last_out_at' => $occurredAtIso,
                    'late_minutes' => 0,
                    'updated_at' => $nowIso,
                ]);
            } else {
                DB::table('attendance_days')
                    ->where('id', $existing->id)
                    ->update([
                        'last_out_at' => $occurredAtIso,
                        'departure_status' => $departureStatus,
                        'updated_at' => $nowIso,
                    ]);
            }
        }

        return DB::table('attendance_days')
            ->where('user_id', $userId)
            ->where('attendance_date', $attendedOn)
            ->first();
    }

    private function resolveActiveGatePassId(string $userId, CarbonInterface $occurredAt, ?string $token): ?string
    {
        $occurredAtIso = $occurredAt->toIso8601String();

        if ($token !== null && trim($token) !== '') {
            $byToken = DB::table('gate_passes')
                ->where('token_hash', hash('sha256', trim($token)))
                ->where('student_id', $userId)
                ->where('status', 'ACTIVE')
                ->where('valid_from', '<=', $occurredAtIso)
                ->where('valid_until', '>', $occurredAtIso)
                ->value('id');

            if (is_string($byToken)) {
                return $byToken;
            }
        }

        $active = DB::table('gate_passes')
            ->where('student_id', $userId)
            ->where('status', 'ACTIVE')
            ->where('valid_from', '<=', $occurredAtIso)
            ->where('valid_until', '>', $occurredAtIso)
            ->orderByDesc('created_at')
            ->value('id');

        return is_string($active) ? $active : null;
    }

    private function enqueueParentNotifications(
        string $gateEventId,
        string $studentId,
        string $studentName,
        string $classroom,
        string $schoolName,
        string $direction,
        string $eventStatus,
        int $lateMinutes,
        Carbon $localOccurredAt,
        string $attendedOn,
    ): int {
        $templateCode = match (true) {
            $direction === 'IN' && $eventStatus === 'LATE' => 'GATE_LATE',
            $direction === 'IN' => 'GATE_CHECKIN',
            default => 'GATE_CHECKOUT',
        };

        $guardians = DB::table('student_guardians as sg')
            ->join('users as u', 'u.id', '=', 'sg.guardian_user_id')
            ->where('sg.student_id', $studentId)
            ->where('u.is_active', true)
            ->whereNull('u.deleted_at')
            ->whereNotNull('u.phone_wa')
            ->where('u.phone_wa', '!=', '')
            ->orderByDesc('sg.is_primary')
            ->select('u.id', 'u.phone_wa', 'u.full_name')
            ->get();

        if ($guardians->isEmpty()) {
            return 0;
        }

        // Respect explicit revocation of WA_NOTIFICATION consent on the student (03 §6).
        $hasActiveStudentConsent = DB::table('consents')
            ->where('user_id', $studentId)
            ->where('type', 'WA_NOTIFICATION')
            ->whereNull('revoked_at')
            ->exists();

        $hasRevokedStudentConsent = DB::table('consents')
            ->where('user_id', $studentId)
            ->where('type', 'WA_NOTIFICATION')
            ->whereNotNull('revoked_at')
            ->exists();

        if (! $hasActiveStudentConsent && $hasRevokedStudentConsent) {
            return 0;
        }

        $count = 0;
        $baseUrl = rtrim((string) config('app.url', 'http://localhost'), '/');

        foreach ($guardians as $guardian) {
            $hasActiveGuardianConsent = DB::table('consents')
                ->where('user_id', $guardian->id)
                ->where('type', 'WA_NOTIFICATION')
                ->whereNull('revoked_at')
                ->exists();

            $hasRevokedGuardianConsent = DB::table('consents')
                ->where('user_id', $guardian->id)
                ->where('type', 'WA_NOTIFICATION')
                ->whereNotNull('revoked_at')
                ->exists();

            if (! $hasActiveGuardianConsent && $hasRevokedGuardianConsent) {
                continue;
            }

            try {
                $rawToken = bin2hex(random_bytes(32));
                $tokenHash = hash('sha256', $rawToken);
                $now = now();

                DB::table('magic_link_tokens')->insert([
                    'id' => (string) Str::uuid(),
                    'user_id' => $guardian->id,
                    'student_id' => $studentId,
                    'token_hash' => $tokenHash,
                    'purpose' => 'PARENT_VIEW',
                    'expires_at' => $now->copy()->addHours(24),
                    'used_at' => null,
                    'created_at' => $now,
                ]);

                $portalUrl = "{$baseUrl}/portal/masuk?token={$rawToken}";

                $this->outbox->enqueue(
                    recipient: (string) $guardian->phone_wa,
                    templateCode: $templateCode,
                    variables: [
                        'student_name' => $studentName,
                        'classroom' => $classroom,
                        'time' => $localOccurredAt->format('H:i'),
                        'date' => $attendedOn,
                        'status' => $eventStatus,
                        'late_minutes' => (string) $lateMinutes,
                        'school_name' => $schoolName,
                        'portal_url' => $portalUrl,
                    ],
                    dedupeKey: "gate:{$gateEventId}:{$guardian->id}",
                );

                $count++;
            } catch (Throwable) {
                // Notification failures must never block gate attendance recording (02 §4).
            }
        }

        return $count;
    }

    /**
     * Load public-safe kiosk user display fields (NEVER includes identity_number / NISN).
     *
     * @return array{id: string, name: string, role: string, classroom: ?string}
     */
    private function loadPublicUserSummary(string $userId): array
    {
        $row = DB::table('users as u')
            ->leftJoin('student_profiles as sp', 'sp.user_id', '=', 'u.id')
            ->leftJoin('classrooms as c', 'c.id', '=', 'sp.classroom_id')
            ->where('u.id', $userId)
            ->select('u.id', 'u.full_name', 'c.name as classroom')
            ->first();

        $primaryRole = DB::table('user_roles as ur')
            ->join('roles as r', 'r.id', '=', 'ur.role_id')
            ->where('ur.user_id', $userId)
            ->orderBy('r.id')
            ->value('r.name');

        return [
            'id' => (string) ($row?->id ?? $userId),
            'name' => (string) ($row?->full_name ?? ''),
            'role' => is_string($primaryRole) ? $primaryRole : 'siswa',
            'classroom' => $row?->classroom,
        ];
    }

    /**
     * @return array{
     *     duplicate: bool,
     *     gate_event: object,
     *     attendance_day: ?object,
     *     user: array{id: string, name: string, role: string, classroom: ?string},
     *     late_minutes: int,
     *     notifications_enqueued: int
     * }
     */
    private function buildExistingResult(object $existing): array
    {
        $attendanceDay = DB::table('attendance_days')
            ->where('user_id', $existing->user_id)
            ->where('attendance_date', $existing->attended_on)
            ->first();

        return [
            'duplicate' => true,
            'gate_event' => $existing,
            'attendance_day' => $attendanceDay,
            'user' => $this->loadPublicUserSummary((string) $existing->user_id),
            'late_minutes' => (int) ($attendanceDay?->late_minutes ?? 0),
            'notifications_enqueued' => 0,
        ];
    }
}
