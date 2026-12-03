<?php

namespace App\Http\Controllers;

use App\Services\AttendanceDateResolver;
use App\Services\AuditLogger;
use App\Support\ApiError;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/**
 * Academic calendar overrides & schedule-window resolution (F-04, CAL-01, D-02).
 *
 * Mounted on both staff/student `/api/v1/calendar` and parent portal `/api/v1/portal/calendar`
 * (read-only for `calendar.view`, read/write for `calendar.manage`).
 */
class CalendarController extends Controller
{
    private const TYPES = ['SCHOOL_DAY', 'HOLIDAY', 'EVENT', 'EXAM'];

    private const TIME_REGEX = '/^([01]\d|2[0-3]):[0-5]\d$/';

    public function __construct(
        private readonly AttendanceDateResolver $resolver,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        if ($user === null || (! $user->hasPermission('calendar.view') && ! $user->hasPermission('calendar.manage'))) {
            return ApiError::response('FORBIDDEN', 'Anda tidak memiliki izin untuk melihat kalender akademik.', 403);
        }

        $validated = $request->validate([
            'month' => ['sometimes', 'string', 'regex:/^\d{4}-(0[1-9]|1[0-2])$/'],
            'date' => ['sometimes', 'date_format:Y-m-d'],
            'from' => ['sometimes', 'date_format:Y-m-d'],
            'to' => ['sometimes', 'date_format:Y-m-d'],
            'type' => ['sometimes', 'string', Rule::in(self::TYPES)],
            'page' => ['sometimes', 'integer', 'min:1'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
        ]);

        $from = $validated['from'] ?? null;
        $to = $validated['to'] ?? null;

        if (isset($validated['month']) && $from === null && $to === null) {
            $monthStart = Carbon::createFromFormat('Y-m-d', $validated['month'].'-01')->startOfMonth();
            $from = $monthStart->toDateString();
            $to = $monthStart->copy()->endOfMonth()->toDateString();
        }

        if ($from !== null && $to !== null && $from > $to) {
            return ApiError::response('VALIDATION_ERROR', 'Parameter tanggal "from" tidak boleh melebihi "to".', 422);
        }

        $query = DB::table('academic_calendar');

        if (isset($validated['date'])) {
            $query->where('date', $validated['date']);
        } else {
            if ($from !== null) {
                $query->where('date', '>=', $from);
            }
            if ($to !== null) {
                $query->where('date', '<=', $to);
            }
        }

        if (isset($validated['type'])) {
            $query->where('type', $validated['type']);
        }

        $page = (int) ($validated['page'] ?? 1);
        $perPage = (int) ($validated['per_page'] ?? 50);
        $total = (clone $query)->count();

        $rows = $query
            ->orderBy('date')
            ->forPage($page, $perPage)
            ->get()
            ->map(fn (object $row): array => $this->formatRow($row))
            ->values()
            ->all();

        $resolved = $this->resolveRange($validated['date'] ?? null, $from, $to, $rows);

        return response()->json([
            'data' => $rows,
            'resolved' => $resolved,
            'meta' => [
                'page' => $page,
                'per_page' => $perPage,
                'total' => $total,
            ],
        ])->header('Cache-Control', 'no-store');
    }

    public function store(Request $request): JsonResponse
    {
        $user = $request->user();

        $validated = $request->validate([
            'date' => ['required_without:dates', 'date_format:Y-m-d'],
            'dates' => ['required_without:date', 'array', 'min:1', 'max:62'],
            'dates.*' => ['required', 'date_format:Y-m-d'],
            'type' => ['required', 'string', Rule::in(self::TYPES)],
            'gate_open_time' => ['nullable', 'string', 'regex:'.self::TIME_REGEX],
            'late_after_time' => ['nullable', 'string', 'regex:'.self::TIME_REGEX],
            'dismissal_time' => ['nullable', 'string', 'regex:'.self::TIME_REGEX],
            'note' => ['nullable', 'string', 'max:500'],
        ]);

        $idempotencyKey = $request->header('Idempotency-Key');
        $cacheKey = null;
        if (is_string($idempotencyKey) && $idempotencyKey !== '' && strlen($idempotencyKey) <= 128) {
            $cacheKey = 'idempotency:calendar:'.$user->id.':'.hash('sha256', $idempotencyKey);
            $cached = Cache::get($cacheKey);
            if (is_array($cached) && isset($cached['status'], $cached['body'])) {
                return response()->json($cached['body'], (int) $cached['status'])
                    ->header('Cache-Control', 'no-store');
            }
        }

        $isMulti = array_key_exists('dates', $validated);
        $targetDates = $isMulti
            ? array_values(array_unique($validated['dates']))
            : [$validated['date']];

        $type = $validated['type'];
        $gateOpen = $type === 'HOLIDAY' ? null : ($validated['gate_open_time'] ?? null);
        $lateAfter = $type === 'HOLIDAY' ? null : ($validated['late_after_time'] ?? null);
        $dismissal = $type === 'HOLIDAY' ? null : ($validated['dismissal_time'] ?? null);
        $note = $validated['note'] ?? null;

        $savedRows = [];
        $resolvedRows = [];
        $warnings = [];
        $anyCreated = false;

        DB::transaction(function () use (
            $targetDates,
            $type,
            $gateOpen,
            $lateAfter,
            $dismissal,
            $note,
            $user,
            $request,
            &$savedRows,
            &$resolvedRows,
            &$warnings,
            &$anyCreated
        ): void {
            foreach ($targetDates as $date) {
                $existing = DB::table('academic_calendar')->where('date', $date)->first();
                $before = $existing !== null ? $this->formatRow($existing) : null;

                if ($existing === null) {
                    $id = DB::table('academic_calendar')->insertGetId([
                        'date' => $date,
                        'type' => $type,
                        'gate_open_time' => $gateOpen,
                        'late_after_time' => $lateAfter,
                        'dismissal_time' => $dismissal,
                        'note' => $note,
                    ]);
                    $anyCreated = true;
                    $fresh = DB::table('academic_calendar')->where('id', $id)->first();
                } else {
                    DB::table('academic_calendar')->where('id', $existing->id)->update([
                        'type' => $type,
                        'gate_open_time' => $gateOpen,
                        'late_after_time' => $lateAfter,
                        'dismissal_time' => $dismissal,
                        'note' => $note,
                    ]);
                    $fresh = DB::table('academic_calendar')->where('id', $existing->id)->first();
                }

                $formatted = $this->formatRow($fresh);
                $savedRows[] = $formatted;
                $resolvedRows[] = $this->resolver->resolve($date);

                foreach ($this->detectRosterConflicts($date, $type, $gateOpen, $dismissal) as $warning) {
                    $warnings[] = $warning;
                }

                AuditLogger::record(
                    $user->id,
                    $existing === null ? 'calendar.create' : 'calendar.update',
                    'academic_calendar',
                    (string) $fresh->id,
                    $before,
                    $formatted,
                    $request,
                );
            }
        });

        $status = $anyCreated ? 201 : 200;
        $body = [
            'data' => $isMulti ? $savedRows : $savedRows[0],
            'resolved' => $isMulti ? $resolvedRows : $resolvedRows[0],
            'warnings' => $warnings,
        ];

        if ($cacheKey !== null) {
            Cache::put($cacheKey, ['status' => $status, 'body' => $body], now()->addHours(24));
        }

        return response()->json($body, $status)->header('Cache-Control', 'no-store');
    }

    public function update(Request $request, ?string $id = null): JsonResponse
    {
        $user = $request->user();

        $rules = [
            'type' => ['sometimes', 'required', 'string', Rule::in(self::TYPES)],
            'gate_open_time' => ['sometimes', 'nullable', 'string', 'regex:'.self::TIME_REGEX],
            'late_after_time' => ['sometimes', 'nullable', 'string', 'regex:'.self::TIME_REGEX],
            'dismissal_time' => ['sometimes', 'nullable', 'string', 'regex:'.self::TIME_REGEX],
            'note' => ['sometimes', 'nullable', 'string', 'max:500'],
        ];

        if ($id === null) {
            $rules['date'] = ['required', 'date_format:Y-m-d'];
        }

        $validated = $request->validate($rules);

        $updatableKeys = ['type', 'gate_open_time', 'late_after_time', 'dismissal_time', 'note'];
        $hasUpdates = false;
        foreach ($updatableKeys as $key) {
            if ($request->exists($key)) {
                $hasUpdates = true;
                break;
            }
        }

        if (! $hasUpdates) {
            return ApiError::response('VALIDATION_ERROR', 'Minimal satu field kalender harus dikirim untuk pembaruan.', 422);
        }

        $existing = $this->findCalendarRow($id, $validated['date'] ?? null);
        if ($existing === null) {
            return ApiError::response('CALENDAR_NOT_FOUND', 'Override kalender tidak ditemukan.', 404);
        }

        $before = $this->formatRow($existing);
        $newType = $validated['type'] ?? $existing->type;

        $patch = ['type' => $newType];
        if ($newType === 'HOLIDAY') {
            $patch['gate_open_time'] = null;
            $patch['late_after_time'] = null;
            $patch['dismissal_time'] = null;
        } else {
            foreach (['gate_open_time', 'late_after_time', 'dismissal_time'] as $timeField) {
                if ($request->exists($timeField)) {
                    $patch[$timeField] = $validated[$timeField] ?? null;
                }
            }
        }

        if ($request->exists('note')) {
            $patch['note'] = $validated['note'] ?? null;
        }

        DB::table('academic_calendar')->where('id', $existing->id)->update($patch);
        $fresh = DB::table('academic_calendar')->where('id', $existing->id)->first();
        $formatted = $this->formatRow($fresh);

        AuditLogger::record(
            $user->id,
            'calendar.update',
            'academic_calendar',
            (string) $fresh->id,
            $before,
            $formatted,
            $request,
        );

        return response()->json([
            'data' => $formatted,
            'resolved' => $this->resolver->resolve($fresh->date),
            'warnings' => $this->detectRosterConflicts(
                $fresh->date,
                $fresh->type,
                $formatted['gate_open_time'],
                $formatted['dismissal_time'],
            ),
        ])->header('Cache-Control', 'no-store');
    }

    public function destroy(Request $request, ?string $id = null): JsonResponse|Response
    {
        $user = $request->user();

        if ($id !== null) {
            if (ctype_digit($id)) {
                $existing = DB::table('academic_calendar')->where('id', (int) $id)->first();
                if ($existing === null) {
                    return ApiError::response('CALENDAR_NOT_FOUND', 'Override kalender tidak ditemukan.', 404);
                }
            } elseif (preg_match('/^\d{4}-\d{2}-\d{2}$/', $id) === 1) {
                $existing = DB::table('academic_calendar')->where('date', $id)->first();
                if ($existing === null) {
                    return response()->noContent()->header('Cache-Control', 'no-store');
                }
            } else {
                return ApiError::response('VALIDATION_ERROR', 'Identifier kalender tidak valid.', 422);
            }
        } else {
            $validated = $request->validate([
                'date' => ['required', 'date_format:Y-m-d'],
            ]);
            $existing = DB::table('academic_calendar')->where('date', $validated['date'])->first();
            if ($existing === null) {
                return response()->noContent()->header('Cache-Control', 'no-store');
            }
        }

        $before = $this->formatRow($existing);
        DB::table('academic_calendar')->where('id', $existing->id)->delete();

        AuditLogger::record(
            $user->id,
            'calendar.delete',
            'academic_calendar',
            (string) $existing->id,
            $before,
            null,
            $request,
        );

        return response()->noContent()->header('Cache-Control', 'no-store');
    }

    private function findCalendarRow(?string $id, ?string $date): ?object
    {
        if ($id !== null) {
            if (ctype_digit($id)) {
                return DB::table('academic_calendar')->where('id', (int) $id)->first();
            }

            if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $id) === 1) {
                return DB::table('academic_calendar')->where('date', $id)->first();
            }

            return null;
        }

