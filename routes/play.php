<?php

use App\Http\Controllers\Play\HintController;
use App\Http\Controllers\Play\LevelController;
use App\Http\Controllers\Play\MapController;
use App\Http\Controllers\Play\SubmissionController;
use App\Http\Middleware\EnsurePlayer;
use Illuminate\Support\Facades\Route;

// Game routes: no login required. Guests get a player through the refugio_guest cookie.
// The throttles run after EnsurePlayer, so they are counted per player (see AppServiceProvider).
Route::middleware(EnsurePlayer::class)->group(function () {
    Route::get('refugio', MapController::class)->name('play.map');

    Route::get('niveles/{level:slug}', [LevelController::class, 'show'])->name('play.level');

    Route::post('niveles/{level:slug}/entregas', [SubmissionController::class, 'store'])
        ->middleware('throttle:play-submit')
        ->name('play.submit');

    Route::post('niveles/{level:slug}/pistas', [HintController::class, 'store'])
        ->middleware('throttle:play-hint')
        ->name('play.hint');
});
