<?php

namespace App\Http\Controllers;

use App\Services\AuditLogger;
use App\Services\LicenseService;
use App\Support\ApiError;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use InvalidArgumentException;

/**
 * Offline Ed25519 license status and activation controller (F-07, 03 §2.2).
 */
class LicenseController extends Controller
{
    public function __construct(
        private readonly LicenseService $licenseService,
    ) {}

    public function show(): JsonResponse
    {
        return response()->json([
            'data' => $this->licenseService->status(persistState: true),
        ])->header('Cache-Control', 'no-store');
    }

    public function activate(Request $request): JsonResponse
    {
        $rawLicense = null;

        if ($request->hasFile('license_file')) {
            $request->validate([
                'license_file' => ['required', 'file', 'max:64'],
            ]);
            $rawLicense = (string) file_get_contents($request->file('license_file')->getRealPath());
        } else {
            $validated = $request->validate([
                'license_key' => ['required', 'string', 'max:65535'],
            ]);
            $rawLicense = $validated['license_key'];
        }

        $before = $this->licenseService->status(persistState: false);

        try {
            $status = $this->licenseService->activate($rawLicense);
        } catch (InvalidArgumentException $e) {
            return ApiError::response('INVALID_LICENSE', $e->getMessage(), 422);
        }

        AuditLogger::record(
            actorId: $request->user()?->id,
            action: 'license.activated',
            entityType: 'school_settings',
            entityId: '1',
            before: [
                'status' => $before['status'],
                'expires_at' => $before['expires_at'],
                'licensed_fingerprint' => $before['licensed_fingerprint'],
            ],
            after: [
                'status' => $status['status'],
                'expires_at' => $status['expires_at'],
                'licensed_fingerprint' => $status['licensed_fingerprint'],
                'signature_verified' => $status['signature_verified'],
            ],
            request: $request,
        );

        return response()->json([
            'data' => $status,
        ])->header('Cache-Control', 'no-store');
    }
}
