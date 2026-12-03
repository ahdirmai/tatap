<?php

namespace App\Providers;

use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        // 03 §4.1: login is limited to 5 requests per minute per IP.
        RateLimiter::for('login', static fn (Request $request): Limit => Limit::perMinute(5)->by($request->ip()));

        // Behind a reverse proxy (Daytona/Caddy) the request host is the internal one;
        // absolute redirects must still point at the configured public origin.
        $appUrl = (string) config('app.url');
        if ($appUrl !== '' && ! $this->app->runningUnitTests()) {
            URL::forceRootUrl($appUrl);
            if (str_starts_with($appUrl, 'https://')) {
                URL::forceScheme('https');
            }
        }
    }
}
