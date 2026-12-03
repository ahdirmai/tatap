<?php

namespace Tests\Feature;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;
use Mockery;
use Tests\TestCase;

class ReadinessTest extends TestCase
{
    private string $licensePath;

    protected function setUp(): void
    {
        parent::setUp();

        $this->licensePath = tempnam(sys_get_temp_dir(), 'tatap-license-');
        config([
            'health.license_path' => $this->licensePath,
            // The host running the suite must not decide the disk verdict.
            'health.disk_min_free_percent' => 0,
        ]);

        $this->fakeValkey();
    }

    protected function tearDown(): void
    {
        @unlink($this->licensePath);

        parent::tearDown();
    }

    public function test_ready_returns_200_when_all_components_are_healthy(): void
    {
        $this->fakeBiometric(loaded: true);

        $this->get('/health/ready')
            ->assertOk()
            ->assertExactJson([
                'status' => 'ok',
                'components' => [
                    'db' => 'ok',
                    'valkey' => 'ok',
                    'biometric' => 'ok',
                    'disk' => 'ok',
                    'license' => 'present',
                ],
                'failed' => [],
            ]);
    }

    public function test_biometric_outage_returns_503_and_names_the_component(): void
    {
        Http::fake(fn () => throw new ConnectionException('biometric down'));

        $this->get('/health/ready')
            ->assertStatus(503)
            ->assertJsonPath('status', 'unavailable')
            ->assertJsonPath('components.biometric', 'failed')
            ->assertJsonPath('failed', ['biometric']);
    }

    public function test_biometric_without_loaded_model_is_not_ready(): void
    {
        $this->fakeBiometric(loaded: false);

        $this->get('/health/ready')
            ->assertStatus(503)
            ->assertJsonPath('components.biometric', 'failed')
            ->assertJsonPath('failed', ['biometric']);
    }

    public function test_valkey_outage_returns_503_and_names_the_component(): void
    {
        $connection = Mockery::mock();
        $connection->shouldReceive('ping')->andThrow(new \RuntimeException('valkey down'));
        $this->app->instance('redis', Mockery::mock(['connection' => $connection]));
        $this->fakeBiometric(loaded: true);

        $this->get('/health/ready')
            ->assertStatus(503)
            ->assertJsonPath('components.valkey', 'failed')
            ->assertJsonPath('failed', ['valkey']);
    }

    public function test_disk_below_threshold_returns_503(): void
    {
        config(['health.disk_min_free_percent' => 101]);
        $this->fakeBiometric(loaded: true);

        $this->get('/health/ready')
            ->assertStatus(503)
            ->assertJsonPath('components.disk', 'failed')
            ->assertJsonPath('failed', ['disk']);
    }

    public function test_missing_license_artifact_returns_503(): void
    {
        config(['health.license_path' => sys_get_temp_dir().'/tatap-license-missing-'.uniqid()]);
        $this->fakeBiometric(loaded: true);

        $this->get('/health/ready')
            ->assertStatus(503)
            ->assertJsonPath('components.license', 'failed')
            ->assertJsonPath('failed', ['license']);
    }

    private function fakeValkey(): void
    {
        $connection = Mockery::mock();
        $connection->shouldReceive('ping')->andReturnTrue();
        $this->app->instance('redis', Mockery::mock(['connection' => $connection]));
    }

    private function fakeBiometric(bool $loaded): void
    {
        Http::fake(['*/health' => Http::response([
            'status' => 'ok',
            'service' => 'biometric',
            'model' => ['loaded' => $loaded, 'version' => 'sface-2021dec'],
        ])]);
    }
}
