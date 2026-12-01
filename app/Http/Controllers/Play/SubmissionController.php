<?php

namespace App\Http\Controllers\Play;

use App\Domain\Bestiary\Discoveries;
use App\Domain\Levels\CheckSpecFactory;
use App\Domain\Levels\Dataset;
use App\Domain\Levels\LevelType;
use App\Domain\Progress\ProgressService;
use App\Domain\Sql\Checking\AttemptEvaluator;
use App\Domain\Sql\Sandbox\SandboxBusyException;
use App\Domain\Sql\Sandbox\SandboxGate;
use App\Http\Controllers\Controller;
use App\Http\Middleware\EnsurePlayer;
use App\Models\Level;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * POST /niveles/{slug}/entregas → SubmitResponse (resources/js/game/types.ts).
 */
class SubmissionController extends Controller
{
    public function store(
        Request $request,
        Level $level,
        AttemptEvaluator $evaluator,
        CheckSpecFactory $specs,
        ProgressService $progress,
        SandboxGate $gate,
        Discoveries $discoveries,
    ): JsonResponse {
        $data = $request->validate([
            'sql' => ['nullable', 'string', 'max:20000'],
            'predicted' => ['nullable', 'integer', 'min:0', 'max:1000000'],
        ]);

        $player = EnsurePlayer::player($request);

        if ($progress->status($player, $level) === ProgressService::LOCKED) {
            return response()->json(['message' => 'Este nivel todavía está cerrado.'], 403);
        }

        $sql = (string) ($data['sql'] ?? '');
        $predicted = isset($data['predicted']) ? (int) $data['predicted'] : null;
        $dataset = Dataset::query()->where('slug', $level->dataset_slug)->firstOrFail();

        $startedAt = hrtime(true);

        try {
            $evaluation = $gate->forPlayer(
                $player->id,
                fn () => $evaluator->evaluate($specs->forLevel($level, $dataset), $sql),
            );
        } catch (SandboxBusyException $busy) {
            return response()
                ->json(['message' => $busy->getMessage()], $busy->perPlayer ? 409 : 503)
                ->header('Retry-After', '2');
        }

        $durationMs = (int) ((hrtime(true) - $startedAt) / 1_000_000);

        $discoveredBefore = $evaluation->correct ? $discoveries->slugs($player) : [];

        $result = $progress->recordAttempt($player, $level, $sql, $evaluation, $predicted, $durationMs);

        // Species unlocked by this very submission (first solve of a level that reveals new ones).
        $discovered = $evaluation->correct
            ? $discoveries->cardsFor(array_values(array_diff($discoveries->slugs($player), $discoveredBefore)))
            : [];

        // Until a prediction is fixed, a diff would give the row count away.
        $diff = $level->type === LevelType::Predict && $result['predicted'] === null ? null : $evaluation->diff;

        return response()->json([
            'correct' => $evaluation->correct,
            'mismatch' => $evaluation->mismatch?->value,
            'message' => $evaluation->message(),
            'error' => $evaluation->error,
            'misconception' => $evaluation->misconception?->toArray(),
            'diff' => $diff,
            'stars' => $result['stars'],
            'xpGained' => $result['xpGained'],
            'player' => $progress->summary($player->refresh()),
            'success' => $evaluation->correct ? $level->content['success'] : [],
            'next' => $evaluation->correct ? $progress->neighbours($level)['next'] : null,
            'discovered' => $discovered,
        ]);
    }
}
