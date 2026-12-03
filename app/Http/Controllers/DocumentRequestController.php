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
 * School document requests (Surat Tugas, Dispensasi, Lainnya) & Principal approval
 * (F-23, D-03, 03 §4.6b, DOC-01/02).
 */
class DocumentRequestController extends Controller
{
    private const TYPES = ['SURAT_TUGAS', 'DISPENSASI', 'LAINNYA'];

    private const STATUSES = ['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'];

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        if ($user === null
            || (! $user->hasPermission('document.view')
                && ! $user->hasPermission('document.request')
                && ! $user->hasPermission('document.decide'))) {
            return ApiError::response('FORBIDDEN', 'Anda tidak memiliki izin untuk melihat dokumen.', 403);
        }

        $validated = $request->validate([
            'status' => ['sometimes', 'string', Rule::in(self::STATUSES)],
            'type' => ['sometimes', 'string', Rule::in(self::TYPES)],
        ]);

        $hasSchoolWide = $user->hasRole('kepala_sekolah') || $user->hasRole('operator_tu');

        $query = $this->baseQuery();

        if (! $hasSchoolWide) {
            $homeroomStudentIds = $user->hasRole('wali_kelas')
                ? DB::table('student_profiles as sp')
                    ->join('classrooms as c', 'c.id', '=', 'sp.classroom_id')
                    ->where('c.homeroom_teacher_id', $user->id)
                    ->pluck('sp.user_id')
                    ->all()
                : [];

            $query->where(function ($q) use ($user, $homeroomStudentIds): void {
                $q->where('dr.requested_by', $user->id)
                    ->orWhere('dr.subject_user_id', $user->id);

                if ($homeroomStudentIds !== []) {
                    $q->orWhereIn('dr.subject_user_id', $homeroomStudentIds);
                }
            });
        }

        if (isset($validated['status'])) {
            $query->where('dr.status', $validated['status']);
        }
        if (isset($validated['type'])) {
            $query->where('dr.type', $validated['type']);
        }

        $rows = $query
            ->orderByDesc('dr.created_at')
            ->get()
            ->map(fn (object $r): array => $this->formatRow($r))
            ->values()
            ->all();

