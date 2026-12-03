<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class HealthTest extends TestCase
{
    public function test_liveness_remains_independent_of_dependencies(): void
    {
        $this->get('/health')
            ->assertOk()
            ->assertExactJson(['status' => 'ok']);
    }

    public function test_readiness_reports_missing_dependencies_and_returns_service_unavailable(): void
    {
        config([
            'database.default' => 'sqlite',
            'database.connections.sqlite.database' => ':memory:',
        ]);
        config(['tatap.biometric.url' => 'http://127.0.0.1:1']);
        config(['cache.stores.readiness.driver' => 'array']);

        $this->get('/health/ready')
            ->assertServiceUnavailable()
            ->assertJsonPath('status', 'degraded')
            ->assertJsonPath('components.biometric', 'failed');
    }

    public function test_readiness_reports_failed_biometric_response(): void
    {
        config([
            'database.default' => 'sqlite',
            'database.connections.sqlite.database' => ':memory:',
        ]);
        config(['tatap.biometric.url' => 'http://biometric:9001']);
        config(['cache.stores.readiness.driver' => 'array']);
        Http::fake(['http://biometric:9001/health' => Http::response([], 503)]);

        $this->get('/health/ready')
            ->assertServiceUnavailable()
            ->assertJsonPath('status', 'degraded')
            ->assertJsonPath('components.biometric', 'failed');
    }

    public function test_readiness_reports_healthy_dependencies(): void
    {
        config([
            'database.default' => 'sqlite',
            'database.connections.sqlite.database' => ':memory:',
        ]);
        config(['tatap.biometric.url' => '']);
        config(['cache.stores.readiness.driver' => 'array']);

        $this->get('/health/ready')
            ->assertOk()
            ->assertJsonPath('status', 'ok')
            ->assertJsonPath('components.database', 'ok')
            ->assertJsonPath('components.valkey', 'ok')
            ->assertJsonPath('components.biometric', 'ok');
    }
}