        if ($date !== null) {
            return DB::table('academic_calendar')->where('date', $date)->first();
        }

        return null;
    }

    /**
     * @return array{id: int, date: string, type: string, gate_open_time: ?string, late_after_time: ?string, dismissal_time: ?string, note: ?string}
     */
    private function formatRow(object $row): array
    {
        $isHoliday = $row->type === 'HOLIDAY';

        return [
            'id' => (int) $row->id,
            'date' => (string) $row->date,
            'type' => (string) $row->type,
            'gate_open_time' => $isHoliday ? null : $this->normalizeTime($row->gate_open_time),
            'late_after_time' => $isHoliday ? null : $this->normalizeTime($row->late_after_time),
            'dismissal_time' => $isHoliday ? null : $this->normalizeTime($row->dismissal_time),
            'note' => $row->note,
        ];
    }

    private function normalizeTime(?string $value): ?string
    {
        if ($value === null || $value === '') {
            return null;
        }

        return preg_match('/^\d{2}:\d{2}/', $value) ? substr($value, 0, 5) : $value;
    }

    /**
     * @param  list<array<string, mixed>>  $rows
     * @return list<array<string, mixed>>
     */
    private function resolveRange(?string $date, ?string $from, ?string $to, array $rows): array
    {
        if ($date !== null) {
            return [$this->resolver->resolve($date)];
        }

        if ($from !== null && $to !== null) {
            $start = Carbon::createFromFormat('Y-m-d', $from);
            $end = Carbon::createFromFormat('Y-m-d', $to);

            if ($start->diffInDays($end) <= 62) {
                $resolved = [];
                for ($cursor = $start->copy(); $cursor->lte($end); $cursor->addDay()) {
                    $resolved[] = $this->resolver->resolve($cursor->toDateString());
                }

                return $resolved;
            }
        }

        $dates = array_map(static fn (array $r): string => (string) $r['date'], $rows);
        $tz = (string) (DB::table('school_settings')->where('id', 1)->value('timezone') ?: 'Asia/Jakarta');
        $today = now($tz)->toDateString();
        if (! in_array($today, $dates, true)) {
            $dates[] = $today;
        }

        sort($dates);

        return array_map(fn (string $d): array => $this->resolver->resolve($d), $dates);
    }

    /**
     * Detect weekly roster overlaps on a target date without mutating subject_schedules (CAL-01).
     *
     * @return list<array<string, mixed>>
     */
    private function detectRosterConflicts(string $date, string $type, ?string $gateOpen, ?string $dismissal): array
    {
        $dayOfWeek = Carbon::createFromFormat('Y-m-d', $date)->dayOfWeekIso;
        if ($dayOfWeek < 1 || $dayOfWeek > 6) {
            return [];
        }

        $semesterId = DB::table('semesters')
            ->where('starts_on', '<=', $date)
            ->where('ends_on', '>=', $date)
            ->value('id')
            ?? DB::table('semesters')->where('is_active', true)->value('id');

        $query = DB::table('subject_schedules as ss')
            ->join('classrooms as c', 'c.id', '=', 'ss.classroom_id')
            ->join('subjects as subj', 'subj.id', '=', 'ss.subject_id')
            ->where('ss.is_active', true)
            ->where('ss.day_of_week', $dayOfWeek);

        if ($semesterId !== null) {
            $query->where('ss.semester_id', $semesterId);
        }

        $schedules = $query
            ->select('ss.id', 'c.name as classroom_name', 'subj.name as subject_name', 'ss.jp_start', 'ss.jp_end', 'ss.start_time', 'ss.end_time')
            ->get();

        if ($schedules->isEmpty()) {
            return [];
        }

        $warnings = [];

        if ($type === 'HOLIDAY') {
            $warnings[] = [
                'code' => 'HOLIDAY_ROSTER_CONFLICT',
                'date' => $date,
                'affected_schedules_count' => $schedules->count(),
                'message' => sprintf('Terdapat %d jadwal pelajaran rutin pada %s yang ditandai libur; jadwal mingguan tetap dipertahankan.', $schedules->count(), $date),
            ];

            return $warnings;
        }

        if ($dismissal !== null) {
            $overflow = $schedules->filter(
                fn (object $s): bool => ($this->normalizeTime($s->end_time) ?? '') > $dismissal
            );

            if ($overflow->isNotEmpty()) {
                $warnings[] = [
                    'code' => 'DISMISSAL_BEFORE_SCHEDULE_END',
                    'date' => $date,
                    'dismissal_time' => $dismissal,
                    'affected_schedules_count' => $overflow->count(),
                    'message' => sprintf('%d jadwal pelajaran berakhir setelah jam pulang override (%s).', $overflow->count(), $dismissal),
                ];
            }
        }

        if ($gateOpen !== null) {
            $early = $schedules->filter(
                fn (object $s): bool => ($this->normalizeTime($s->start_time) ?? '99:99') < $gateOpen
            );

            if ($early->isNotEmpty()) {
                $warnings[] = [
                    'code' => 'GATE_OPEN_AFTER_SCHEDULE_START',
                    'date' => $date,
                    'gate_open_time' => $gateOpen,
                    'affected_schedules_count' => $early->count(),
                    'message' => sprintf('%d jadwal pelajaran dimulai sebelum jam buka gerbang override (%s).', $early->count(), $gateOpen),
                ];
            }
        }

        return $warnings;
    }
}