        return response()->json(['data' => $rows])
            ->header('Cache-Control', 'no-store');
    }

    public function store(Request $request): JsonResponse
    {
        $user = $request->user();

        $validated = $request->validate([
            'type' => ['required', 'string', Rule::in(self::TYPES)],
            'title' => ['required', 'string', 'min:3', 'max:150'],
            'subject_user_id' => ['sometimes', 'nullable', 'uuid'],
            'payload' => ['required', 'array'],
            'payload.description' => ['required', 'string', 'min:5', 'max:2000'],
            'payload.effective_date' => ['sometimes', 'nullable', 'date_format:Y-m-d'],
            'payload.end_date' => ['sometimes', 'nullable', 'date_format:Y-m-d'],
            'payload.destination' => ['sometimes', 'nullable', 'string', 'max:150'],
            'payload.reference_number' => ['sometimes', 'nullable', 'string', 'max:60'],
        ]);

        $effectiveDate = $validated['payload']['effective_date'] ?? null;
        $endDate = $validated['payload']['end_date'] ?? null;
        if ($effectiveDate !== null && $endDate !== null && $endDate < $effectiveDate) {
            return ApiError::response('VALIDATION_ERROR', 'Tanggal end_date tidak boleh sebelum effective_date.', 422);
        }

        $subjectUserId = $validated['subject_user_id'] ?? null;
        if ($subjectUserId !== null) {
            $subjectExists = DB::table('users')
                ->where('id', $subjectUserId)
                ->where('is_active', true)
                ->whereNull('deleted_at')
                ->exists();

            if (! $subjectExists) {
                return ApiError::response('SUBJECT_USER_NOT_FOUND', 'Pengguna subjek dokumen tidak ditemukan atau tidak aktif.', 422);
            }
        }

        $cleanPayload = array_filter([
            'description' => trim($validated['payload']['description']),
            'effective_date' => $effectiveDate,
            'end_date' => $endDate,
            'destination' => isset($validated['payload']['destination']) ? trim((string) $validated['payload']['destination']) : null,
            'reference_number' => isset($validated['payload']['reference_number']) ? trim((string) $validated['payload']['reference_number']) : null,
        ], static fn ($v): bool => $v !== null && $v !== '');

        $id = (string) Str::uuid();
        $now = now();

        DB::table('document_requests')->insert([
            'id' => $id,
            'type' => $validated['type'],
            'requested_by' => $user->id,
            'subject_user_id' => $subjectUserId,
            'title' => trim($validated['title']),
            'payload' => json_encode($cleanPayload, JSON_UNESCAPED_UNICODE),
            'status' => 'PENDING',
            'created_at' => $now,
        ]);

        $fresh = $this->baseQuery()->where('dr.id', $id)->first();
        $formatted = $this->formatRow($fresh);

        AuditLogger::record(
            $user->id,
            'document_request.create',
            'document_requests',
            $id,
            null,
            $formatted,
            $request,
        );

        return response()->json(['data' => $formatted], 201)
            ->header('Cache-Control', 'no-store');
    }

    public function decide(Request $request, string $id): JsonResponse
    {
        if (! Str::isUuid($id)) {
            return ApiError::response('DOCUMENT_NOT_FOUND', 'Pengajuan dokumen tidak ditemukan.', 404);
        }

        $user = $request->user();

        if (! $request->filled('decision') && $request->filled('status')) {
            $request->merge(['decision' => $request->input('status')]);
        }

        $validated = $request->validate([
            'decision' => ['required', 'string', Rule::in(['APPROVED', 'REJECTED'])],
            'decision_note' => ['sometimes', 'nullable', 'string', 'max:500'],
        ]);

        $doc = DB::table('document_requests')->where('id', $id)->first();
        if ($doc === null) {
            return ApiError::response('DOCUMENT_NOT_FOUND', 'Pengajuan dokumen tidak ditemukan.', 404);
        }

        // Anti self-approval (11 §6).
        if ($doc->requested_by === $user->id) {
            return ApiError::response('SELF_APPROVAL_FORBIDDEN', 'Pemohon tidak diperbolehkan menyetujui dokumennya sendiri.', 403);
        }

        if ($doc->status !== 'PENDING') {
            return ApiError::response('DOCUMENT_ALREADY_DECIDED', 'Pengajuan dokumen sudah diputuskan sebelumnya.', 409);
        }

        $decision = $validated['decision'];
        $decisionNote = isset($validated['decision_note']) ? trim((string) $validated['decision_note']) : null;
        $verificationCode = $decision === 'APPROVED'
            ? 'TATAP-DOC-'.strtoupper((string) Str::ulid())
            : null;
        $now = now();

        $before = [
            'status' => $doc->status,
            'decided_by' => $doc->decided_by,
            'decided_at' => $doc->decided_at,
            'decision_note' => $doc->decision_note,
            'verification_code' => $doc->verification_code,
        ];

        DB::table('document_requests')->where('id', $doc->id)->update([
            'status' => $decision,
            'decided_by' => $user->id,
            'decided_at' => $now,
            'decision_note' => $decisionNote,
            'verification_code' => $verificationCode,
        ]);

        $fresh = $this->baseQuery()->where('dr.id', $doc->id)->first();
        $formatted = $this->formatRow($fresh);

        AuditLogger::record(
            $user->id,
            'document_request.decide',
            'document_requests',
            $doc->id,
            $before,
            [
                'status' => $decision,
                'decided_by' => $user->id,
                'decided_at' => $now->toIso8601String(),
                'decision_note' => $decisionNote,
                'verification_code' => $verificationCode,
            ],
            $request,
        );

        return response()->json(['data' => $formatted])
            ->header('Cache-Control', 'no-store');
    }

    private function baseQuery()
    {
        return DB::table('document_requests as dr')
            ->join('users as req', 'req.id', '=', 'dr.requested_by')
            ->leftJoin('users as subj', 'subj.id', '=', 'dr.subject_user_id')
            ->leftJoin('users as dec', 'dec.id', '=', 'dr.decided_by')
            ->select([
                'dr.id',
                'dr.type',
                'dr.requested_by',
                'dr.subject_user_id',
                'dr.title',
                'dr.payload',
                'dr.status',
                'dr.decided_by',
                'dr.decided_at',
                'dr.decision_note',
                'dr.pdf_path',
                'dr.verification_code',
                'dr.created_at',
                'req.full_name as requested_by_name',
                'subj.full_name as subject_user_name',
                'dec.full_name as decided_by_name',
            ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function formatRow(object $r): array
    {
        return [
            'id' => $r->id,
            'type' => $r->type,
            'requested_by' => $r->requested_by,
            'requested_by_name' => $r->requested_by_name,
            'subject_user_id' => $r->subject_user_id,
            'subject_user_name' => $r->subject_user_name,
            'title' => $r->title,
            'payload' => is_string($r->payload) ? json_decode($r->payload, true) : $r->payload,
            'status' => $r->status,
            'decided_by' => $r->decided_by,
            'decided_by_name' => $r->decided_by_name,
            'decided_at' => $r->decided_at !== null ? Carbon::parse($r->decided_at)->toIso8601String() : null,
            'decision_note' => $r->decision_note,
            'verification_code' => $r->verification_code,
            'verify_url' => $r->verification_code !== null ? url('/verify/'.$r->verification_code) : null,
            'created_at' => Carbon::parse($r->created_at)->toIso8601String(),
        ];
    }
}
