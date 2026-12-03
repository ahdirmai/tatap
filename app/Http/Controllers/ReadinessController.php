<?php

namespace App\Http\Controllers;

use App\Support\Health\Readiness;
use Illuminate\Http\JsonResponse;

final class ReadinessController
{
    public function __invoke(Readiness $readiness): JsonResponse
    {
        $components = $readiness->components();
        $failed = $readiness->failed($components);

        return response()->json([
            'status' => $failed === [] ? 'ok' : 'unavailable',
            'components' => $components,
            'failed' => $failed,
        ], $failed === [] ? 200 : 503);
    }
}
