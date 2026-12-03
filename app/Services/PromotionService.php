<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use InvalidArgumentException;

/**
 * F-02 Atomic academic year promotion service.
 *
 * Moves student_profiles.classroom_id to target classrooms or deactivates graduated
 * students without ever deleting historical attendance_days, gate_events,
 * lesson_attendances, violations, or audit_logs (03 §2.2, 10 §3.2.1 I, DATA-07).
 */
class PromotionService
{
    /**
     * @param  list<array{from_classroom_id: int, to_classroom_id: ?int, student_ids?: list<string>}>  $mappings
     * @return array<string, mixed>
     */
    public function execute(
        int $fromAcademicYearId,
        int $toAcademicYearId,
        array $mappings,
        User $actor,
        bool $dryRun = false,
        string $reason = 'Promosi tahun ajaran',
        ?Request $request = null,
    ): array {
        $fromYear = DB::table('academic_years')->where('id', $fromAcademicYearId)->first();
        $toYear = DB::table('academic_years')->where('id', $toAcademicYearId)->first();

        if ($fromYear === null || $toYear === null) {
            throw new InvalidArgumentException('Tahun ajaran asal atau tujuan tidak ditemukan.');
        }

        if ($fromAcademicYearId === $toAcademicYearId || $toYear->starts_on < $fromYear->starts_on) {
            throw new InvalidArgumentException('Tahun ajaran tujuan harus berbeda dan tidak lebih lama dari tahun ajaran asal.');
        }

        // Validate all classroom references belong to their respective academic years.
        $fromClassroomIds = [];
        $toClassroomIds = [];
        foreach ($mappings as $m) {
            $fromClassroomIds[] = (int) $m['from_classroom_id'];
            if (isset($m['to_classroom_id']) && $m['to_classroom_id'] !== null) {
                $toClassroomIds[] = (int) $m['to_classroom_id'];
            }
        }

        $fromClassrooms = DB::table('classrooms')
            ->whereIn('id', array_unique($fromClassroomIds))
            ->where('academic_year_id', $fromAcademicYearId)
            ->get()
            ->keyBy('id');

        if ($fromClassrooms->count() !== count(array_unique($fromClassroomIds))) {
            throw new InvalidArgumentException('Sebagian rombel asal tidak ditemukan pada tahun ajaran asal.');
        }

        $uniqueToIds = array_unique($toClassroomIds);
        $toClassrooms = $uniqueToIds === []
            ? collect()
            : DB::table('classrooms')
                ->whereIn('id', $uniqueToIds)
                ->where('academic_year_id', $toAcademicYearId)
                ->get()
                ->keyBy('id');

        if ($toClassrooms->count() !== count($uniqueToIds)) {
            throw new InvalidArgumentException('Sebagian rombel tujuan tidak ditemukan pada tahun ajaran tujuan.');
        }

        // Compute deterministic student transitions before mutating.
        $transitions = [];
        $seenStudentIds = [];
        $promotedCount = 0;
        $graduatedCount = 0;

        foreach ($mappings as $m) {
            $fromCid = (int) $m['from_classroom_id'];
            $toCid = isset($m['to_classroom_id']) && $m['to_classroom_id'] !== null ? (int) $m['to_classroom_id'] : null;
            $explicitStudentIds = isset($m['student_ids']) && is_array($m['student_ids']) ? $m['student_ids'] : null;

            $query = DB::table('student_profiles as sp')
                ->join('users as u', 'u.id', '=', 'sp.user_id')
                ->join('user_roles as ur', 'ur.user_id', '=', 'u.id')
                ->join('roles as r', 'r.id', '=', 'ur.role_id')
                ->where('r.name', 'siswa')
                ->where('sp.classroom_id', $fromCid)
                ->where('u.is_active', true)
                ->whereNull('u.deleted_at');

            if ($explicitStudentIds !== null) {
                $query->whereIn('u.id', $explicitStudentIds);
            }

            $students = $query->select(['u.id', 'u.identity_number', 'u.full_name', 'sp.classroom_id'])->get();

            foreach ($students as $student) {
                if (isset($seenStudentIds[$student->id])) {
                    continue;
                }
                $seenStudentIds[$student->id] = true;

                $action = $toCid === null ? 'GRADUATED' : 'PROMOTED';
                if ($action === 'GRADUATED') {
                    $graduatedCount++;
                } else {
                    $promotedCount++;
                }

                $transitions[] = [
                    'student_id' => $student->id,
                    'identity_number' => $student->identity_number,
                    'from_classroom_id' => $fromCid,
                    'to_classroom_id' => $toCid,
                    'action' => $action,
                ];
            }
        }

        // Count active students in fromAcademicYearId classrooms not included in transitions.
        $totalActiveInSourceYear = DB::table('student_profiles as sp')
            ->join('classrooms as c', 'c.id', '=', 'sp.classroom_id')
            ->join('users as u', 'u.id', '=', 'sp.user_id')
            ->join('user_roles as ur', 'ur.user_id', '=', 'u.id')
            ->join('roles as r', 'r.id', '=', 'ur.role_id')
            ->where('r.name', 'siswa')
            ->where('c.academic_year_id', $fromAcademicYearId)
            ->where('u.is_active', true)
            ->whereNull('u.deleted_at')
            ->count('u.id');

        $unmappedCount = max(0, $totalActiveInSourceYear - count($transitions));
        $batchId = null;

        if (! $dryRun) {
            $batchId = (string) Str::uuid();
            $now = now();

            DB::transaction(function () use (
                $transitions,
                $batchId,
                $fromAcademicYearId,
                $toAcademicYearId,
                $promotedCount,
                $graduatedCount,
                $unmappedCount,
                $actor,
                $reason,
                $now,
                $request,
            ): void {
                $beforeMap = [];
                $afterMap = [];
                $graduatedIds = [];

                foreach ($transitions as $t) {
                    $beforeMap[$t['student_id']] = [
                        'classroom_id' => $t['from_classroom_id'],
                        'is_active' => true,
                    ];

                    if ($t['action'] === 'PROMOTED') {
                        DB::table('student_profiles')
                            ->where('user_id', $t['student_id'])
                            ->update(['classroom_id' => $t['to_classroom_id']]);

                        $afterMap[$t['student_id']] = [
                            'classroom_id' => $t['to_classroom_id'],
                            'is_active' => true,
                        ];
                    } else {
                        // Graduated: deactivate account without deleting historical attendance/gate/audit records.
                        DB::table('users')
                            ->where('id', $t['student_id'])
                            ->update(['is_active' => false, 'updated_at' => $now]);
                        $graduatedIds[] = $t['student_id'];

                        $afterMap[$t['student_id']] = [
                            'classroom_id' => $t['from_classroom_id'],
                            'is_active' => false,
                            'graduated' => true,
                        ];
                    }
                }

                if ($graduatedIds !== []) {
                    DB::table('sessions')->whereIn('user_id', $graduatedIds)->delete();
                }

                $totalProcessed = $promotedCount + $graduatedCount;

                DB::table('import_batches')->insert([
                    'id' => $batchId,
                    'entity' => 'PROMOSI',
                    'status' => 'COMPLETED',
                    'policy' => 'UPDATE',
                    'total_rows' => $totalProcessed,
                    'processed_rows' => $totalProcessed,
                    'error_rows' => 0,
                    'errors' => json_encode([], JSON_UNESCAPED_UNICODE),
                    'created_by' => $actor->id,
                    'created_at' => $now,
                    'completed_at' => $now,
                ]);

                AuditLogger::record(
                    $actor->id,
                    'master.promotion.committed',
                    'import_batch',
                    $batchId,
                    [
                        'from_academic_year_id' => $fromAcademicYearId,
                        'students' => $beforeMap,
                    ],
                    [
                        'to_academic_year_id' => $toAcademicYearId,
                        'promoted_count' => $promotedCount,
                        'graduated_count' => $graduatedCount,
                        'unmapped_count' => $unmappedCount,
                        'reason' => $reason,
                        'students' => $afterMap,
                    ],
                    $request,
                );
            });
        }

        return [
            'batch_id' => $batchId,
            'dry_run' => $dryRun,
            'from_academic_year_id' => $fromAcademicYearId,
            'to_academic_year_id' => $toAcademicYearId,
            'promoted_count' => $promotedCount,
            'graduated_count' => $graduatedCount,
            'unmapped_count' => $unmappedCount,
            'total_affected' => $promotedCount + $graduatedCount,
            'transitions' => $transitions,
        ];
    }
}
