<?php

namespace App\Http\Controllers;

use Illuminate\Contracts\View\View;

/**
 * Serves the standalone kiosk bundle. Registered outside the web middleware
 * group: no session, CSRF, or Inertia payload (12 §1, 04 §5).
 */
final class KioskPageController
{
    public function __invoke(): View
    {
        return view('kiosk');
    }
}
