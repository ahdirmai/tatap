<?php

return [

    // Internal-only biometric service (03 §4.8). Never exposed through Caddy.
    'biometric_url' => env('BIOMETRIC_URL', 'http://biometric:9001'),

    // Seconds; readiness must fail closed instead of hanging the health probe.
    'biometric_timeout' => (float) env('HEALTH_BIOMETRIC_TIMEOUT', 2),

    // Readiness fails when free space on the storage volume drops below this (05 §6: alert >85% used).
    'disk_min_free_percent' => (int) env('HEALTH_DISK_MIN_FREE_PERCENT', 15),

    // License artifact location (05 §3.6). PLAT-06 replaces the presence check with Ed25519
    // verification and grace state; this only proves the artifact is there and readable.
    'license_path' => env('LICENSE_PATH', storage_path('license/license.json')),

];
