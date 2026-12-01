<?php

namespace App\Http\Controllers\Play;

use App\Http\Controllers\Controller;
use App\Http\Middleware\EnsurePlayer;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/**
 * GET /manual → ManualProps (resources/js/game/types.ts).
 */
class ManualController extends Controller
{
    public function __invoke(Request $request, PlayProps $props): Response
    {
        return Inertia::render('play/Manual', $props->manual(EnsurePlayer::player($request)));
    }
}
