<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Services\DapodikImportService;
use App\Services\PromotionService;
use App\Support\ApiError;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use InvalidArgumentException;

/**
 * F-02 Dapodik import & academic year batch promotion endpoints.
 *
 * Contract: 03 §2/§2.1/§4.2, 12 §3 F-02.
 */
class ImportPromotionController extends Controller
{
    public function __construct(
        private readonly DapodikImportService $importService,
        private readonly PromotionService $promotionService,
    ) {}

    /**
     * GET /api/v1/imports
     */
    public function index(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        if (! $this->canViewImports($user)) {
            return ApiError::response('FORBIDDEN', 'Anda tidak memiliki izin untuk melihat riwayat impor.', 403);
        }

        $page = max(1, (int) $request->query('page', 1));
        $perPage = max(1, min(100, (int) $request->query('per_page', 50)));

        $query = DB::table('import_batches as ib')
            ->join('users as u', 'u.id', '=', 'ib.created_by');

        if ($request->query->has('entity') && trim((string) $request->query('entity')) !== '') {
            $query->where('ib.entity', strtoupper(trim((string) $request->query('entity'))));
        }
        if ($request->query->has('status') && trim((string) $request->query('status')) !== '') {
            $query->where('ib.status', strtoupper(trim((string) $request->query('status'))));
        }

        $total = (clone $query)->count('ib.id');
        $rows = $query
            ->select([
                'ib.id',
                'ib.entity',
                'ib.status',
                'ib.policy',
                'ib.total_rows',
                'ib.processed_rows',
                'ib.error_rows',
                'ib.created_by',
                'u.full_name as created_by_name',
                'ib.created_at',
                'ib.completed_at',
            ])
            ->orderByDesc('ib.created_at')
            ->forPage($page, $perPage)
            ->get();

        $items = $rows->map(static fn ($r): array => [
            'id' => $r->id,
            'entity' => $r->entity,
            'status' => $r->status,
            'policy' => $r->policy,
            'total_rows' => (int) $r->total_rows,
            'processed_rows' => (int) $r->processed_rows,
            'error_rows' => (int) $r->error_rows,
            'created_by' => $r->created_by,
            'created_by_name' => $r->created_by_name,
            'created_at' => $r->created_at,
            'completed_at' => $r->completed_at,
        ])->all();

        return $this->jsonResponse([
            'data' => $items,
            'meta' => [
                'page' => $page,
                'per_page' => $perPage,
                'total' => $total,
                'last_page' => max(1, (int) ceil($total / $perPage)),
            ],
        ]);
    }

    /**
     * POST /api/v1/imports
     */
    public function store(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();

        $rawEntity = (string) $request->input('entity', '');
        $entity = $this->importService->normalizeEntity($rawEntity);
        if ($entity === null) {
            return ApiError::response('VALIDATION_ERROR', 'Entitas impor harus salah satu dari SISWA, GURU, ROMBEL, MAPEL, atau JADWAL.', 422);
        }

        $policy = strtoupper(trim((string) $request->input('policy', 'SKIP')));
        if (! in_array($policy, ['SKIP', 'UPDATE', 'REVIEW'], true)) {
            return ApiError::response('VALIDATION_ERROR', 'Kebijakan duplikat harus SKIP, UPDATE, atau REVIEW.', 422);
        }

        $dryRun = filter_var($request->input('dry_run', false), FILTER_VALIDATE_BOOLEAN);

        $rows = null;
        if ($request->hasFile('file')) {
            $request->validate([
                'file' => ['required', 'file', 'max:10240'],
            ]);
            try {
                $rows = $this->importService->parseCsvFile($request->file('file'));
            } catch (InvalidArgumentException $e) {
                return ApiError::response('INVALID_IMPORT_FILE', $e->getMessage(), 422);
            }
        } elseif ($request->has('rows')) {
            $request->validate([
                'rows' => ['required', 'array'],
            ]);
            $rows = $this->importService->normalizeJsonRows($request->input('rows'));
        } else {
            return ApiError::response('VALIDATION_ERROR', 'Unggah file CSV (file) atau kirim array rows[].', 422);
        }

        $options = [
            'academic_year_id' => $request->input('academic_year_id'),
            'semester_id' => $request->input('semester_id'),
        ];

        $result = $this->importService->import($entity, $policy, $rows, $actor, $dryRun, $options, $request);

        return $this->jsonResponse(['data' => $result], $dryRun ? 200 : 201);
    }

    /**
     * GET /api/v1/imports/{id}
     */
    public function show(Request $request, string $id): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        if (! $this->canViewImports($user)) {
            return ApiError::response('FORBIDDEN', 'Anda tidak memiliki izin untuk melihat detail impor.', 403);
        }

        if (! Str::isUuid($id)) {
            return ApiError::response('NOT_FOUND', 'Batch impor tidak ditemukan.', 404);
        }

        $batch = DB::table('import_batches as ib')
            ->join('users as u', 'u.id', '=', 'ib.created_by')
            ->where('ib.id', $id)
            ->select([
                'ib.id',
                'ib.entity',
                'ib.status',
                'ib.policy',
                'ib.total_rows',
                'ib.processed_rows',
                'ib.error_rows',
                'ib.errors',
                'ib.created_by',
                'u.full_name as created_by_name',
                'ib.created_at',
                'ib.completed_at',
            ])
            ->first();

