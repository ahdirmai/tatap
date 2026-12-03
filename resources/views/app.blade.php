<!DOCTYPE html>
<html lang="id" class="h-full">
    <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <meta name="color-scheme" content="light">
        <meta name="theme-color" content="#0f172a">
        <link rel="icon" type="image/svg+xml" href="/icons/tatap-icon.svg">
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
