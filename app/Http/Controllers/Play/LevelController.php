<?php

namespace App\Http\Controllers\Play;

use App\Domain\Levels\Dataset;
use App\Domain\Progress\ProgressService;
use App\Http\Controllers\Controller;
use App\Http\Middleware\EnsurePlayer;
use App\Models\Level;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class LevelController extends Controller
{
    public function show(Request $request, Level $level, PlayProps $props, ProgressService $progress): Response|RedirectResponse
    {
        $player = EnsurePlayer::player($request);

        if ($progress->status($player, $level) === ProgressService::LOCKED) {
            return redirect()->route('play.map');
        }

        $dataset = Dataset::query()->where('slug', $level->dataset_slug)->firstOrFail();

        return Inertia::render('play/Level', $props->level($player, $level->loadMissing('chapter'), $dataset));
    }
}
