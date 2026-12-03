<?php

namespace Tests\Feature;

use Tests\TestCase;

class HealthTest extends TestCase
{
    public function test_liveness_remains_independent_of_dependencies(): void
    {
        config(['app.version' => '1.0.0']);

        $this->get('/health')
            ->assertOk()
            ->assertExactJson(['status' => 'ok', 'version' => '1.0.0']);
    }

    public function test_health_version_follows_release_config(): void
    {
        config(['app.version' => '1.2.3']);

        $this->get('/health')
            ->assertOk()
            ->assertJsonPath('version', '1.2.3');
    }
}
