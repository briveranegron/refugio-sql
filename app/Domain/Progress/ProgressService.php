<?php

namespace App\Domain\Progress;

use App\Domain\Bestiary\Discoveries;
use App\Domain\Levels\LevelType;
use App\Domain\Sql\Checking\Evaluation;
use App\Domain\Sql\Checking\Mismatch;
use App\Models\Attempt;
use App\Models\Level;
use App\Models\LevelProgress;
use App\Models\Player;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Unlocking, stars, XP and hints for one player.
 *
 * Unlock rule (MVP): a level is available when it is the first one overall or the previous level
 * (ordered by chapter position, then level position) is solved.
 */
class ProgressService
{
    public const LOCKED = 'locked';

    public const XP_PER_STAR = 10;

    /** @var Collection<int, Level>|null */
    private ?Collection $ordered = null;

    public function __construct(
        private readonly StarRater $stars,
        private readonly Discoveries $discoveries,
    ) {}

    /**
     * Every level in play order, with its chapter loaded.
     *
     * @return Collection<int, Level>
     */
    public function orderedLevels(): Collection
    {
        return $this->ordered ??= Level::query()
            ->select('levels.*')
            ->join('chapters', 'chapters.id', '=', 'levels.chapter_id')
            ->orderBy('chapters.position')
            ->orderBy('levels.position')
            ->with('chapter')
            ->get();
    }

    /** @return Collection<int, LevelProgress> keyed by level id */
    public function progressFor(Player $player): Collection
    {
        return $player->progress()->get()->keyBy('level_id');
    }

    /**
     * Status of every level: locked | available | solved.
     *
     * @return array<int, string> level id => status
     */
    public function statuses(Player $player): array
    {
        $progress = $this->progressFor($player);
        $statuses = [];
        $previousSolved = true;

        foreach ($this->orderedLevels() as $level) {
            $solved = $progress->get($level->id)?->isSolved() ?? false;
            $statuses[$level->id] = match (true) {
                $solved => LevelProgress::SOLVED,
                $previousSolved => LevelProgress::AVAILABLE,
                default => self::LOCKED,
            };
            $previousSolved = $solved;
        }

        return $statuses;
    }

    public function status(Player $player, Level $level): string
    {
        return $this->statuses($player)[$level->id] ?? self::LOCKED;
    }

    /** @return array{prev: string|null, next: string|null} */
    public function neighbours(Level $level): array
    {
        $slugs = $this->orderedLevels()->pluck('slug')->values()->all();
        $index = array_search($level->slug, $slugs, true);

        if ($index === false) {
            return ['prev' => null, 'next' => null];
        }

        return ['prev' => $slugs[$index - 1] ?? null, 'next' => $slugs[$index + 1] ?? null];
    }

    /**
     * PlayerSummary (resources/js/game/types.ts).
     *
     * @return array{xp: int, solved: int, totalLevels: int, isGuest: bool, rank: array{key: string, title: string, nextAt: int|null}, discovered: int, totalSpecies: int}
     */
    public function summary(Player $player): array
    {
        return [
            'xp' => $player->xp,
            'solved' => $player->progress()->where('status', LevelProgress::SOLVED)->count(),
            'totalLevels' => $this->orderedLevels()->count(),
            'isGuest' => $player->isGuest(),
            'rank' => Rank::forXp($player->xp),
            'discovered' => count($this->discoveries->slugs($player)),
            'totalSpecies' => $this->discoveries->totalSpecies(),
        ];
    }

