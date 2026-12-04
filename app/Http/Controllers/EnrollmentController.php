<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Services\AuditLogger;
use App\Support\ApiError;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;

/**
 * F-15 Consent-gated batch face enrollment & review queue.
 *
 * Contract: 01 US-03 AC-03.1–03.4, 03 §2/§2.1/§4.2/§4.8, 08 PRIV-01/ACC-02, 10 T5.
 * Hard privacy gate: active BIOMETRIC consent is mandatory before calling the
 * Rust biometric service or writing any face_embeddings row.
 */
class EnrollmentController extends Controller
{
    private const MIN_QUALITY_SCORE = 0.50;

    private const DUPLICATE_SIMILARITY_THRESHOLD = 0.65;

    /** @var array<string, string> */
    private const BIOMETRIC_ERROR_REASONS = [
        'no_face' => 'NO_FACE',
        'multi_face' => 'MULTI_FACE',
        'multiple_faces' => 'MULTI_FACE',
        'low_quality' => 'LOW_QUALITY',
        'blur' => 'BLUR',
        'blurry' => 'BLUR',
    ];

    /**
     * GET /api/v1/enrollment/batches
     */
    public function index(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        if (! $user->hasPermission('enrollment.manage') && ! $user->hasPermission('enrollment.view')) {
            return ApiError::response('FORBIDDEN', 'Anda tidak memiliki izin untuk melihat data enrollment biometrik.', 403);
        }

        $scopedClassroomIds = $this->scopedClassroomIds($user);

        // Total active students in scope.
        $studentBase = DB::table('users as u')
            ->join('user_roles as ur', 'ur.user_id', '=', 'u.id')
            ->join('roles as r', 'r.id', '=', 'ur.role_id')
            ->leftJoin('student_profiles as sp', 'sp.user_id', '=', 'u.id')
            ->where('r.name', 'siswa')
            ->where('u.is_active', true)
            ->whereNull('u.deleted_at');

        if ($scopedClassroomIds !== null) {
            if ($scopedClassroomIds === []) {
                $studentBase->whereRaw('1 = 0');
            } else {
                $studentBase->whereIn('sp.classroom_id', $scopedClassroomIds);
            }
        }

        $totalActiveStudents = (clone $studentBase)->count('u.id');
        $enrolledStudents = (clone $studentBase)
            ->whereExists(function ($sub): void {
                $sub->select(DB::raw(1))
                    ->from('face_embeddings as fe')
                    ->whereColumn('fe.user_id', 'u.id')
                    ->where('fe.is_active', true);
            })
            ->count('u.id');

        // Enrolled users summary list.
        $enrolledQuery = DB::table('face_embeddings as fe')
            ->join('users as u', 'u.id', '=', 'fe.user_id')
            ->leftJoin('student_profiles as sp', 'sp.user_id', '=', 'u.id')
            ->leftJoin('classrooms as c', 'c.id', '=', 'sp.classroom_id')
            ->where('fe.is_active', true)
            ->whereNull('u.deleted_at');

        if ($scopedClassroomIds !== null) {
            if ($scopedClassroomIds === []) {
                $enrolledQuery->whereRaw('1 = 0');
            } else {
                $enrolledQuery->whereIn('sp.classroom_id', $scopedClassroomIds);
            }
        }

        $activeEmbeddingsCount = (clone $enrolledQuery)->count('fe.id');

        $enrolledUsers = $enrolledQuery
            ->groupBy('u.id', 'u.identity_number', 'u.full_name', 'c.name')
            ->selectRaw('u.id as user_id, u.identity_number, u.full_name, c.name as classroom_name, COUNT(fe.id)::int as embedding_count, MAX(fe.quality_score) as max_quality_score, MAX(fe.model_version) as model_version, MAX(fe.created_at) as last_enrolled_at')
            ->orderByDesc('last_enrolled_at')
            ->limit(100)
            ->get()
            ->map(static fn ($r): array => [
                'user_id' => $r->user_id,
                'identity_number' => $r->identity_number,
                'full_name' => $r->full_name,
                'classroom_name' => $r->classroom_name,
                'embedding_count' => (int) $r->embedding_count,
                'max_quality_score' => $r->max_quality_score !== null ? round((float) $r->max_quality_score, 4) : null,
                'model_version' => $r->model_version,
                'last_enrolled_at' => $r->last_enrolled_at,
            ])
            ->all();

        // Review queue.
        $reviewQuery = DB::table('enrollment_reviews as er')
            ->join('users as u', 'u.id', '=', 'er.user_id')
            ->leftJoin('student_profiles as sp', 'sp.user_id', '=', 'u.id')
            ->leftJoin('users as rev', 'rev.id', '=', 'er.reviewed_by');

        if ($scopedClassroomIds !== null) {
            if ($scopedClassroomIds === []) {
                $reviewQuery->whereRaw('1 = 0');
            } else {
                $reviewQuery->whereIn('sp.classroom_id', $scopedClassroomIds);
            }
        }

        $pendingReviewsCount = (clone $reviewQuery)->where('er.status', 'PENDING')->count('er.id');

        $statusFilter = strtoupper(trim((string) $request->query('status', '')));
        if (in_array($statusFilter, ['PENDING', 'APPROVED', 'REJECTED'], true)) {
            $reviewQuery->where('er.status', $statusFilter);
        }

        $reviews = $reviewQuery
            ->select([
                'er.id',
                'er.user_id',
                'u.identity_number',
                'u.full_name',
                'er.sample_path',
                'er.quality_score',
                'er.reason',
                'er.status',
                'er.reviewed_by',
                'rev.full_name as reviewed_by_name',
                'er.reviewed_at',
                'er.created_at',
            ])
            ->orderByDesc('er.created_at')
            ->limit(100)
            ->get()
            ->map(static fn ($r): array => [
                'id' => $r->id,
                'user_id' => $r->user_id,
                'identity_number' => $r->identity_number,
                'full_name' => $r->full_name,
                'sample_path' => $r->sample_path,
                'quality_score' => $r->quality_score !== null ? round((float) $r->quality_score, 4) : null,
                'reason' => $r->reason,
                'status' => $r->status,
                'reviewed_by' => $r->reviewed_by,
                'reviewed_by_name' => $r->reviewed_by_name,
                'reviewed_at' => $r->reviewed_at,
                'created_at' => $r->created_at,
            ])
            ->all();

        $coveragePct = $totalActiveStudents > 0
            ? round(($enrolledStudents / $totalActiveStudents) * 100, 1)
            : 0.0;

        return $this->jsonResponse([
            'data' => [
                'summary' => [
                    'total_active_students' => $totalActiveStudents,
                    'enrolled_students' => $enrolledStudents,
                    'unenrolled_students' => max(0, $totalActiveStudents - $enrolledStudents),
                    'coverage_pct' => $coveragePct,
                    'active_embeddings_count' => $activeEmbeddingsCount,
                    'pending_reviews_count' => $pendingReviewsCount,
                    'model_version' => (string) config('tatap.biometric.model_version', 'sface-2021dec'),
                ],
                'enrolled_users' => $enrolledUsers,
                'reviews' => $reviews,
            ],
        ]);
    }

