<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// Removes idle guest players (see Player::prunable). Needs the scheduler: `php artisan schedule:run` every minute.
Schedule::command('model:prune')->daily();
