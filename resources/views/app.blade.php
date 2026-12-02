<!DOCTYPE html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}"  @class(['dark' => ($appearance ?? 'system') == 'dark'])>
    <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">

        {{-- Inline script to detect system dark mode preference and apply it immediately --}}
        <script>
            (function() {
                const appearance = '{{ $appearance ?? "system" }}';

                if (appearance === 'system') {
                    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;

                    if (prefersDark) {
                        document.documentElement.classList.add('dark');
                    }
                }
            })();
        </script>

        {{-- Inline style to set the HTML background color based on our theme in app.css --}}
        <style>
            /* The game's night sky, so there is no white flash before the page paints. */
            html,
            html.dark {
                background-color: #2a2350;
            }
        </style>

        @php
            $siteUrl = rtrim(config('app.url'), '/');
            $siteDescription = 'Aprende SQL desde cero cuidando dragoncitos en el Valle Bruma. Gratis, en español y sin registro.';
        @endphp
        <meta name="description" content="{{ $siteDescription }}">
        <meta name="theme-color" content="#2a2350">
        <meta name="author" content="AngelinS y BryanR">

        <meta property="og:type" content="website">
        <meta property="og:site_name" content="Refugio SQL">
        <meta property="og:locale" content="es_ES">
        <meta property="og:title" content="Refugio SQL · Aprende SQL cuidando dragoncitos">
        <meta property="og:description" content="{{ $siteDescription }}">
        <meta property="og:url" content="{{ $siteUrl }}">
        <meta property="og:image" content="{{ $siteUrl }}/og-image.jpg">
        <meta property="og:image:width" content="1200">
        <meta property="og:image:height" content="630">
        <meta property="og:image:alt" content="Dragoncitos en el Valle Bruma bajo el título Refugio SQL">
        <meta name="twitter:card" content="summary_large_image">
        <meta name="twitter:title" content="Refugio SQL · Aprende SQL cuidando dragoncitos">
        <meta name="twitter:description" content="{{ $siteDescription }}">
        <meta name="twitter:image" content="{{ $siteUrl }}/og-image.jpg">

        <link rel="icon" href="/favicon.ico" sizes="48x48">
        <link rel="icon" href="/favicon.svg" type="image/svg+xml">
        <link rel="icon" href="/favicon-32.png" type="image/png" sizes="32x32">
        <link rel="apple-touch-icon" href="/apple-touch-icon.png">
        <link rel="manifest" href="/site.webmanifest">

        @fonts

        @vite(['resources/css/app.css', 'resources/js/app.ts', "resources/js/pages/{$page['component']}.vue"])
        <x-inertia::head>
            <title>{{ config('app.name', 'Laravel') }}</title>
        </x-inertia::head>
    </head>
    <body class="font-sans antialiased">
        <x-inertia::app />
    </body>
</html>