    /**
     * POST /api/v1/enrollment/batches
     */
    public function store(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();

        $isBatch = is_array($request->input('batch_items'));
        if ($isBatch) {
            $request->validate([
                'batch_items' => ['required', 'array', 'min:1', 'max:100'],
                'batch_items.*.user_id' => ['required', 'uuid'],
            ]);

            $items = [];
            foreach ($request->input('batch_items') as $idx => $rawItem) {
                $file = $request->file("batch_items.{$idx}.face_crop");
                $items[] = [
                    'user_id' => (string) $rawItem['user_id'],
                    'file' => $file instanceof UploadedFile ? $file : null,
                    'base64' => is_string($rawItem['face_crop'] ?? null)
                        ? $rawItem['face_crop']
                        : (is_string($rawItem['face_crop_base64'] ?? null) ? $rawItem['face_crop_base64'] : null),
                    'sample_path' => is_string($rawItem['sample_path'] ?? null) ? $rawItem['sample_path'] : null,
                ];
            }
        } else {
            $request->validate([
                'user_id' => ['required', 'uuid'],
            ]);

            $file = $request->file('face_crop');
            $items = [[
                'user_id' => (string) $request->input('user_id'),
                'file' => $file instanceof UploadedFile ? $file : null,
                'base64' => is_string($request->input('face_crop'))
                    ? $request->input('face_crop')
                    : (is_string($request->input('face_crop_base64')) ? $request->input('face_crop_base64') : null),
                'sample_path' => is_string($request->input('sample_path')) ? $request->input('sample_path') : null,
            ]];
        }

        $results = [];
        $enrolledCount = 0;
        $reviewCount = 0;
        $rejectedCount = 0;
        $consentFailureCount = 0;

        foreach ($items as $item) {
            $outcome = $this->processEnrollmentSample($item, $actor, $request);

            // For single-item calls, return direct HTTP error status on hard rejections.
            if (! $isBatch && isset($outcome['http_error'])) {
                return ApiError::response(
                    $outcome['http_error']['code'],
                    $outcome['http_error']['message'],
                    $outcome['http_error']['status'],
                );
            }

            if ($outcome['status'] === 'ENROLLED') {
                $enrolledCount++;
            } elseif ($outcome['status'] === 'PENDING_REVIEW') {
                $reviewCount++;
            } else {
                $rejectedCount++;
                if (($outcome['error_code'] ?? '') === 'CONSENT_REQUIRED') {
                    $consentFailureCount++;
                }
            }

            unset($outcome['http_error']);
            $results[] = $outcome;
        }

        // If every single item in a batch failed due to missing BIOMETRIC consent, return 403 fail-closed.
        if ($isBatch && $consentFailureCount === count($items)) {
            return ApiError::response(
                'CONSENT_REQUIRED',
                'Persetujuan biometrik aktif wajib ada sebelum enrollment wajah.',
                403,
            );
        }

        if (! $isBatch) {
            $single = $results[0];

            return $this->jsonResponse([
                'data' => $single + ['results' => $results],
            ], 201);
        }

        return $this->jsonResponse([
            'data' => [
                'enrolled_count' => $enrolledCount,
                'review_count' => $reviewCount,
                'rejected_count' => $rejectedCount,
                'results' => $results,
            ],
        ], 201);
    }

