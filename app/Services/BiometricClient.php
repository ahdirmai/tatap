<?php

namespace App\Services;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;
use RuntimeException;

/**
 * Internal HTTP client for the stateless Rust biometric service (03 §4.8).
 *
 * Never logs face crops, embeddings, or the bearer service token.
 */
class BiometricClient
{
    private const EXPECTED_DIMENSIONS = 128;

    private const DEFAULT_SPOOF_THRESHOLD = 0.5;

    /**
     * Send a JPEG face crop to POST /v1/embed and return structured inference output.
     *
     * @return array{
     *     embedding: list<float>,
     *     quality_score: float,
     *     spoof_score: float,
     *     is_spoof: bool,
     *     model_version: string
     * }
     *
     * @throws BiometricUnavailableException
     * @throws BiometricQualityException
     */
    public function embed(string $jpegBytes, string $filename = 'face_crop.jpg'): array
    {
        if ($jpegBytes === '') {
            throw new BiometricQualityException('Crop wajah kosong.', 'missing_face_crop');
        }

        $baseUrl = rtrim((string) config('tatap.biometric.url', 'http://127.0.0.1:9001'), '/');
        $token = (string) config('tatap.biometric.token', '');
        $timeout = max(0.2, (float) config('tatap.biometric.timeout', 2.0));

        try {
            $request = Http::connectTimeout($timeout)
                ->timeout($timeout)
                ->acceptJson();

            if ($token !== '') {
                $request = $request->withToken($token);
            }

            $response = $request
                ->attach('face_crop', $jpegBytes, $filename, ['Content-Type' => 'image/jpeg'])
                ->post($baseUrl.'/v1/embed');
        } catch (ConnectionException $e) {
            throw new BiometricUnavailableException('Layanan biometrik tidak dapat dihubungi.', 503, $e);
        }

        $status = $response->status();
        $json = $response->json();

        if (in_array($status, [400, 413, 415, 422], true)) {
            $errorCode = is_array($json) && isset($json['error']) && is_string($json['error'])
                ? $json['error']
                : 'low_quality';

            throw new BiometricQualityException('Kualitas gambar wajah tidak memadai.', $errorCode);
        }

        if (! $response->successful() || ! is_array($json)) {
            throw new BiometricUnavailableException('Layanan biometrik mengembalikan respons gagal.', $status);
        }

        $embedding = $json['embedding'] ?? null;

        if (! is_array($embedding) || count($embedding) !== self::EXPECTED_DIMENSIONS) {
            throw new BiometricUnavailableException('Respons embedding biometrik tidak valid.', 502);
        }

        $floats = [];
        foreach ($embedding as $value) {
            if (! is_int($value) && ! is_float($value) && ! is_numeric($value)) {
                throw new BiometricUnavailableException('Nilai vektor embedding tidak valid.', 502);
            }
            $float = (float) $value;
            if (! is_finite($float)) {
                throw new BiometricUnavailableException('Nilai vektor embedding tidak finite.', 502);
            }
            $floats[] = $float;
        }

        $qualityScore = isset($json['quality_score'])
            ? (float) $json['quality_score']
            : (isset($json['quality']) ? (float) $json['quality'] : 1.0);

        $spoofScore = isset($json['spoof_score']) ? (float) $json['spoof_score'] : 0.0;

        $isSpoof = array_key_exists('is_spoof', $json)
            ? (bool) $json['is_spoof']
            : $spoofScore >= self::DEFAULT_SPOOF_THRESHOLD;

        $modelVersion = isset($json['model_version']) && is_string($json['model_version']) && $json['model_version'] !== ''
            ? $json['model_version']
            : (string) config('tatap.biometric.model_version', 'sface-2021dec');

        return [
            'embedding' => $floats,
            'quality_score' => $qualityScore,
            'spoof_score' => $spoofScore,
            'is_spoof' => $isSpoof,
            'model_version' => $modelVersion,
        ];
    }

    /**
     * Format a 128-d float vector into PostgreSQL pgvector literal syntax.
     *
     * @param  list<float>  $embedding
     */
    public static function toPgVector(array $embedding): string
    {
        return '['.implode(',', array_map(static fn (float $v): string => sprintf('%.8f', $v), $embedding)).']';
    }
}

class BiometricUnavailableException extends RuntimeException {}

class BiometricQualityException extends RuntimeException
{
    public function __construct(
        string $message,
        public readonly string $reasonCode = 'low_quality',
    ) {
        parent::__construct($message, 422);
    }
}
