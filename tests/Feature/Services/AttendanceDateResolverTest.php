<?php

namespace Tests\Feature\Services;

use App\Services\AttendanceDateResolver;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use InvalidArgumentException;
use Tests\TestCase;

/**
 * ACAD-03 server date resolver.
 *
 * The canonical migrations are PostgreSQL-only, so this suite mirrors only the
 * columns the resolver reads/writes against SQLite. It must never mutate
 * attendance_days (03 §3.2, 01 AC-16.3).
 */
class AttendanceDateResolverTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        foreach (['attendance_days', 'academic_calendar', 'school_settings'] as $table) {
            Schema::dropIfExists($table);
        }

        Schema::create('school_settings', function (Blueprint $table) {
            $table->unsignedSmallInteger('id')->primary();
            $table->time('gate_open_time')->default('06:00');
            $table->time('late_after_time')->default('07:00');
            $table->time('dismissal_time')->default('15:00');
        });

        Schema::create('academic_calendar', function (Blueprint $table) {
            $table->increments('id');
            $table->date('date')->unique();
            $table->string('type', 15);
            $table->time('gate_open_time')->nullable();
            $table->time('late_after_time')->nullable();
            $table->time('dismissal_time')->nullable();
            $table->text('note')->nullable();
        });

        Schema::create('attendance_days', function (Blueprint $table) {
            $table->increments('id');
            $table->date('attendance_date');
            $table->string('day_status', 20);
        });
    }

    public function test_single_date_override_wins_and_falls_back_per_field(): void
    {
        $this->settings('05:45', '06:45', '14:00');
        $this->calendar('2026-12-04', 'EVENT', '06:30', null, '11:30');
        $this->calendar('2026-12-05', 'HOLIDAY');

        $result = app(AttendanceDateResolver::class)->resolve('2026-12-04');

        $this->assertSame('2026-12-04', $result['date']);
        $this->assertSame('EVENT', $result['type']);
        $this->assertSame('06:30', $result['gate_open_time']);
        $this->assertSame('06:45', $result['late_after_time']);
        $this->assertSame('11:30', $result['dismissal_time']);
        $this->assertFalse($result['alpha_eligible']);
        $this->assertTrue($result['late_eligible']);
    }

    public function test_absent_override_resolves_to_school_day_settings(): void
    {
        $this->settings('05:45', '06:45', '14:00');

        $result = app(AttendanceDateResolver::class)->resolve('2026-12-07');

        $this->assertSame('SCHOOL_DAY', $result['type']);
        $this->assertSame('05:45', $result['gate_open_time']);
        $this->assertSame('06:45', $result['late_after_time']);
        $this->assertSame('14:00', $result['dismissal_time']);
        $this->assertTrue($result['alpha_eligible']);
        $this->assertTrue($result['late_eligible']);
    }

    public function test_holiday_suppresses_all_gate_times_and_evaluation(): void
    {
        $this->settings('06:00', '07:00', '15:00');
        // Times on a holiday row must not leak into the resolved schedule.
        $this->calendar('2026-12-25', 'HOLIDAY', '08:00', '09:00', '12:00');

        $result = app(AttendanceDateResolver::class)->resolve('2026-12-25');

        $this->assertSame('HOLIDAY', $result['type']);
        $this->assertNull($result['gate_open_time']);
        $this->assertNull($result['late_after_time']);
        $this->assertNull($result['dismissal_time']);
        $this->assertFalse($result['alpha_eligible']);
        $this->assertFalse($result['late_eligible']);
    }

    public function test_exam_keeps_normal_late_rules_but_never_auto_alpha(): void
    {
        $this->settings('06:00', '07:00', '15:00');
        $this->calendar('2026-12-08', 'EXAM', '06:15', null, '12:00');

        $result = app(AttendanceDateResolver::class)->resolve('2026-12-08');

        $this->assertSame('EXAM', $result['type']);
        $this->assertSame('06:15', $result['gate_open_time']);
        $this->assertSame('07:00', $result['late_after_time']);
        $this->assertSame('12:00', $result['dismissal_time']);
        $this->assertFalse($result['alpha_eligible']);
        $this->assertTrue($result['late_eligible']);
    }

    public function test_missing_settings_fall_back_to_03_schema_defaults(): void
    {
        $result = app(AttendanceDateResolver::class)->resolve('2026-12-07');

        $this->assertSame('06:00', $result['gate_open_time']);
        $this->assertSame('07:00', $result['late_after_time']);
        $this->assertSame('15:00', $result['dismissal_time']);
    }

    public function test_existing_attendance_days_are_not_rewritten_or_retroactively_rescored(): void
    {
        $this->settings('06:00', '07:00', '15:00');
        DB::table('attendance_days')->insert([
            'attendance_date' => '2026-12-10',
            'day_status' => 'ALPHA',
        ]);

        $this->calendar('2026-12-10', 'HOLIDAY');

        app(AttendanceDateResolver::class)->resolve('2026-12-10');

        $this->assertSame('ALPHA', DB::table('attendance_days')->value('day_status'));
        $this->assertSame(1, DB::table('attendance_days')->count());
    }

    public function test_rejects_malformed_dates(): void
    {
        $this->expectException(InvalidArgumentException::class);

        app(AttendanceDateResolver::class)->resolve('2026-13-01');
    }

    private function settings(string $gateOpen, string $lateAfter, string $dismissal): void
    {
        DB::table('school_settings')->insert([
            'id' => 1,
            'gate_open_time' => $gateOpen,
            'late_after_time' => $lateAfter,
            'dismissal_time' => $dismissal,
        ]);
    }

    private function calendar(
        string $date,
        string $type,
        ?string $gateOpen = null,
        ?string $lateAfter = null,
        ?string $dismissal = null,
    ): void {
        DB::table('academic_calendar')->insert([
            'date' => $date,
            'type' => $type,
            'gate_open_time' => $gateOpen,
            'late_after_time' => $lateAfter,
            'dismissal_time' => $dismissal,
            'note' => null,
        ]);
    }
}
