<!DOCTYPE html>
<html lang="id" class="h-full">
    <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
        <meta name="color-scheme" content="light">
        <meta name="theme-color" content="#0F172A">
        <meta name="apple-mobile-web-app-capable" content="yes">
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
        <meta name="apple-mobile-web-app-title" content="TATAP Kiosk">
        <meta name="robots" content="noindex, nofollow">
        <link rel="icon" href="/favicon.ico" sizes="48x48">
        <link rel="icon" type="image/svg+xml" href="/icons/favicon.svg">
        <link rel="icon" type="image/png" sizes="32x32" href="/icons/favicon-32x32.png">
        <link rel="apple-touch-icon" sizes="180x180" href="/icons/apple-touch-icon.png">
        <link rel="mask-icon" href="/icons/safari-pinned-tab.svg" color="#0F172A">
        <title>TATAP Kiosk</title>
        @viteReactRefresh
        @vite(['resources/css/kiosk.css', 'resources/kiosk/main.tsx'])
    </head>
    <body class="kiosk-body">
        <div id="kiosk-root"></div>
    </body>
</html>