    /**
     * Stores the attempt and, when correct, updates stars and XP (only improvements count).
     *
     * In predict levels the first prediction sent is fixed for good: later ones are ignored, so the
     * prediction star cannot be brute-forced by resubmitting with other numbers.
     *
     * @return array{stars: int, xpGained: int, predicted: int|null}
     */
    public function recordAttempt(
        Player $player,
        Level $level,
        string $sql,
        Evaluation $evaluation,
        ?int $predicted,
        int $durationMs,
    ): array {
        return DB::transaction(function () use ($player, $level, $sql, $evaluation, $predicted, $durationMs) {
            $progress = $this->progressRow($player, $level);
            $failedBefore = Attempt::query()
                ->where('player_id', $player->id)
                ->where('level_id', $level->id)
                ->where('correct', false)
                // A server-side failure to check the query is not the player's mistake.
                ->where(fn ($q) => $q->whereNull('mismatch')->orWhere('mismatch', '!=', Mismatch::Unavailable->value))
                ->pluck('sql')
                // Trying Lumo's example ("Probar en el editor") is practice, not a failed attempt.
                ->reject(fn (string $attempt) => self::isLessonExample($level, $attempt))
                ->count();

            if ($level->type === LevelType::Predict && $progress->predicted === null && $predicted !== null) {
                $progress->forceFill(['predicted' => $predicted])->save();
            }

            Attempt::query()->create([
                'player_id' => $player->id,
                'level_id' => $level->id,
                'sql' => $sql,
                'sql_hash' => hash('sha256', $sql),
                'correct' => $evaluation->correct,
                'mismatch' => $evaluation->mismatch?->value,
                'misconception' => $evaluation->misconception?->value,
                'predicted' => $predicted,
                'hints_used' => $progress->hints_used,
                'duration_ms' => $durationMs,
            ]);

            if (! $evaluation->correct) {
                return ['stars' => $progress->stars, 'xpGained' => 0, 'predicted' => $progress->predicted];
            }

            $earned = $this->stars->rate(
                $level->type,
                $progress->hints_used,
                $failedBefore,
                $progress->predicted,
                $evaluation->expectedRowCount,
            );

            $improvement = max(0, $earned - $progress->stars);

            $progress->fill([
                'status' => LevelProgress::SOLVED,
                'stars' => max($earned, $progress->stars),
                'solved_at' => $progress->solved_at ?? now(),
            ])->save();

            $xpGained = $improvement * self::XP_PER_STAR;

            if ($xpGained > 0) {
                $player->increment('xp', $xpGained);
            }

            return ['stars' => $progress->stars, 'xpGained' => $xpGained, 'predicted' => $progress->predicted];
        });
    }

    /**
     * Whether $sql is the level's lesson example (spacing, case and a final ";" aside). The level
     * page compares the same way (resources/js/game/level/lessonText.ts → isLessonExample).
     */
    public static function isLessonExample(Level $level, string $sql): bool
    {
        $example = $level->content['lesson']['example'] ?? null;

        return is_string($example) && $example !== '' && self::normalizeSql($sql) === self::normalizeSql($example);
    }

    private static function normalizeSql(string $sql): string
    {
        return mb_strtolower(trim((string) preg_replace('/\s+/u', ' ', rtrim(trim($sql), "; \t\n\r"))));
    }

    /**
     * Unlocks the next hint (or repeats the last one when all are unlocked).
     *
     * @return array{hint: string, index: int, hintsUsed: int, hintsTotal: int}|null null when the level has no hints
     */
    public function unlockHint(Player $player, Level $level): ?array
    {
        $hints = $level->hints;
        $total = count($hints);

        if ($total === 0) {
            return null;
        }

        return DB::transaction(function () use ($player, $level, $hints, $total) {
            $progress = $this->progressRow($player, $level);

            if ($progress->hints_used < $total) {
                $progress->increment('hints_used');
            }

            $index = $progress->hints_used - 1;

            return [
                'hint' => $hints[$index],
                'index' => $index,
                'hintsUsed' => $progress->hints_used,
                'hintsTotal' => $total,
            ];
        });
    }

    /** @return list<string> hints already unlocked by the player, in order */
    public function unlockedHints(Player $player, Level $level): array
    {
        $used = (int) $player->progress()->where('level_id', $level->id)->value('hints_used');

        return array_slice($level->hints, 0, $used);
    }

    private function progressRow(Player $player, Level $level): LevelProgress
    {
        return LevelProgress::query()->lockForUpdate()->firstOrCreate(
            ['player_id' => $player->id, 'level_id' => $level->id],
            ['status' => LevelProgress::AVAILABLE, 'stars' => 0, 'hints_used' => 0],
        );
    }
}
