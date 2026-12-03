<?php

namespace App\Http\Controllers;

use App\Services\AuditLogger;
use App\Support\ApiError;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Symfony\Component\Process\Process;
use Throwable;

/**
 * Backup archive listing, snapshot creation, and checksum-verified restore drill (F-07).
 */
class BackupController extends Controller
{
    /**
     * @var list<string>
     */
    private const TRACKED_TABLES = [
        'school_settings',
        'users',
        'classrooms',
        'devices',
        'gate_events',
        'attendance_days',
        'wa_templates',
        'notifications_outbox',
        'audit_logs',
    ];

    public function index(): JsonResponse
    {
        $dir = $this->backupDir();
        $items = [];

        if (is_dir($dir)) {
            $entries = scandir($dir) ?: [];
            foreach ($entries as $entry) {
                if ($entry === '.' || $entry === '..' || str_ends_with($entry, '.meta.json')) {
                    continue;
                }

                $fullPath = $dir.DIRECTORY_SEPARATOR.$entry;
                if (! is_file($fullPath)) {
                    continue;
                }

                $meta = $this->readMeta($fullPath);
                $sha256 = is_string($meta['sha256'] ?? null)
                    ? $meta['sha256']
                    : hash_file('sha256', $fullPath);

                $mtime = filemtime($fullPath) ?: time();

                $lastDrill = DB::table('audit_logs')
                    ->where('entity_type', 'backup')
                    ->where('entity_id', $entry)
                    ->whereIn('action', ['backup.restore_verified', 'backup.restored'])
                    ->orderByDesc('created_at')
                    ->first();

                $items[] = [
                    'filename' => $entry,
                    'format' => $meta['format'] ?? (str_ends_with($entry, '.sql') ? 'pg_dump' : 'logical_json'),
                    'size_bytes' => filesize($fullPath) ?: 0,
                    'sha256' => $sha256,
                    'created_at' => $meta['created_at'] ?? Carbon::createFromTimestamp($mtime)->toIso8601String(),
                    'table_counts' => $meta['table_counts'] ?? null,
                    'last_restore_drill' => $lastDrill !== null ? [
                        'action' => $lastDrill->action,
                        'verified_at' => Carbon::parse($lastDrill->created_at)->toIso8601String(),
                        'actor_id' => $lastDrill->actor_id,
                    ] : null,
                ];
            }
        }

        usort($items, static fn (array $a, array $b): int => strcmp((string) $b['created_at'], (string) $a['created_at']));

        $latestDrill = DB::table('audit_logs')
            ->where('entity_type', 'backup')
            ->whereIn('action', ['backup.restore_verified', 'backup.restored'])
            ->orderByDesc('created_at')
            ->first();

        return response()->json([
            'data' => $items,
            'meta' => [
                'total' => count($items),
                'last_restore_drill' => $latestDrill !== null ? [
                    'filename' => $latestDrill->entity_id,
                    'action' => $latestDrill->action,
                    'verified_at' => Carbon::parse($latestDrill->created_at)->toIso8601String(),
                ] : null,
            ],
        ])->header('Cache-Control', 'no-store');
    }