        if ($batch === null) {
            return ApiError::response('NOT_FOUND', 'Batch impor tidak ditemukan.', 404);
        }

        $errors = is_string($batch->errors) ? (json_decode($batch->errors, true) ?? []) : ($batch->errors ?? []);

        return $this->jsonResponse([
            'data' => [
                'id' => $batch->id,
                'entity' => $batch->entity,
                'status' => $batch->status,
                'policy' => $batch->policy,
                'total_rows' => (int) $batch->total_rows,
                'processed_rows' => (int) $batch->processed_rows,
                'error_rows' => (int) $batch->error_rows,
                'errors' => $errors,
                'created_by' => $batch->created_by,
                'created_by_name' => $batch->created_by_name,
                'created_at' => $batch->created_at,
                'completed_at' => $batch->completed_at,
            ],
        ]);
    }

    /**
     * GET /api/v1/imports/{id}/errors
     */
    public function errors(Request $request, string $id): JsonResponse|Response
    {
        /** @var User $user */
        $user = $request->user();
        if (! $this->canViewImports($user)) {
            return ApiError::response('FORBIDDEN', 'Anda tidak memiliki izin untuk mengunduh laporan error impor.', 403);
        }

        if (! Str::isUuid($id)) {
            return ApiError::response('NOT_FOUND', 'Batch impor tidak ditemukan.', 404);
        }

        $batch = DB::table('import_batches')->where('id', $id)->first();
        if ($batch === null) {
            return ApiError::response('NOT_FOUND', 'Batch impor tidak ditemukan.', 404);
        }

        /** @var list<array<string, mixed>> $errors */
        $errors = is_string($batch->errors) ? (json_decode($batch->errors, true) ?? []) : ($batch->errors ?? []);
        $format = strtolower(trim((string) $request->query('format', '')));

        if ($format === 'csv' || str_contains((string) $request->header('Accept'), 'text/csv')) {
            $handle = fopen('php://temp', 'r+');
            assert($handle !== false);
            fputcsv($handle, ['row', 'field', 'code', 'identity_number', 'message']);
            foreach ($errors as $err) {
                fputcsv($handle, [
                    $err['row'] ?? '',
                    $err['field'] ?? '',
                    $err['code'] ?? '',
                    $err['identity_number'] ?? '',
                    $err['message'] ?? '',
                ]);
            }
            rewind($handle);
            $csv = (string) stream_get_contents($handle);
            fclose($handle);

            return response($csv, 200, [
                'Content-Type' => 'text/csv; charset=UTF-8',
                'Content-Disposition' => "attachment; filename=\"import-errors-{$id}.csv\"",
                'Cache-Control' => 'no-store',
            ]);
        }

        return $this->jsonResponse([
            'data' => [
                'batch_id' => $batch->id,
                'entity' => $batch->entity,
                'error_rows' => (int) $batch->error_rows,
                'errors' => $errors,
            ],
        ]);
    }

    /**
     * POST /api/v1/promotions
     */
    public function promote(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        if (! $actor->hasPermission('master.import') && ! $actor->hasPermission('master.manage')) {
            return ApiError::response('FORBIDDEN', 'Anda tidak memiliki izin untuk menjalankan promosi tahun ajaran.', 403);
        }

        $data = $request->validate([
            'from_academic_year_id' => ['required', 'integer', 'exists:academic_years,id'],
            'to_academic_year_id' => ['required', 'integer', 'exists:academic_years,id'],
            'mappings' => ['required', 'array', 'min:1'],
            'mappings.*.from_classroom_id' => ['required', 'integer'],
            'mappings.*.to_classroom_id' => ['nullable', 'integer'],
            'mappings.*.student_ids' => ['sometimes', 'array'],
            'mappings.*.student_ids.*' => ['uuid'],
            'dry_run' => ['sometimes', 'boolean'],
            'reason' => ['sometimes', 'nullable', 'string', 'max:255'],
        ]);

        $dryRun = (bool) ($data['dry_run'] ?? false);
        $reason = ! empty($data['reason']) ? trim($data['reason']) : 'Promosi tahun ajaran';

        try {
            $result = $this->promotionService->execute(
                (int) $data['from_academic_year_id'],
                (int) $data['to_academic_year_id'],
                $data['mappings'],
                $actor,
                $dryRun,
                $reason,
                $request,
            );
        } catch (InvalidArgumentException $e) {
            return ApiError::response('INVALID_PROMOTION', $e->getMessage(), 422);
        }

        return $this->jsonResponse(['data' => $result], $dryRun ? 200 : 201);
    }

    private function canViewImports(User $user): bool
    {
        return $user->hasPermission('master.import') || $user->hasPermission('master.view');
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    private function jsonResponse(array $payload, int $status = 200): JsonResponse
    {
        return response()
            ->json($payload, $status)
            ->header('Cache-Control', 'no-store');
    }
}
