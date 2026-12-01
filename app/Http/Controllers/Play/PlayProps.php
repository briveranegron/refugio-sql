<?php

namespace App\Http\Controllers\Play;

use App\Domain\Levels\Dataset;
use App\Domain\Progress\ProgressService;
use App\Models\Chapter;
use App\Models\Level;
use App\Models\LevelProgress;
use App\Models\Player;

/**
 * Builds Inertia props exactly as typed in resources/js/game/types.ts (MapProps, LevelProps).
 * Every field is listed explicitly: solution, expected results and hidden datasets never appear.
 */
class PlayProps
{
    public function __construct(private readonly ProgressService $progress) {}

    /** @return array<string, mixed> MapProps */
    public function map(Player $player): array
    {
        $statuses = $this->progress->statuses($player);
        $progress = $this->progress->progressFor($player);
        $levelsByChapter = $this->progress->orderedLevels()->groupBy('chapter_id');

        $chapters = Chapter::query()->orderBy('position')->get()->map(fn (Chapter $chapter) => [
            'slug' => $chapter->slug,
            'position' => $chapter->position,
            'title' => $chapter->title,
            'intro' => $chapter->intro,
            'zone' => $chapter->zone,
            'levels' => $levelsByChapter->get($chapter->id, collect())->map(fn (Level $level) => [
                'slug' => $level->slug,
                'position' => $level->position,
                'title' => $level->title,
                'type' => $level->type->value,
                'status' => $statuses[$level->id] ?? ProgressService::LOCKED,
                'stars' => $progress->get($level->id)->stars ?? 0,
            ])->values()->all(),
        ])->values()->all();

        return [
            'chapters' => $chapters,
            'player' => $this->progress->summary($player),
        ];
    }

    /** @return array<string, mixed> LevelProps */
    public function level(Player $player, Level $level, Dataset $dataset): array
    {
        $content = $level->content;
        /** @var LevelProgress|null $progress */
        $progress = $this->progress->progressFor($player)->get($level->id);

        return [
            'level' => [
                'slug' => $level->slug,
                'title' => $level->title,
                'type' => $level->type->value,
                'concepts' => $level->concepts,
                'character' => $content['character'],
                'briefing' => $content['briefing'],
                'task' => $content['task'],
                'starterSql' => $content['starterSql'],
                'check' => ['mode' => 'result', 'orderMatters' => $level->order_matters],
                'visualize' => $content['visualize'],
                'hintsTotal' => count($level->hints),
                'predict' => $content['predict'],
                'chapter' => [
                    'slug' => $level->chapter->slug,
                    'title' => $level->chapter->title,
                    'position' => $level->chapter->position,
                ],
                'position' => $level->position,
            ],
            'dataset' => [
                'setupSql' => $dataset->setup_sql,
                'tables' => $dataset->tables,
            ],
            'hints' => $this->progress->unlockedHints($player, $level),
            'progress' => [
                'status' => $this->progress->status($player, $level),
                'stars' => $progress->stars ?? 0,
                'hintsUsed' => $progress->hints_used ?? 0,
                'predicted' => $progress?->predicted,
            ],
            'nav' => $this->progress->neighbours($level),
            'player' => $this->progress->summary($player),
        ];
    }
}
