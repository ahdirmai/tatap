<?php

namespace App\Http\Controllers;

use App\Services\AuditLogger;
use App\Support\ApiError;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

/**
 * Gate pass issuance, auto-expiry, listing, and return confirmation (F-12, GATEPASS-01..03, PR-03).
 */
class GatePassController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        if ($user === null
            || (! $user->hasPermission('gatepass.view')
                && ! $user->hasPermission('gatepass.issue')
                && ! $user->hasPermission('gatepass.validate'))) {
            return ApiError::response('FORBIDDEN', 'Anda tidak memiliki izin untuk melihat Gate Pass.', 403);
        }

        $validated = $request->validate([
            'status' => ['sometimes', 'string', Rule::in(['ACTIVE', 'RETURNED', 'EXPIRED', 'REVOKED'])],
            'student_id' => ['sometimes', 'uuid'],
            'date' => ['sometimes', 'date_format:Y-m-d'],
        ]);

        // Auto-transition any overdue ACTIVE pass to EXPIRED on read (03 §3.3).
        DB::table('gate_passes')
            ->where('status', 'ACTIVE')
            ->where('valid_until', '<=', now())
            ->update(['status' => 'EXPIRED']);

        $hasSchoolWide = $user->hasRole('guru_piket')
            || $user->hasRole('kepala_sekolah')
            || $user->hasRole('guru_bk')
            || $user->hasRole('operator_tu')
            || $user->hasRole('satpam');

        $isStudentOnly = $user->hasRole('siswa') && ! $hasSchoolWide && ! $user->hasRole('wali_kelas');
        $isSatpamMinimal = $user->hasRole('satpam')
            && ! $user->hasRole('guru_piket')
            && ! $user->hasRole('kepala_sekolah')
            && ! $user->hasRole('guru_bk')
            && ! $user->hasRole('operator_tu')
            && ! $user->hasRole('wali_kelas');

        $query = DB::table('gate_passes as gp')
            ->join('users as s', 's.id', '=', 'gp.student_id')
            ->join('users as issuer', 'issuer.id', '=', 'gp.issued_by')
            ->leftJoin('student_profiles as sp', 'sp.user_id', '=', 's.id')
            ->leftJoin('classrooms as c', 'c.id', '=', 'sp.classroom_id');

        if ($isStudentOnly) {
            // Students see ONLY their own currently active passes (11 §3, 13 §2).
            $query->where('gp.student_id', $user->id)
                ->where('gp.status', 'ACTIVE');
        } elseif (! $hasSchoolWide && $user->hasRole('wali_kelas')) {
            $homeroomIds = DB::table('classrooms')
                ->where('homeroom_teacher_id', $user->id)
                ->pluck('id')
                ->all();

            if ($homeroomIds === []) {
                $query->whereRaw('1 = 0');
            } else {
                $query->whereIn('sp.classroom_id', $homeroomIds);
            }
        }

        if (! $isStudentOnly && isset($validated['status'])) {
            $query->where('gp.status', $validated['status']);
        }
        if (! $isStudentOnly && isset($validated['student_id'])) {
            $query->where('gp.student_id', $validated['student_id']);
        }
        if (isset($validated['date'])) {
            $tz = (string) (DB::table('school_settings')->where('id', 1)->value('timezone') ?: 'Asia/Jakarta');
            $dayStart = Carbon::createFromFormat('Y-m-d', $validated['date'], $tz)->startOfDay()->utc();
            $dayEnd = Carbon::createFromFormat('Y-m-d', $validated['date'], $tz)->endOfDay()->utc();
            $query->whereBetween('gp.valid_from', [$dayStart, $dayEnd]);
        }

        $rows = $query
            ->orderByDesc('gp.created_at')
            ->select([
                'gp.id',
                'gp.student_id',
                'gp.issued_by',
                'gp.reason',
                'gp.valid_from',
                'gp.valid_until',
                'gp.returned_at',
                'gp.status',
                'gp.created_at',
                's.full_name as student_name',
                's.identity_number as student_identity',
                'c.id as classroom_id',
                'c.name as classroom_name',
                'issuer.full_name as issued_by_name',
            ])
            ->get()
            ->map(static function (object $r) use ($isSatpamMinimal): array {
                $item = [
                    'id' => $r->id,
                    'student_id' => $r->student_id,
                    'student_name' => $r->student_name,
                    'classroom_name' => $r->classroom_name,
                    'reason' => $r->reason,
                    'valid_from' => Carbon::parse($r->valid_from)->toIso8601String(),
                    'valid_until' => Carbon::parse($r->valid_until)->toIso8601String(),
                    'returned_at' => $r->returned_at !== null ? Carbon::parse($r->returned_at)->toIso8601String() : null,
                    'status' => $r->status,
                    'overdue_unreturned' => $r->status === 'EXPIRED' && $r->returned_at === null,
                    'created_at' => Carbon::parse($r->created_at)->toIso8601String(),
                ];

                if (! $isSatpamMinimal) {
                    $item['student_identity'] = $r->student_identity;
                    $item['classroom_id'] = $r->classroom_id !== null ? (int) $r->classroom_id : null;
                    $item['issued_by'] = $r->issued_by;
                    $item['issued_by_name'] = $r->issued_by_name;
                }

                return $item;
            })
            ->values()
            ->all();

        return response()->json(['data' => $rows])
            ->header('Cache-Control', 'no-store');
    }

    public function store(Request $request): JsonResponse
    {
        $user = $request->user();

        $validated = $request->validate([
            'student_id' => ['required', 'uuid'],
            'reason' => ['required', 'string', 'min:5', 'max:500'],
            'valid_from' => ['sometimes', 'date'],
            'valid_until' => ['required', 'date'],
        ]);

        $validFrom = isset($validated['valid_from']) ? Carbon::parse($validated['valid_from']) : now();
        $validUntil = Carbon::parse($validated['valid_until']);

        if ($validUntil->lte($validFrom)) {
            return ApiError::response('VALIDATION_ERROR', 'Waktu valid_until harus setelah valid_from.', 422);
        }

        if ($validFrom->diffInHours($validUntil) > 16) {
            return ApiError::response('INVALID_GATE_PASS_WINDOW', 'Masa berlaku Gate Pass tidak boleh melebihi satu hari sekolah.', 422);
        }

        $student = DB::table('users as u')
            ->join('user_roles as ur', 'ur.user_id', '=', 'u.id')
            ->join('roles as r', 'r.id', '=', 'ur.role_id')
            ->leftJoin('student_profiles as sp', 'sp.user_id', '=', 'u.id')
            ->leftJoin('classrooms as c', 'c.id', '=', 'sp.classroom_id')
            ->where('u.id', $validated['student_id'])
            ->where('u.is_active', true)
            ->whereNull('u.deleted_at')
            ->where('r.name', 'siswa')
            ->select('u.id', 'u.full_name', 'u.identity_number', 'c.id as classroom_id', 'c.name as classroom_name')
            ->first();

        if ($student === null) {
            return ApiError::response('STUDENT_NOT_FOUND', 'Siswa aktif tidak ditemukan.', 404);
        }

        // 32 random bytes for QR token; only SHA-256 hash is persisted (GATEPASS-01).
        $plainToken = 'GP-'.bin2hex(random_bytes(32));
        $tokenHash = hash('sha256', $plainToken);
        $id = (string) Str::uuid();
        $now = now();

        DB::table('gate_passes')->insert([
            'id' => $id,
            'student_id' => $student->id,
            'issued_by' => $user->id,
            'reason' => trim($validated['reason']),
            'token_hash' => $tokenHash,
            'valid_from' => $validFrom,
            'valid_until' => $validUntil,
            'status' => 'ACTIVE',
            'created_at' => $now,
        ]);

        $schoolName = (string) (DB::table('school_settings')->where('id', 1)->value('school_name') ?: 'TATAP School');

        $auditPayload = [
            'id' => $id,
            'student_id' => $student->id,
            'issued_by' => $user->id,
            'reason' => trim($validated['reason']),
            'valid_from' => $validFrom->toIso8601String(),
            'valid_until' => $validUntil->toIso8601String(),
            'status' => 'ACTIVE',
        ];

        AuditLogger::record(
            $user->id,
            'gate_pass.issue',
            'gate_passes',
            $id,
            null,
            $auditPayload,
            $request,
        );

        return response()->json([
            'data' => [
                'id' => $id,
                'student_id' => $student->id,
                'student_name' => $student->full_name,
                'classroom_id' => $student->classroom_id !== null ? (int) $student->classroom_id : null,
                'classroom_name' => $student->classroom_name,
                'issued_by' => $user->id,
                'reason' => trim($validated['reason']),
                'valid_from' => $validFrom->toIso8601String(),
                'valid_until' => $validUntil->toIso8601String(),
                'returned_at' => null,
                'status' => 'ACTIVE',
                'created_at' => $now->toIso8601String(),
                // Returned ONCE for printing PR-03; never returned again from GET endpoints.
                'qr_token' => $plainToken,
                'printable' => [
                    'template' => 'PR-03',
                    'school_name' => $schoolName,
                    'pass_id' => $id,
                    'student_name' => $student->full_name,
                    'classroom_name' => $student->classroom_name,
                    'reason' => trim($validated['reason']),
                    'valid_from' => $validFrom->toIso8601String(),
                    'valid_until' => $validUntil->toIso8601String(),
                    'issued_by_name' => $user->full_name,
                    'qr_token' => $plainToken,
                ],
            ],
        ], 201)->header('Cache-Control', 'no-store');
    }

    public function markReturn(Request $request, string $id): JsonResponse
    {
        $user = $request->user();
        if ($user === null || (! $user->hasPermission('gatepass.validate') && ! $user->hasPermission('gatepass.issue'))) {
            return ApiError::response('FORBIDDEN', 'Anda tidak memiliki izin untuk memvalidasi pengembalian Gate Pass.', 403);
        }

        if (! Str::isUuid($id)) {
            return ApiError::response('GATE_PASS_NOT_FOUND', 'Gate Pass tidak ditemukan.', 404);
        }

        $outcome = DB::transaction(function () use ($id, $user, $request): array {
            $pass = DB::table('gate_passes')->where('id', $id)->lockForUpdate()->first();

            if ($pass === null) {
                return ['error' => ApiError::response('GATE_PASS_NOT_FOUND', 'Gate Pass tidak ditemukan.', 404)];
            }

            $now = now();

            if ($pass->status === 'REVOKED') {
                return ['error' => ApiError::response('GATE_PASS_REVOKED', 'Gate Pass telah dicabut dan tidak dapat digunakan.', 409)];
            }

            if ($pass->status === 'RETURNED') {
                DB::table('gate_pass_logs')->insert([
                    'id' => (string) Str::uuid(),
                    'gate_pass_id' => $pass->id,
                    'checkpoint' => 'RETURN',
                    'result' => 'USED',
                    'scanned_by' => $user->id,
                    'scanned_at' => $now,
                ]);

                return ['error' => ApiError::response('GATE_PASS_ALREADY_RETURNED', 'Gate Pass sudah tercatat kembali sebelumnya.', 409)];
            }

            if ($pass->status === 'EXPIRED' || Carbon::parse($pass->valid_until)->lte($now)) {
                if ($pass->status !== 'EXPIRED') {
                    DB::table('gate_passes')->where('id', $pass->id)->update(['status' => 'EXPIRED']);
                }

                DB::table('gate_pass_logs')->insert([
                    'id' => (string) Str::uuid(),
                    'gate_pass_id' => $pass->id,
                    'checkpoint' => 'RETURN',
                    'result' => 'EXPIRED',
                    'scanned_by' => $user->id,
                    'scanned_at' => $now,
                ]);

                return ['error' => ApiError::response('GATE_PASS_EXPIRED', 'Gate Pass sudah kedaluwarsa.', 422)];
            }

            $before = [
                'status' => $pass->status,
                'returned_at' => $pass->returned_at,
            ];

            DB::table('gate_passes')->where('id', $pass->id)->update([
                'status' => 'RETURNED',
                'returned_at' => $now,
            ]);

            $logId = (string) Str::uuid();
            DB::table('gate_pass_logs')->insert([
                'id' => $logId,
                'gate_pass_id' => $pass->id,
                'checkpoint' => 'RETURN',
                'result' => 'VALID',
                'scanned_by' => $user->id,
                'scanned_at' => $now,
            ]);

            $after = [
                'status' => 'RETURNED',
                'returned_at' => $now->toIso8601String(),
                'log_id' => $logId,
            ];

            AuditLogger::record(
                $user->id,
                'gate_pass.return',
                'gate_passes',
                $pass->id,
                $before,
                $after,
                $request,
            );

            return [
                'data' => [
                    'id' => $pass->id,
                    'student_id' => $pass->student_id,
                    'status' => 'RETURNED',
                    'returned_at' => $now->toIso8601String(),
                    'checkpoint_log' => [
                        'id' => $logId,
                        'checkpoint' => 'RETURN',
                        'result' => 'VALID',
                        'scanned_by' => $user->id,
                        'scanned_at' => $now->toIso8601String(),
                    ],
                ],
            ];
        });

        if (isset($outcome['error'])) {
            return $outcome['error'];
        }

        return response()->json(['data' => $outcome['data']])
            ->header('Cache-Control', 'no-store');
    }
}
