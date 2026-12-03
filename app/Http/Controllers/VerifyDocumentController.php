<?php

namespace App\Http\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * Public, PII-free document & warning-letter authenticity verification (F-23, PRINT-02, 12 §1).
 *
 * Strictly returns ZERO PII: never exposes student/subject full name, NISN/NIP, phone,
 * or notes. Not a certified digital signature (non-TTE).
 */
class VerifyDocumentController extends Controller
{
    public function __invoke(Request $request, string $code): JsonResponse|Response
    {
        $normalized = trim($code);
        $schoolName = (string) (DB::table('school_settings')->where('id', 1)->value('school_name') ?: 'TATAP School');

        $payload = null;

        if ($normalized !== '' && strlen($normalized) <= 64) {
            $warningLetter = DB::table('warning_letters')
                ->where('verification_code', $normalized)
                ->select('level', 'issued_at', 'verification_code')
                ->first();

            if ($warningLetter !== null) {
                $payload = [
                    'valid' => true,
                    'verification_code' => $warningLetter->verification_code,
                    'document_type' => 'WARNING_LETTER',
                    'title_or_level' => 'Surat Peringatan Level '.(int) $warningLetter->level,
                    'issued_at' => Carbon::parse($warningLetter->issued_at)->toIso8601String(),
                    'school_name' => $schoolName,
                    'status' => 'VALID',
                    'disclaimer' => 'Verifikasi keaslian internal dokumen sekolah; bukan tanda tangan elektronik tersertifikasi.',
                ];
            } else {
                $document = DB::table('document_requests')
                    ->where('verification_code', $normalized)
                    ->where('status', 'APPROVED')
                    ->select('type', 'title', 'status', 'decided_at', 'created_at', 'verification_code')
                    ->first();

                if ($document !== null) {
                    $payload = [
                        'valid' => true,
                        'verification_code' => $document->verification_code,
                        'document_type' => $document->type,
                        'title_or_level' => $document->title,
                        'issued_at' => Carbon::parse($document->decided_at ?? $document->created_at)->toIso8601String(),
                        'school_name' => $schoolName,
                        'status' => $document->status,
                        'disclaimer' => 'Verifikasi keaslian internal dokumen sekolah; bukan tanda tangan elektronik tersertifikasi.',
                    ];
                }
            }
        }

        if ($payload === null) {
            $notFound = [
                'valid' => false,
                'document_type' => null,
                'title_or_level' => null,
                'issued_at' => null,
                'school_name' => $schoolName,
                'status' => 'NOT_FOUND',
            ];

            if ($request->expectsJson() || str_contains((string) $request->header('Accept'), 'application/json')) {
                return response()->json($notFound, 404)->header('Cache-Control', 'no-store');
            }

            return response($this->renderHtml($notFound), 404, [
                'Content-Type' => 'text/html; charset=UTF-8',
                'Cache-Control' => 'no-store',
            ]);
        }

        if ($request->expectsJson() || str_contains((string) $request->header('Accept'), 'application/json')) {
            return response()->json($payload, 200)->header('Cache-Control', 'no-store');
        }

        return response($this->renderHtml($payload), 200, [
            'Content-Type' => 'text/html; charset=UTF-8',
            'Cache-Control' => 'no-store',
        ]);
    }

    /**
     * @param  array<string, mixed>  $data
     */
    private function renderHtml(array $data): string
    {
        $valid = (bool) $data['valid'];
        $badge = $valid ? 'DOKUMEN TERVERIFIKASI' : 'KODE TIDAK DITEMUKAN';
        $title = e((string) ($data['title_or_level'] ?? '—'));
        $docType = e((string) ($data['document_type'] ?? '—'));
        $issuedAt = e((string) ($data['issued_at'] ?? '—'));
        $school = e((string) ($data['school_name'] ?? 'TATAP School'));
        $status = e((string) ($data['status'] ?? 'NOT_FOUND'));
        $disclaimer = e((string) ($data['disclaimer'] ?? 'Verifikasi keaslian internal dokumen sekolah; bukan tanda tangan elektronik tersertifikasi.'));

        return <<<HTML
<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Verifikasi Dokumen — {$school}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #f8fafc; color: #0f172a; margin: 0; padding: 24px; }
    .card { max-width: 520px; margin: 40px auto; background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 24px; }
    .badge { display: inline-block; padding: 4px 12px; border-radius: 999px; font-size: 12px; font-weight: 700; background: #ecfccb; color: #365314; }
    .badge.invalid { background: #fee2e2; color: #991b1b; }
    dl { margin: 16px 0 0; }
    dt { font-size: 12px; color: #64748b; margin-top: 12px; }
    dd { margin: 4px 0 0; font-weight: 600; }
    p.note { font-size: 12px; color: #64748b; margin-top: 20px; }
  </style>
</head>
<body>
  <main class="card">
    <span class="badge {$this->badgeClass($valid)}">{$badge}</span>
    <h1>{$school}</h1>
    <dl>
      <dt>Jenis Dokumen</dt><dd>{$docType}</dd>
      <dt>Judul / Tingkat</dt><dd>{$title}</dd>
      <dt>Status</dt><dd>{$status}</dd>
      <dt>Tanggal Terbit</dt><dd>{$issuedAt}</dd>
    </dl>
    <p class="note">{$disclaimer}</p>
  </main>
</body>
</html>
HTML;
    }

    private function badgeClass(bool $valid): string
    {
        return $valid ? '' : 'invalid';
    }
}