    /**
     * POST /api/v1/enrollment/reviews/{id}/decide
     */
    public function decideReview(Request $request, string $id): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();

        if (! Str::isUuid($id)) {
            return ApiError::response('NOT_FOUND', 'Item review enrollment tidak ditemukan.', 404);
        }

        $data = $request->validate([
            'decision' => ['required', 'string'],
            'note' => ['sometimes', 'nullable', 'string', 'max:255'],
        ]);

        $decision = strtoupper(trim($data['decision']));
        if (! in_array($decision, ['APPROVED', 'REJECTED'], true)) {
            return ApiError::response('VALIDATION_ERROR', 'Keputusan review harus APPROVED atau REJECTED.', 422);
        }

        $review = DB::table('enrollment_reviews')->where('id', $id)->first();
        if ($review === null) {
            return ApiError::response('NOT_FOUND', 'Item review enrollment tidak ditemukan.', 404);
        }

        if ($review->status !== 'PENDING') {
            return ApiError::response('ALREADY_DECIDED', 'Item review enrollment ini sudah diputuskan sebelumnya.', 409);
        }

        if ($decision === 'APPROVED' && ! $this->hasActiveBiometricConsent($review->user_id)) {
            return ApiError::response(
                'CONSENT_REQUIRED',
                'Persetujuan biometrik aktif wajib ada untuk menyetujui review enrollment.',
                403,
            );
        }

