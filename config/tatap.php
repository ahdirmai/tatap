<?php

return [

    // PLAT-02 readiness. Empty URL means "biometric not configured yet" and is
    // reported as ok by the PLAT-01 skeleton; set BIOMETRIC_URL to check it.
    'biometric' => [
        'url' => env('BIOMETRIC_URL'),
        'timeout' => (int) env('BIOMETRIC_TIMEOUT', 2),
    ],

];
