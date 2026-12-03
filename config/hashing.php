<?php

return [

    // 03 §2.2: staff/student passwords are Argon2id via the Laravel hasher.
    'driver' => env('HASH_DRIVER', 'argon2id'),

    'argon' => [
        'memory' => env('ARGON_MEMORY', 65536),
        'threads' => env('ARGON_THREADS', 1),
        'time' => env('ARGON_TIME', 4),
        'verify' => env('HASH_VERIFY', true),
    ],

    'rehash_on_login' => true,

];