        $now = now();
        DB::transaction(function () use ($id, $review, $decision, $data, $actor, $now, $request): void {
            DB::table('enrollment_reviews')
                ->where('id', $id)
                ->update([
                    'status' => $decision,
                    'reviewed_by' => $actor->id,
                    'reviewed_at' => $now,
                ]);

            AuditLogger::record(
                $actor->id,
                'enrollment.review.decided',
                'enrollment_review',
                $id,
                ['status' => $review->status, 'reason' => $review->reason],
                [
                    'status' => $decision,
                    'user_id' => $review->user_id,
                    'note' => $data['note'] ?? null,
                ],
                $request,
            );
        });

        return $this->jsonResponse([
            'data' => [
                'id' => $id,
                'user_id' => $review->user_id,
                'reason' => $review->reason,
                'status' => $decision,
                'reviewed_by' => $actor->id,
                'reviewed_at' => $now->toIso8601String(),
            ],
        ]);
    }

    // =========================================================================
    // Core Enrollment Pipeline
    // =========================================================================

    /**
     * @param  array{user_id: string, file: ?UploadedFile, base64: ?string, sample_path: ?string}  $item
     * @return array<string, mixed>
     */
    private function processEnrollmentSample(array $item, User $actor, Request $request): array
    {
        $userId = $item['user_id'];

        $targetUser = DB::table('users')
            ->where('id', $userId)
            ->where('is_active', true)
            ->whereNull('deleted_at')
            ->first(['id', 'identity_number', 'full_name']);

        if ($targetUser === null) {
            return [
                'user_id' => $userId,
                'status' => 'REJECTED',
                'error_code' => 'USER_NOT_FOUND',
                'message' => 'Pengguna aktif tidak ditemukan.',
                'http_error' => ['code' => 'USER_NOT_FOUND', 'message' => 'Pengguna aktif tidak ditemukan.', 'status' => 404],
            ];
        }

        // HARD PRIVACY GATE (01 AC-20.1, 08 PRIV-01):
        // Check active BIOMETRIC consent BEFORE decoding/calling biometric service.
        if (! $this->hasActiveBiometricConsent($userId)) {
            return [
                'user_id' => $userId,
                'status' => 'REJECTED',
                'error_code' => 'CONSENT_REQUIRED',
                'message' => 'Persetujuan biometrik aktif wajib ada sebelum enrollment wajah.',
                'http_error' => [
                    'code' => 'CONSENT_REQUIRED',
                    'message' => 'Persetujuan biometrik aktif wajib ada sebelum enrollment wajah.',
                    'status' => 403,
                ],
            ];
        }

        $jpegBytes = $this->extractFaceCropBytes($item['file'], $item['base64']);
        if ($jpegBytes === null || $jpegBytes === '') {
            return [
                'user_id' => $userId,
                'status' => 'REJECTED',
                'error_code' => 'INVALID_FACE_CROP',
                'message' => 'Sampel face_crop wajib berupa file gambar JPEG atau base64 yang valid.',
                'http_error' => [
                    'code' => 'INVALID_FACE_CROP',
                    'message' => 'Sampel face_crop wajib berupa file gambar JPEG atau base64 yang valid.',
                    'status' => 422,
                ],
            ];
        }

        $samplePath = $item['sample_path'] ?: "enrollment/{$userId}/".Str::uuid().'.jpg';
        $biometricUrl = rtrim((string) config('tatap.biometric.url', 'http://127.0.0.1:9001'), '/').'/v1/embed';
        $biometricToken = (string) config('tatap.biometric.token', '');
        $timeout = (float) config('tatap.biometric.timeout', 2.0);
        $expectedModelVersion = (string) config('tatap.biometric.model_version', 'sface-2021dec');

        try {
            $httpResponse = Http::withToken($biometricToken)
                ->timeout($timeout)
                ->attach('face_crop', $jpegBytes, 'crop.jpg', ['Content-Type' => 'image/jpeg'])
                ->post($biometricUrl);
        } catch (ConnectionException) {
            return [
                'user_id' => $userId,
                'status' => 'REJECTED',
                'error_code' => 'BIOMETRIC_UNAVAILABLE',
                'message' => 'Layanan biometrik tidak dapat dihubungi.',
                'http_error' => [
                    'code' => 'BIOMETRIC_UNAVAILABLE',
                    'message' => 'Layanan biometrik tidak dapat dihubungi.',
                    'status' => 503,
                ],
            ];
        }

        $body = $httpResponse->json();
        $bodyArray = is_array($body) ? $body : [];

        // Check for reviewable biometric quality/detection failures first (e.g. 422 {error: "no_face"} or 200 with error field).
        $rawErrorCode = strtolower(trim((string) ($bodyArray['error'] ?? $bodyArray['code'] ?? $bodyArray['reason'] ?? '')));
        if ($rawErrorCode !== '' && isset(self::BIOMETRIC_ERROR_REASONS[$rawErrorCode])) {
            $reviewReason = self::BIOMETRIC_ERROR_REASONS[$rawErrorCode];
            $qualityScore = isset($bodyArray['quality']) ? (float) $bodyArray['quality']
                : (isset($bodyArray['quality_score']) ? (float) $bodyArray['quality_score'] : null);

            return $this->queueEnrollmentReview($userId, $samplePath, $qualityScore, $reviewReason, $actor, $request);
        }

        // A valid JPEG outside the 256x256/40 KB crop boundary is a client-shape problem,
        // not a quality review case; say so instead of the generic rejection.
        if (in_array($rawErrorCode, ['invalid_dimensions', 'payload_too_large', 'unsupported_media_type', 'invalid_crop'], true)) {
            $message = $rawErrorCode === 'payload_too_large'
                ? 'Sampel wajah melebihi 40 KB setelah dipotong. Gunakan foto yang lebih dekat.'
                : 'Sampel wajah harus berupa JPEG 256×256 piksel yang terpotong rapi di area wajah.';

            return [
                'user_id' => $userId,
                'status' => 'REJECTED',
                'error_code' => 'INVALID_FACE_CROP',
                'message' => $message,
                'http_error' => ['code' => 'INVALID_FACE_CROP', 'message' => $message, 'status' => 422],
            ];
        }

        if ($httpResponse->serverError() || $httpResponse->status() === 503) {
            return [
                'user_id' => $userId,
                'status' => 'REJECTED',
                'error_code' => 'BIOMETRIC_UNAVAILABLE',
                'message' => 'Layanan biometrik sedang tidak tersedia.',
                'http_error' => [
                    'code' => 'BIOMETRIC_UNAVAILABLE',
                    'message' => 'Layanan biometrik sedang tidak tersedia.',
                    'status' => 503,
                ],
            ];
        }

        if (! $httpResponse->successful()) {
            return [
                'user_id' => $userId,
                'status' => 'REJECTED',
                'error_code' => 'BIOMETRIC_REJECTED',
                'message' => 'Sampel wajah ditolak oleh layanan biometrik.',
                'http_error' => [
                    'code' => 'BIOMETRIC_REJECTED',
                    'message' => 'Sampel wajah ditolak oleh layanan biometrik.',
                    'status' => 422,
                ],
            ];
        }

        $embedding = $bodyArray['embedding'] ?? null;
        $qualityScore = (float) ($bodyArray['quality'] ?? $bodyArray['quality_score'] ?? 0.0);
        $modelVersion = trim((string) ($bodyArray['model_version'] ?? $expectedModelVersion));

        if ($modelVersion !== $expectedModelVersion) {
            return [
                'user_id' => $userId,
                'status' => 'REJECTED',
                'error_code' => 'MODEL_VERSION_MISMATCH',
                'message' => 'Versi model biometrik tidak cocok dengan konfigurasi aktif.',
                'http_error' => [
                    'code' => 'MODEL_VERSION_MISMATCH',
                    'message' => 'Versi model biometrik tidak cocok dengan konfigurasi aktif.',
                    'status' => 422,
                ],
            ];
        }

        // Queue low quality samples instead of activating a bad embedding.
        if ($qualityScore < self::MIN_QUALITY_SCORE) {
            return $this->queueEnrollmentReview($userId, $samplePath, $qualityScore, 'LOW_QUALITY', $actor, $request);
        }

        if (! is_array($embedding) || count($embedding) !== 128) {
            return [
                'user_id' => $userId,
                'status' => 'REJECTED',
                'error_code' => 'INVALID_EMBEDDING',
                'message' => 'Dimensi embedding tidak valid (wajib 128).',
                'http_error' => [
                    'code' => 'INVALID_EMBEDDING',
                    'message' => 'Dimensi embedding tidak valid (wajib 128).',
                    'status' => 422,
                ],
            ];
        }

        $vectorLiteral = $this->formatVectorLiteral($embedding);

        // Cross-identity duplicate check via pgvector cosine similarity: 1 - (embedding <=> ?::vector) >= 0.65.
        $duplicate = DB::selectOne(
            'SELECT fe.id, fe.user_id, (1 - (fe.embedding <=> ?::vector)) AS similarity
             FROM face_embeddings fe
             JOIN users u ON u.id = fe.user_id
             WHERE fe.is_active = TRUE
               AND fe.model_version = ?
               AND fe.user_id <> ?
               AND u.is_active = TRUE
               AND u.deleted_at IS NULL
               AND (1 - (fe.embedding <=> ?::vector)) >= ?
             ORDER BY similarity DESC
             LIMIT 1',
            [$vectorLiteral, $modelVersion, $userId, $vectorLiteral, self::DUPLICATE_SIMILARITY_THRESHOLD],
        );

        if ($duplicate !== null) {
            return $this->queueEnrollmentReview(
                $userId,
                $samplePath,
                $qualityScore,
                'DUPLICATE',
                $actor,
                $request,
                [
                    'matched_user_id' => $duplicate->user_id,
                    'similarity' => round((float) $duplicate->similarity, 4),
                ],
            );
        }

        // Persist embedding inside transaction with re-check of BIOMETRIC consent (anti-race DATA-08).
        $embeddingId = null;
        $consentStillActive = true;

        DB::transaction(function () use (
            $userId,
            $vectorLiteral,
            $modelVersion,
            $qualityScore,
            $samplePath,
            $actor,
            $request,
            &$embeddingId,
            &$consentStillActive,
        ): void {
            $activeConsent = DB::selectOne(
                "SELECT id FROM consents WHERE user_id = ? AND type = 'BIOMETRIC' AND revoked_at IS NULL FOR SHARE",
                [$userId],
            );

            if ($activeConsent === null) {
                $consentStillActive = false;

                return;
            }

            $embeddingId = (string) Str::uuid();
            DB::insert(
                'INSERT INTO face_embeddings (id, user_id, embedding, model_version, quality_score, sample_path, is_active, enrolled_by, created_at)
                 VALUES (?, ?, ?::vector, ?, ?, ?, TRUE, ?, ?)',
                [$embeddingId, $userId, $vectorLiteral, $modelVersion, $qualityScore, $samplePath, $actor->id, now()],
            );

            AuditLogger::record(
                $actor->id,
                'enrollment.embedding.created',
                'face_embedding',
                $embeddingId,
                null,
                [
                    'user_id' => $userId,
                    'model_version' => $modelVersion,
                    'quality_score' => round($qualityScore, 4),
                    'is_active' => true,
                ],
                $request,
            );
        });

        if (! $consentStillActive || $embeddingId === null) {
            return [
                'user_id' => $userId,
                'status' => 'REJECTED',
                'error_code' => 'CONSENT_REQUIRED',
                'message' => 'Persetujuan biometrik telah dicabut sebelum embedding disimpan.',
                'http_error' => [
                    'code' => 'CONSENT_REQUIRED',
                    'message' => 'Persetujuan biometrik telah dicabut sebelum embedding disimpan.',
                    'status' => 403,
                ],
            ];
        }

        return [
            'user_id' => $userId,
            'status' => 'ENROLLED',
            'embedding_id' => $embeddingId,
            'model_version' => $modelVersion,
            'quality_score' => round($qualityScore, 4),
            'sample_path' => $samplePath,
            'is_active' => true,
        ];
    }

    /**
     * @param  array<string, mixed>  $extraMeta
     * @return array<string, mixed>
     */
    private function queueEnrollmentReview(
        string $userId,
        string $samplePath,
        ?float $qualityScore,
        string $reason,
        User $actor,
        Request $request,
        array $extraMeta = [],
    ): array {
        $reviewId = (string) Str::uuid();

        DB::transaction(function () use ($reviewId, $userId, $samplePath, $qualityScore, $reason, $actor, $request, $extraMeta): void {
            DB::table('enrollment_reviews')->insert([
                'id' => $reviewId,
                'user_id' => $userId,
                'sample_path' => $samplePath,
                'quality_score' => $qualityScore,
                'reason' => $reason,
                'status' => 'PENDING',
                'created_at' => now(),
            ]);

            AuditLogger::record(
                $actor->id,
                'enrollment.review.queued',
                'enrollment_review',
                $reviewId,
                null,
                array_merge([
                    'user_id' => $userId,
                    'reason' => $reason,
                    'quality_score' => $qualityScore !== null ? round($qualityScore, 4) : null,
                ], $extraMeta),
                $request,
            );
        });

        return array_merge([
            'user_id' => $userId,
            'status' => 'PENDING_REVIEW',
            'review_id' => $reviewId,
            'reason' => $reason,
            'quality_score' => $qualityScore !== null ? round($qualityScore, 4) : null,
            'sample_path' => $samplePath,
        ], $extraMeta);
    }

    private function hasActiveBiometricConsent(string $userId): bool
    {
        return DB::table('consents')
            ->where('user_id', $userId)
            ->where('type', 'BIOMETRIC')
            ->whereNull('revoked_at')
            ->exists();
    }

    private function extractFaceCropBytes(?UploadedFile $file, ?string $base64): ?string
    {
        if ($file !== null && $file->isValid()) {
            $bytes = file_get_contents($file->getRealPath() ?: $file->getPathname());

            return $bytes === false ? null : $bytes;
        }

        if ($base64 !== null && trim($base64) !== '') {
            $clean = trim($base64);
            if (str_contains($clean, ',')) {
                $clean = (string) substr($clean, strpos($clean, ',') + 1);
            }
            $decoded = base64_decode($clean, true);

            return $decoded === false ? null : $decoded;
        }

        return null;
    }

    /**
     * @param  list<mixed>  $embedding
     */
    private function formatVectorLiteral(array $embedding): string
    {
        $parts = [];
        foreach ($embedding as $val) {
            $parts[] = sprintf('%.8F', (float) $val);
        }

        return '['.implode(',', $parts).']';
    }

    /**
     * @return list<int>|null
     */
    private function scopedClassroomIds(User $user): ?array
    {
        if ($user->hasPermission('enrollment.manage') || $user->hasRole('kepala_sekolah')) {
            return null;
        }

        $ids = [];
        if ($user->hasRole('wali_kelas')) {
            $homerooms = DB::table('classrooms')
                ->where('homeroom_teacher_id', $user->id)
                ->pluck('id')
                ->map(static fn ($v): int => (int) $v)
                ->all();
            $ids = array_merge($ids, $homerooms);

            $teaching = DB::table('subject_schedules')
                ->where('teacher_id', $user->id)
                ->where('is_active', true)
                ->distinct()
                ->pluck('classroom_id')
                ->map(static fn ($v): int => (int) $v)
                ->all();
            $ids = array_merge($ids, $teaching);
        }

        return array_values(array_unique($ids));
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
