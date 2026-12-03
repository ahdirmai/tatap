<?php

namespace App\Support;

use Illuminate\Http\JsonResponse;
use Illuminate\Support\Str;

/**
 * Stable error envelope from 03 §4.1.
 */
class ApiError
{
    /**
     * @param  array<string, string>  $headers
     */
    public static function response(string $code, string $message, int $status, array $headers = []): JsonResponse
    {
        return response()
            ->json([
                'error' => [
                    'code' => $code,
                    'message' => $message,
                    'request_id' => (string) Str::ulid(),
                ],
            ], $status, ['Cache-Control' => 'no-store'] + $headers);
    }
}
