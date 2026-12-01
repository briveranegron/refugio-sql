<?php

namespace App\Domain\Levels;

use App\Domain\Levels\Content\ChapterDefinition;
use App\Domain\Levels\Content\ContentException;
use App\Domain\Levels\Content\ContentRepository;
use App\Domain\Levels\Content\DatasetDefinition;
use App\Domain\Levels\Content\LevelDefinition;
use App\Domain\Sql\Checking\CheckSpec;
use App\Domain\Sql\Checking\ResultSet;
use App\Domain\Sql\Schema\SchemaInspector;
use App\Models\Chapter;
use App\Models\Level;
use Illuminate\Support\Facades\DB;

/**
 * One-way sync from content files to the database: validates, computes expected results, upserts.
 */
class LevelSynchronizer
{
    public function __construct(
        private readonly ExpectationBuilder $expectations,
        private readonly SchemaInspector $inspector,
    ) {}

    /**
     * @return array{chapters: int, levels: int, datasets: int, warnings: list<string>}
     *
     * @throws ContentException when anything is invalid (nothing is written then)
     */
    public function sync(ContentRepository $content): array
    {
        $chapters = $content->chapters();
        $datasets = $this->loadDatasets($content, $chapters);

        $errors = [];
        $warnings = [];
        $expectations = [];

        foreach ($this->levels($chapters) as $level) {
            try {
                $expected = $this->expectations->build($level, $datasets[$level->dataset]);
                $expectations[$level->slug] = $expected;

                if (! $this->hiddenDatasetsDiffer($expected)) {
                    $warnings[] = "{$level->slug}: los datasets ocultos dan el mismo resultado que el visible";
                }
            } catch (ContentException $e) {
                array_push($errors, ...$e->errors);
            }
        }

        if ($errors !== []) {
            throw new ContentException($errors);
        }

        DB::transaction(function () use ($chapters, $datasets, $expectations) {
            foreach ($datasets as $dataset) {
                $this->storeDataset($dataset);
            }

            foreach ($chapters as $chapter) {
                $this->storeChapter($chapter, $expectations);
            }
        });

        $orphans = Level::query()->whereNotIn('slug', array_keys($expectations))->pluck('slug')->all();
        foreach ($orphans as $slug) {
            $warnings[] = "{$slug}: está en la base de datos pero ya no en el contenido";
        }

        return [
            'chapters' => count($chapters),
            'levels' => count($expectations),
            'datasets' => count($datasets),
            'warnings' => $warnings,
        ];
    }

    /**
     * @param  list<ChapterDefinition>  $chapters
     * @return list<LevelDefinition>
     */
    public function levels(array $chapters): array
    {
        return array_merge(...array_map(fn (ChapterDefinition $chapter) => $chapter->levels, $chapters));
    }

    /**
     * @param  list<ChapterDefinition>  $chapters
     * @return array<string, DatasetDefinition>
     *
     * @throws ContentException
     */
    public function loadDatasets(ContentRepository $content, array $chapters): array
    {
        $datasets = [];

        foreach ($this->levels($chapters) as $level) {
            $datasets[$level->dataset] ??= $content->dataset($level->dataset);
        }

        return $datasets;
    }

    /** @param  array<string, ResultSet>  $expected */
    private function hiddenDatasetsDiffer(array $expected): bool
    {
        $visible = json_encode($expected[CheckSpec::VISIBLE]->toArray());

        foreach ($expected as $id => $result) {
            if ($id !== CheckSpec::VISIBLE && json_encode($result->toArray()) !== $visible) {
                return true;
            }
        }

        return count($expected) === 1; // no hidden datasets at all: nothing to warn about here
    }

    private function storeDataset(DatasetDefinition $dataset): void
    {
        Dataset::query()->updateOrCreate(['slug' => $dataset->id], [
            'setup_sql' => $dataset->visibleSetupSql(),
            'hidden_setups' => $dataset->hidden,
            'tables' => $this->inspector->tables($dataset->schemaSql),
            'content_hash' => $dataset->hash(),
        ]);
    }

    /** @param  array<string, array<string, ResultSet>>  $expectations */
    private function storeChapter(ChapterDefinition $definition, array $expectations): void
    {
        $chapter = Chapter::query()->updateOrCreate(['slug' => $definition->slug], [
            'position' => $definition->position,
            'title' => $definition->title,
            'intro' => $definition->intro,
            'zone' => $definition->zone,
        ]);

        foreach ($definition->levels as $level) {
            Level::query()->updateOrCreate(['slug' => $level->slug], [
                'chapter_id' => $chapter->id,
                'position' => $level->position,
                'type' => $level->type,
                'title' => $level->title,
                'concepts' => $level->concepts,
                'dataset_slug' => $level->dataset,
                'content' => $level->publicContent(),
                'hints' => $level->hints,
                'watch' => $level->watch,
                'column_match' => $level->columnMatch,
                'order_matters' => $level->orderMatters,
                'solution' => $level->solution,
                'expected' => array_map(fn (ResultSet $result) => $result->toArray(), $expectations[$level->slug]),
                'content_hash' => $level->hash(),
            ]);
        }
    }
}
