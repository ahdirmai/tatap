<?php

namespace App\Support\Health;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Redis;
use Throwable;

/**
 * Readiness probe for 03 §4.7: DB, Valkey, biometric model, disk, license.
 * Every check fails closed and never leaks secrets or PII in the payload.
 */
final class Readiness
{
    /** @return array<string, 'ok'|'present'|'failed'> */
    public function components(): array
    {
        return [
            'db' => $this->state(fn () => DB::select('select 1') !== []),
            'valkey' => $this->state(fn () => (bool) Redis::connection()->ping()),
            'biometric' => $this->state(fn () => $this->biometricReady()),
            'disk' => $this->state(fn () => $this->diskHasRoom()),
            'license' => $this->licensePresent() ? 'present' : 'failed',
        ];
    }

    /** @return list<string> */
    public function failed(array $components): array
    {
        return array_keys(array_filter($components, fn (string $state) => $state === 'failed'));
    }

    private function state(callable $check): string
    {
        try {
            return $check() ? 'ok' : 'failed';
        } catch (Throwable) {
            return 'failed';
        }
    }

    private function biometricReady(): bool
    {
        $timeout = max(0.1, (float) config('health.biometric_timeout', 2));

        $response = Http::connectTimeout($timeout)
            ->timeout($timeout)
            ->acceptJson()
            ->get(rtrim((string) config('health.biometric_url'), '/').'/health');

        // The model must be loaded, not merely the process alive (03 §4.8).
        return $response->ok()
            && $response->json('status') === 'ok'
            && $response->json('model.loaded') === true;
    }

    private function diskHasRoom(): bool
    {
        $path = storage_path();
        $free = @disk_free_space($path);
        $total = @disk_total_space($path);
        $minimum = (float) config('health.disk_min_free_percent', 15);

        if (! is_float($free) || ! is_float($total) || $total <= 0) {
            return false;
        }

        return ($free / $total) * 100 >= $minimum;
    }

    // ponytail: presence only. PLAT-06 replaces this with Ed25519 verification + grace state.
    private function licensePresent(): bool
    {
        $path = (string) config('health.license_path', '');

        return $path !== '' && is_file($path) && is_readable($path);
    }
}
