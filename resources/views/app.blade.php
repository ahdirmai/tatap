<!DOCTYPE html>
<html lang="id" class="h-full">
    <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <meta name="color-scheme" content="light">
        <meta name="theme-color" content="#0F172A">
        <meta name="application-name" content="TATAP">
        <meta name="apple-mobile-web-app-title" content="TATAP">
        @unless(request()->is('portal*'))
            <meta name="apple-mobile-web-app-capable" content="yes">
            <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
        @endunless
        <meta name="msapplication-TileColor" content="#0F172A">
        <meta name="msapplication-TileImage" content="/icons/mstile-150x150.png">

        {{-- Generic Privacy-Safe Open Graph Preview (Zero Student PII — PRIV-01..03) --}}
        <meta property="og:type" content="website">
        <meta property="og:locale" content="id_ID">
        <meta property="og:site_name" content="TATAP">
        <meta property="og:title" content="TATAP — Portal Kehadiran &amp; Gerbang Sekolah">
        <meta property="og:description" content="Sistem presensi gerbang wajah cepat, validasi jam pelajaran, dan portal bukti kehadiran resmi sekolah.">
        <meta property="og:image" content="{{ asset('brand/og-portal.png') }}">
        <meta property="og:image:width" content="1200">
        <meta property="og:image:height" content="630">
        <meta property="og:image:type" content="image/png">
        <meta name="twitter:card" content="summary_large_image">
        <meta name="twitter:image" content="{{ asset('brand/og-portal.png') }}">

        {{-- Complete Web & PWA Icon Set --}}
        <link rel="icon" href="/favicon.ico" sizes="48x48">
        <link rel="icon" type="image/svg+xml" href="/icons/favicon.svg">
        <link rel="icon" type="image/png" sizes="32x32" href="/icons/favicon-32x32.png">
        <link rel="icon" type="image/png" sizes="16x16" href="/icons/favicon-16x16.png">
        <link rel="apple-touch-icon" sizes="180x180" href="/icons/apple-touch-icon.png">
        <link rel="mask-icon" href="/icons/safari-pinned-tab.svg" color="#0F172A">
        @unless(request()->is('portal*'))
            <link rel="manifest" href="/manifest.webmanifest">
        @endunless
        <title inertia>{{ config('app.name', 'TATAP') }}</title>
        @viteReactRefresh
        @vite(['resources/css/app.css', 'resources/js/app.tsx'])
        @inertiaHead
    </head>
    <body class="h-full">
        @inertia
        @if(request()->is('app*'))
        <script>
            if ('serviceWorker' in navigator) {
                window.addEventListener('load', function () {
                    navigator.serviceWorker.register('/sw.js', { scope: '/app' }).catch(function () {});
                });
            }
        </script>
        @endif
    </body>
</html>
