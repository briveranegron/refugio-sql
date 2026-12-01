<?php

namespace App\Http\Controllers\Play;

use App\Domain\Progress\ProgressService;
use App\Http\Controllers\Controller;
use App\Http\Middleware\EnsurePlayer;
use App\Models\Level;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * POST /niveles/{slug}/pistas → HintResponse (resources/js/game/types.ts).
 */
class HintController extends Controller
{
    public function store(Request $request, Level $level, ProgressService $progress): JsonResponse
    {
        $player = EnsurePlayer::player($request);

        if ($progress->status($player, $level) === ProgressService::LOCKED) {
            return response()->json(['message' => 'Este nivel todavía está cerrado.'], 403);
        }

        $hint = $progress->unlockHint($player, $level);

        if ($hint === null) {
            return response()->json(['message' => 'Este nivel no tiene pistas.'], 404);
        }

        return response()->json($hint);
    }
}
