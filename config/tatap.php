<?php

return [
    'white_label' => filter_var(env('TATAP_WHITE_LABEL', true), FILTER_VALIDATE_BOOLEAN),
    'deployment_mode' => env('TATAP_DEPLOYMENT_MODE', 'dedicated_whitelabel'), // saas | dedicated_whitelabel | on_premise

    'biometric' => [
        'url' => env('BIOMETRIC_URL', env('BIOMETRIC_SERVICE_URL', 'http://127.0.0.1:9001')),
        'token' => env('BIOMETRIC_SERVICE_TOKEN', ''),
        'timeout' => (float) env('BIOMETRIC_TIMEOUT', 2.0),
        'model_version' => env('FACE_MODEL_VERSION', 'sface-2021dec'),
    ],

    'kiosk' => [
        'hmac_window_seconds' => (int) env('KIOSK_HMAC_WINDOW_SECONDS', 60),
        'pairing_ttl_seconds' => (int) env('KIOSK_PAIRING_TTL_SECONDS', 600),
        'totp_step_seconds' => 10,
        'totp_max_age_seconds' => 12,
        'totp_replay_ttl_seconds' => 20,
        'max_sync_batch_events' => 100,
        'max_clock_skew_seconds' => 120,
    ],

    'whatsapp' => [
        'provider' => env('WA_PROVIDER', 'WAHA'), // WAHA | CLOUD_API
        'plan' => strtoupper((string) env('WA_PLAN', 'FREE')), // FREE | PAID
        'free_weekly_limit' => (int) env('WA_FREE_WEEKLY_LIMIT', 100),
        // FREE tenants send through the TATAP shared gateway/session.
        'shared' => [
            'base_url' => env('TATAP_SHARED_WAHA_BASE_URL', env('WAHA_BASE_URL', 'http://waha:3000')),
            'api_key' => env('TATAP_SHARED_WAHA_API_KEY', env('WAHA_API_KEY', '')),
            'session' => env('TATAP_SHARED_WAHA_SESSION', env('WAHA_SESSION', 'default')),
        ],
        'fallback_provider' => env('WA_FALLBACK_PROVIDER', 'CLOUD_API'),
        'max_attempts' => 3,
        'waha' => [
            'base_url' => env('WAHA_BASE_URL', 'http://waha:3000'),
            'api_key' => env('WAHA_API_KEY', ''),
            'session' => env('WAHA_SESSION', 'default'),
            'webhook_secret' => env('WAHA_WEBHOOK_SECRET', ''),
            'timeout' => (float) env('WAHA_TIMEOUT', 5.0),
        ],
        'cloud_api' => [
            'base_url' => env('WA_CLOUD_API_URL', 'https://graph.facebook.com/v21.0'),
            'phone_number_id' => env('WA_CLOUD_PHONE_NUMBER_ID', ''),
            'access_token' => env('WA_CLOUD_ACCESS_TOKEN', ''),
            'app_secret' => env('WA_CLOUD_APP_SECRET', ''),
            'timeout' => (float) env('WA_CLOUD_TIMEOUT', 5.0),
        ],
    ],

    'license' => [
        'path' => env('LICENSE_FILE_PATH', storage_path('license/license.json')),
        'public_key' => env('LICENSE_PUBLIC_KEY', ''),
        'grace_days' => (int) env('LICENSE_GRACE_DAYS', 14),
    ],
];