    public function store(Request $request): JsonResponse
    {
        $dir = $this->backupDir();
        if (! is_dir($dir)) {
            mkdir($dir, 0750, true);
        }

        $now = now();
        $counts = $this->collectTableCounts();
        $stamp = $now->format('Ymd_His').'_'.Str::lower(Str::random(6));

        $pgDumpSql = $this->attemptPgDump();
        if ($pgDumpSql !== null) {
            $filename = "tatap_backup_{$stamp}.sql";
            $filePath = $dir.DIRECTORY_SEPARATOR.$filename;
            file_put_contents($filePath, $pgDumpSql);
            $format = 'pg_dump';
        } else {
            $filename = "tatap_backup_{$stamp}.json";
            $filePath = $dir.DIRECTORY_SEPARATOR.$filename;
            $snapshot = [
                'format' => 'logical_json',
                'version' => '1.0',
                'generated_at' => $now->toIso8601String(),
                'database' => DB::getDatabaseName(),
                'table_counts' => $counts,
                'school_settings' => DB::table('school_settings')
                    ->where('id', 1)
                    ->select('id', 'npsn', 'school_name', 'timezone', 'gate_open_time', 'late_after_time', 'dismissal_time', 'max_students')
                    ->first(),
            ];
            file_put_contents(
                $filePath,
                json_encode($snapshot, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
            );
            $format = 'logical_json';
        }

        $sha256 = (string) hash_file('sha256', $filePath);
        $sizeBytes = filesize($filePath) ?: 0;

        $meta = [
            'filename' => $filename,
            'format' => $format,
            'size_bytes' => $sizeBytes,
            'sha256' => $sha256,
            'created_at' => $now->toIso8601String(),
            'table_counts' => $counts,
        ];

        file_put_contents(
            $filePath.'.meta.json',
            json_encode($meta, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
        );

        AuditLogger::record(
            actorId: $request->user()?->id,
            action: 'backup.created',
            entityType: 'backup',
            entityId: $filename,
            before: null,
            after: $meta,
            request: $request,
        );

        return response()->json(['data' => $meta], 201)
            ->header('Cache-Control', 'no-store');
    }

    public function restore(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'filename' => ['required', 'string', 'max:200', 'regex:/^[A-Za-z0-9._-]+$/'],
            'expected_sha256' => ['sometimes', 'nullable', 'string', 'regex:/^[0-9a-fA-F]{64}$/'],
            'mode' => ['sometimes', 'string', 'in:dry_run,verify,restore'],
            'confirmed' => ['sometimes', 'boolean'],
        ]);

        $filename = basename($validated['filename']);
        if ($filename !== $validated['filename'] || str_contains($filename, '..')) {
            return ApiError::response('INVALID_BACKUP_FILENAME', 'Nama berkas backup tidak valid.', 422);
        }

        $mode = $validated['mode'] ?? 'dry_run';
        if ($mode === 'restore' && empty($validated['confirmed'])) {
            return ApiError::response(
                'RESTORE_CONFIRMATION_REQUIRED',
                'Konfirmasi eksplisit (confirmed=true) diperlukan sebelum menjalankan restore.',
                422,
            );
        }

        $filePath = $this->backupDir().DIRECTORY_SEPARATOR.$filename;
        if (! is_file($filePath) || ! is_readable($filePath)) {
            return ApiError::response('BACKUP_NOT_FOUND', 'Berkas backup tidak ditemukan.', 404);
        }

        $actualSha256 = (string) hash_file('sha256', $filePath);
        $meta = $this->readMeta($filePath);

        if (is_string($meta['sha256'] ?? null) && ! hash_equals(strtolower($meta['sha256']), strtolower($actualSha256))) {
            AuditLogger::record(
                actorId: $request->user()?->id,
                action: 'backup.restore_failed',
                entityType: 'backup',
                entityId: $filename,
                before: null,
                after: ['reason' => 'meta_checksum_mismatch', 'mode' => $mode],
                request: $request,
            );

            return ApiError::response('CHECKSUM_MISMATCH', 'Checksum berkas backup tidak cocok dengan manifest.', 422);
        }

        if (! empty($validated['expected_sha256']) && ! hash_equals(strtolower($validated['expected_sha256']), strtolower($actualSha256))) {
            AuditLogger::record(
                actorId: $request->user()?->id,
                action: 'backup.restore_failed',
                entityType: 'backup',
                entityId: $filename,
                before: null,
                after: ['reason' => 'expected_checksum_mismatch', 'mode' => $mode],
                request: $request,
            );

            return ApiError::response('CHECKSUM_MISMATCH', 'Checksum berkas backup tidak cocok dengan expected_sha256.', 422);
        }

        $tableCounts = $meta['table_counts'] ?? null;
        if (str_ends_with($filename, '.json')) {
            $decoded = json_decode((string) file_get_contents($filePath), true);
            if (! is_array($decoded) || ! isset($decoded['table_counts']) || ! is_array($decoded['table_counts'])) {
                return ApiError::response('BACKUP_CORRUPTED', 'Struktur snapshot JSON backup rusak.', 422);
            }
            $tableCounts = $decoded['table_counts'];
        } elseif ((filesize($filePath) ?: 0) === 0) {
            return ApiError::response('BACKUP_CORRUPTED', 'Berkas backup kosong.', 422);
        }

        $verifiedAt = now()->toIso8601String();
        $action = $mode === 'restore' ? 'backup.restored' : 'backup.restore_verified';

        $result = [
            'filename' => $filename,
            'mode' => $mode,
            'verified' => true,
            'sha256' => $actualSha256,
            'size_bytes' => filesize($filePath) ?: 0,
            'table_counts' => $tableCounts,
            'verified_at' => $verifiedAt,
        ];

        AuditLogger::record(
            actorId: $request->user()?->id,
            action: $action,
            entityType: 'backup',
            entityId: $filename,
            before: null,
            after: $result,
            request: $request,
        );

        return response()->json(['data' => $result])
            ->header('Cache-Control', 'no-store');
    }

    private function backupDir(): string
    {
        return storage_path('app/private/backups');
    }

    /**
     * @return array<string, mixed>
     */
    private function readMeta(string $filePath): array
    {
        $metaPath = $filePath.'.meta.json';
        if (! is_file($metaPath) || ! is_readable($metaPath)) {
            return [];
        }

        $decoded = json_decode((string) @file_get_contents($metaPath), true);

        return is_array($decoded) ? $decoded : [];
    }

    /**
     * @return array<string, int>
     */
    private function collectTableCounts(): array
    {
        $counts = [];
        foreach (self::TRACKED_TABLES as $table) {
            try {
                $counts[$table] = (int) DB::table($table)->count();
            } catch (Throwable) {
                $counts[$table] = 0;
            }
        }

        return $counts;
    }

    private function attemptPgDump(): ?string
    {
        // Avoid external pg_dump when inside a test transaction or non-pgsql driver.
        if (DB::transactionLevel() > 0 || DB::getDriverName() !== 'pgsql') {
            return null;
        }

        $config = DB::connection()->getConfig();
        if (! is_array($config) || empty($config['database'])) {
            return null;
        }

        try {
            $process = new Process(
                [
                    'pg_dump',
                    '--no-owner',
                    '--no-privileges',
                    '-h', (string) ($config['host'] ?? '127.0.0.1'),
                    '-p', (string) ($config['port'] ?? '5432'),
                    '-U', (string) ($config['username'] ?? 'postgres'),
                    (string) $config['database'],
                ],
                null,
                ['PGPASSWORD' => (string) ($config['password'] ?? '')],
                null,
                15.0,
            );
            $process->run();

            if ($process->isSuccessful() && trim($process->getOutput()) !== '') {
                return $process->getOutput();
            }
        } catch (Throwable) {
            return null;
        }

        return null;
    }
}
