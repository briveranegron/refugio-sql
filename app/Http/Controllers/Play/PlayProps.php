<?php

namespace App\Http\Controllers\Play;

use App\Domain\Bestiary\Discoveries;
use App\Domain\Levels\Dataset;
use App\Domain\Progress\ProgressService;
use App\Models\Chapter;
use App\Models\Concept;
use App\Models\Level;
use App\Models\LevelProgress;
use App\Models\Player;

/**
 * Builds Inertia props exactly as typed in resources/js/game/types.ts (MapProps, LevelProps,
 * ManualProps, BestiaryProps).
 * Every field is listed explicitly: solution, expected results and hidden datasets never appear.
 */
class PlayProps
{
    public function __construct(
        private readonly ProgressService $progress,
        private readonly Discoveries $discoveries,
    ) {}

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
                'zone' => $level->chapter->zone,
                // Optional content (levels synced before these fields existed have none).
                'intro' => $content['intro'] ?? null,
                'lesson' => $content['lesson'] ?? null,
                'newColumns' => $content['newColumns'] ?? [],
            ],
            'dataset' => [
                'setupSql' => $dataset->setup_sql,
                'tables' => $dataset->tables,
                'lookup' => $dataset->lookup ?? [],
                // The tables the level is about (its solution reads them); the rest fold away.
                'focusTables' => $this->focusTables($content, $dataset),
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

    /**
     * @param  array<string, mixed>  $content
     * @return list<string>
     */
    private function focusTables(array $content, Dataset $dataset): array
    {
        $all = array_column($dataset->tables ?? [], 'name');
        $focus = array_values(array_intersect($all, (array) ($content['focusTables'] ?? [])));

        // Levels synced before focusTables existed: every table is in focus.
        return $focus === [] ? $all : $focus;
    }

    /**
     * ManualProps. A concept is learned once a solved level uses it; until then its example (which
     * may be close to a solution) stays hidden and learnedIn says where it is taught.
     *
     * @return array<string, mixed>
     */
    public function manual(Player $player): array
    {
        $statuses = $this->progress->statuses($player);
        $levels = $this->progress->orderedLevels();
        $bySlug = $levels->keyBy('slug');

        $concepts = Concept::query()->orderBy('position')->get()->map(function (Concept $concept) use ($levels, $bySlug, $statuses) {
            $teaching = $levels->filter(fn (Level $level) => in_array($concept->key, $level->concepts, true));
            $introLevel = ($concept->introduced_by !== null ? $bySlug->get($concept->introduced_by) : null) ?? $teaching->first();

            if ($introLevel !== null) {
                $teaching->push($introLevel);
            }

            $learned = $teaching->contains(fn (Level $level) => ($statuses[$level->id] ?? null) === LevelProgress::SOLVED);

            return [
                'key' => $concept->key,
                'title' => $concept->title,
                'formula' => $concept->formula,
                'example' => $learned ? $concept->example : '',
                'explanation' => $concept->explanation,
                'learned' => $learned,
                'learnedIn' => $introLevel === null ? null : [
                    'chapterTitle' => $introLevel->chapter->title,
                    'levelTitle' => $introLevel->title,
                    'position' => $introLevel->position,
                ],
            ];
        })->values()->all();

        return [
            'concepts' => $concepts,
            'player' => $this->progress->summary($player),
        ];
    }

    /** @return array<string, mixed> BestiaryProps */
    public function bestiary(Player $player): array
    {
        return [
            'species' => $this->discoveries->cards($player),
            'player' => $this->progress->summary($player),
        ];
    }
}
