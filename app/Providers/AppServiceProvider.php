<?php

namespace App\Providers;

use App\Http\Middleware\EnsurePlayer;
use Carbon\CarbonImmutable;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Date;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;
use Illuminate\Validation\Rules\Password;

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
        $this->configureDefaults();
        $this->configureRateLimiting();
    }

    /**
     * Game endpoints are limited per player (a classroom behind one NAT shares an IP) with a
     * generous per-IP ceiling on top. Laravel's middleware priority runs the throttle before
     * EnsurePlayer, so the player is identified from the request itself (see EnsurePlayer::rateLimitKey).
     */
    protected function configureRateLimiting(): void
    {
        RateLimiter::for('play-submit', fn (Request $request) => [
            Limit::perMinute(20)->by('submit:'.EnsurePlayer::rateLimitKey($request)),
            Limit::perMinute(200)->by('submit-ip:'.$request->ip()),
        ]);

        RateLimiter::for('play-hint', fn (Request $request) => [
            Limit::perMinute(30)->by('hint:'.EnsurePlayer::rateLimitKey($request)),
            Limit::perMinute(300)->by('hint-ip:'.$request->ip()),
        ]);
    }

    /**
     * Configure default behaviors for production-ready applications.
     */
    protected function configureDefaults(): void
    {
        Date::use(CarbonImmutable::class);

        DB::prohibitDestructiveCommands(
            app()->isProduction(),
        );

        Password::defaults(fn (): ?Password => app()->isProduction()
            ? Password::min(12)
                ->mixedCase()
                ->letters()
                ->numbers()
                ->symbols()
                ->uncompromised()
            : null,
        );
    }
}
