<?php

namespace App\Services;

use DateTimeInterface;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;
use UnexpectedValueException;

/**
 * Resolves one school-local date to its attendance schedule.
 *
 * Read-only by contract: it never rewrites academic_calendar, subject_schedules,
 * or attendance_days. A newly saved override affects only its own date
 * (01 AC-16.1/16.3, 03 §3.2/§3.4).
 */
final class AttendanceDateResolver
{
    private const TYPES = ['SCHOOL_DAY', 'HOLIDAY', 'EVENT', 'EXAM'];

    /** Defaults from the school_settings DDL in 03 §2. */
    private const DEFAULT_GATE_OPEN = '06:00';

    private const DEFAULT_LATE_AFTER = '07:00';

    private const DEFAULT_DISMISSAL = '15:00';

    /**
     * @return array{
     *     date: string,
     *     type: 'SCHOOL_DAY'|'HOLIDAY'|'EVENT'|'EXAM',
     *     gate_open_time: ?string,
     *     late_after_time: ?string,
     *     dismissal_time: ?string,
     *     alpha_eligible: bool,
     *     late_eligible: bool
     * }
     */
    public function resolve(string|DateTimeInterface $date): array
    {
        $date = $this->normalizeDate($date);

        $override = DB::table('academic_calendar')->where('date', $date)->first();
        $type = $override->type ?? 'SCHOOL_DAY';

        if (! in_array($type, self::TYPES, true)) {
            throw new UnexpectedValueException("Unsupported calendar type [{$type}] for [{$date}].");
        }

        $result = [
            'date' => $date,
            'type' => $type,
            'gate_open_time' => null,
            'late_after_time' => null,
            'dismissal_time' => null,
            'alpha_eligible' => false,
            'late_eligible' => false,
        ];

        // 03 §3.4: a holiday has no gate schedule and disables late/alpha evaluation.
        if ($type === 'HOLIDAY') {
            return $result;
        }

        $settings = DB::table('school_settings')->where('id', 1)->first();

        $result['gate_open_time'] = $this->time($override?->gate_open_time)
            ?? $this->time($settings?->gate_open_time)
            ?? self::DEFAULT_GATE_OPEN;
        $result['late_after_time'] = $this->time($override?->late_after_time)
            ?? $this->time($settings?->late_after_time)
            ?? self::DEFAULT_LATE_AFTER;
        $result['dismissal_time'] = $this->time($override?->dismissal_time)
            ?? $this->time($settings?->dismissal_time)
            ?? self::DEFAULT_DISMISSAL;

        // 03 §3.1/§3.4: automatic ALPHA is SCHOOL_DAY only. EXAM/EVENT keep
        // the normal late path; a closed JP session may still mark BOLOS_JP.
        $result['alpha_eligible'] = $type === 'SCHOOL_DAY';
        $result['late_eligible'] = true;

        return $result;
    }

    private function normalizeDate(string|DateTimeInterface $date): string
    {
        if ($date instanceof DateTimeInterface) {
            return $date->format('Y-m-d');
        }

        if (! preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $date, $parts)
            || ! checkdate((int) $parts[2], (int) $parts[3], (int) $parts[1])) {
            throw new InvalidArgumentException("Invalid calendar date [{$date}]; expected a valid Y-m-d date.");
        }

        return $date;
    }

    private function time(?string $value): ?string
    {
        if ($value === null || $value === '') {
            return null;
        }

        return preg_match('/^\d{2}:\d{2}/', $value) ? substr($value, 0, 5) : $value;
    }
}
