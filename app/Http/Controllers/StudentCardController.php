<?php

namespace App\Http\Controllers;

use App\Services\TotpService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Dynamic student TOTP QR card endpoint (F-24, 03 §4.5a).
 *
 * Never exposes the TOTP secret or identity_number in the response.
 */
class StudentCardController extends Controller
{
    public function __construct(
        private readonly TotpService $totpService,
    ) {}

    public function qr(Request $request): JsonResponse
    {
        $payload = $this->totpService->issuePayload($request->user());

        return response()->json([
            'data' => $payload,
        ])->header('Cache-Control', 'no-store');
    }
}
