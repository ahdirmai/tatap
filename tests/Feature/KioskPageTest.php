<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\Route;
use Tests\TestCase;

class KioskPageTest extends TestCase
{
    public function test_kiosk_route_is_registered_outside_the_web_group(): void
    {
        $route = Route::getRoutes()->getByName('kiosk');

        $this->assertNotNull($route);
        $this->assertSame([], $route->gatherMiddleware());
    }

    public function test_kiosk_page_renders_the_standalone_bundle_without_session_csrf_or_inertia(): void
    {
        $response = $this->withoutVite()->get('/kiosk');

        $response->assertOk();
        $response->assertSee('id="kiosk-root"', false);
        $response->assertSee('TATAP Kiosk');
        $response->assertDontSee('@inertia', false);
        $response->assertDontSee('csrf-token', false);
        $response->assertDontSee('resources/js/app.tsx', false);
    }
}
