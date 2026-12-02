<?php

namespace App\Domain\Levels;

use App\Domain\Bestiary\DragonCatalog;
use App\Domain\Bestiary\RevealCalculator;
use App\Domain\Bestiary\SpeciesCatalogBuilder;
use App\Domain\Levels\Content\ChapterDefinition;
use App\Domain\Levels\Content\ConceptDefinition;
use App\Domain\Levels\Content\ContentException;
use App\Domain\Levels\Content\ContentRepository;
use App\Domain\Levels\Content\DatasetDefinition;
use App\Domain\Levels\Content\LevelDefinition;
use App\Domain\Sql\Checking\CheckSpec;
use App\Domain\Sql\Checking\ResultSet;
use App\Domain\Sql\Schema\ReadTables;
use App\Domain\Sql\Schema\SchemaInspector;
use App\Models\Chapter;
use App\Models\Concept;
use App\Models\Level;
use App\Models\Species;
use Illuminate\Support\Facades\DB;

/**
 * One-way sync from content files to the database: validates, computes expected results (and the
 * species each solution reveals), upserts chapters, levels, datasets, species and concepts.
 */
class LevelSynchronizer
{
    public function __construct(
        private readonly ExpectationBuilder $expectations,
        private readonly SchemaInspector $inspector,
        private readonly DragonCatalog $catalog,
        private readonly SpeciesCatalogBuilder $speciesBuilder,
        private readonly RevealCalculator $reveals,
        private readonly ReadTables $readTables,
    ) {}

    /**
     * @return array{chapters: int, levels: int, datasets: int, species: int, concepts: int, warnings: list<string>}
     *
     * @throws ContentException when anything is invalid (nothing is written then)
     */
    public function sync(ContentRepository $content): array
    {
        $chapters = $content->chapters();
        $datasets = $this->loadDatasets($content, $chapters);
        $levels = $this->levels($chapters);

        $errors = [];
        $warnings = [];
        $expectations = [];
        $focusTables = [];

        foreach ($levels as $level) {
            try {
                $expected = $this->expectations->build($level, $datasets[$level->dataset]);
                $expectations[$level->slug] = $expected;

                if (! $this->hiddenDatasetsDiffer($expected)) {
                    $warnings[] = "{$level->slug}: los datasets ocultos dan el mismo resultado que el visible";
                }

                $this->checkLessonAndNewColumns($level, $expected, $datasets[$level->dataset], $errors, $warnings);
                $focusTables[$level->slug] = $this->focusTables($level, $datasets[$level->dataset], $errors);
            } catch (ContentException $e) {
                array_push($errors, ...$e->errors);
            }
        }

        $concepts = $this->collect($errors, $content->concepts(...));
        $speciesFacts = $this->collect($errors, $content->species(...));

        [$conceptErrors, $conceptWarnings] = $this->checkConcepts($concepts, $levels);
        $errors = [...$errors, ...$conceptErrors];

        $catalog = $this->speciesBuilder->build($datasets, $speciesFacts);
        $species = $catalog['species'];
        $speciesSlugs = array_column($species, 'slug');
        $lookups = array_map(fn (DatasetDefinition $dataset) => $this->catalog->lookup($dataset->visibleSetupSql()), $datasets);

        $reveals = [];
        foreach ($levels as $level) {
            if (isset($expectations[$level->slug])) {
                $reveals[$level->slug] = $this->levelReveals($level, $expectations[$level->slug], $lookups[$level->dataset], $speciesSlugs, $errors, $warnings);
            }
        }

        if ($errors !== []) {
            throw new ContentException($errors);
        }

        $warnings = [
            ...$warnings,
            ...$conceptWarnings,
            ...$catalog['warnings'],
            ...$this->undiscoverable($speciesSlugs, $reveals),
        ];

        DB::transaction(function () use ($chapters, $datasets, $expectations, $lookups, $reveals, $focusTables, $species, $concepts) {
            foreach ($datasets as $id => $dataset) {
                $this->storeDataset($dataset, $lookups[$id]);
            }

            foreach ($chapters as $chapter) {
                $this->storeChapter($chapter, $expectations, $reveals, $focusTables);
            }

            $this->storeSpecies($species);
            $this->storeConcepts($concepts ?? []);
        });

        $orphans = Level::query()->whereNotIn('slug', array_keys($expectations))->pluck('slug')->all();
        foreach ($orphans as $slug) {
            $warnings[] = "{$slug}: está en la base de datos pero ya no en el contenido";
        }

        return [
            'chapters' => count($chapters),
            'levels' => count($expectations),
            'datasets' => count($datasets),
            'species' => count($species),
            'concepts' => count($concepts ?? []),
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

    /**
     * Species a level reveals: computed from its solution on the visible dataset, unless the level
     * lists them in `reveals` (to spread discoveries over the story). The list must name known
     * species; naming one the solution does not show is allowed but warned about.
     *
     * @param  array<string, ResultSet>  $expected
     * @param  list<array{id: int, nombre: string, especie: string}>  $lookup
     * @param  list<string>  $speciesSlugs
     * @param  list<string>  $errors
     * @param  list<string>  $warnings
     * @return list<string> in bestiary order
     */
    private function levelReveals(LevelDefinition $level, array $expected, array $lookup, array $speciesSlugs, array &$errors, array &$warnings): array
    {
        $computed = $this->reveals->reveals($expected[CheckSpec::VISIBLE], $lookup, $speciesSlugs);

        if ($level->reveals === null) {
            return $computed;
        }

        $unknown = array_diff($level->reveals, $speciesSlugs);
        if ($unknown !== []) {
            $errors[] = "{$level->slug}: reveals contiene especies desconocidas: ".implode(', ', $unknown);
        }

        $notShown = array_diff(array_intersect($level->reveals, $speciesSlugs), $computed);
        if ($notShown !== []) {
            $warnings[] = "{$level->slug}: reveals incluye especies que su solución no muestra: ".implode(', ', $notShown);
        }

        return array_values(array_intersect($speciesSlugs, $level->reveals));
    }

    /**
     * The table cards a level shows first: its own `tables` list (each must exist), or the tables its
     * solution reads; every table when neither says anything.
     *
     * @param  list<string>  $errors
     * @return list<string>
     */
    private function focusTables(LevelDefinition $level, DatasetDefinition $dataset, array &$errors): array
    {
        $all = array_column($this->inspector->tables($dataset->schemaSql), 'name');

        if ($level->tables !== null) {
            $unknown = array_diff($level->tables, $all);

            if ($unknown !== []) {
                $errors[] = "{$level->slug}: tables nombra tablas que no existen: ".implode(', ', $unknown);
            }

            $listed = array_values(array_intersect($all, $level->tables));

            return $listed === [] ? $all : $listed;
        }

        $read = $this->readTables->of($dataset->schemaSql, $level->solution);

        return $read === [] ? $all : $read;
    }

    /**
     * Errors: a lesson example that is the answer (the solution or an accepted query), and a new
     * column the solution does not produce. Warning: a "new" column that already exists in a table.
     *
     * @param  array<string, ResultSet>  $expected
     * @param  list<string>  $errors
     * @param  list<string>  $warnings
     */
    private function checkLessonAndNewColumns(LevelDefinition $level, array $expected, DatasetDefinition $dataset, array &$errors, array &$warnings): void
    {
        if ($level->lesson !== null) {
            $answers = array_map($this->normalizeSql(...), [$level->solution, ...$level->accept]);

            if (in_array($this->normalizeSql($level->lesson['example']), $answers, true)) {
                $errors[] = "{$level->slug}: lesson.example es la respuesta del nivel";
            }
        }

        if ($level->newColumns === []) {
            return;
        }

        $resultColumns = array_map('mb_strtolower', $expected[CheckSpec::VISIBLE]->columns);
        $tableColumns = [];

        foreach ($this->inspector->tables($dataset->schemaSql) as $table) {
            foreach ($table['columns'] as $column) {
                $tableColumns[] = mb_strtolower($column['name']);
            }
        }

        foreach ($level->newColumns as $column) {
            if (! in_array($column['name'], $resultColumns, true)) {
                $errors[] = "{$level->slug}: newColumns nombra «{$column['name']}», pero la solución no devuelve esa columna";
            }

            if (in_array($column['name'], $tableColumns, true)) {
                $warnings[] = "{$level->slug}: «{$column['name']}» ya existe en una tabla; no es una columna nueva";
            }
        }
    }

    /**
     * Runs a content reader, adding its errors to $errors instead of throwing.
     *
     * @template T
     *
     * @param  list<string>  $errors
     * @param  callable(): T  $read
     * @return T|null
     */
    private function collect(array &$errors, callable $read): mixed
    {
        try {
            return $read();
        } catch (ContentException $e) {
            array_push($errors, ...$e->errors);

            return null;
        }
    }

    /**
     * Errors: a concept introduced by a level that does not exist. Warnings: level concepts missing
     * from the manual, and examples identical to a solution (a learned concept shows its example).
     *
     * @param  list<ConceptDefinition>|null  $concepts
     * @param  list<LevelDefinition>  $levels
     * @return array{0: list<string>, 1: list<string>}
     */
    private function checkConcepts(?array $concepts, array $levels): array
    {
        if ($concepts === null) {
            return [[], ['No hay concepts.json: el manual estará vacío']];
        }

        $errors = [];
        $warnings = [];
        $levelSlugs = array_map(fn (LevelDefinition $level) => $level->slug, $levels);
        $keys = array_map(fn (ConceptDefinition $concept) => $concept->key, $concepts);
        $solutions = array_map(fn (LevelDefinition $level) => $this->normalizeSql($level->solution), $levels);

        foreach ($concepts as $concept) {
            if ($concept->introducedBy !== null && ! in_array($concept->introducedBy, $levelSlugs, true)) {
                $errors[] = "concepts.json: «{$concept->key}» se presenta en un nivel que no existe ({$concept->introducedBy})";
            }

            if (in_array($this->normalizeSql($concept->example), $solutions, true)) {
                $warnings[] = "concepts.json: el ejemplo de «{$concept->key}» es la solución de un nivel";
            }
        }

        foreach ($levels as $level) {
            foreach (array_diff($level->concepts, $keys) as $missing) {
                $warnings[] = "{$level->slug}: el concepto «{$missing}» no está en concepts.json";
            }
        }

        return [$errors, $warnings];
    }

    /**
     * @param  list<string>  $speciesSlugs
     * @param  array<string, list<string>>  $reveals
     * @return list<string>
     */
    private function undiscoverable(array $speciesSlugs, array $reveals): array
    {
        $revealed = array_merge([], ...array_values($reveals));

        return array_values(array_map(
            fn (string $slug) => "La especie «{$slug}» no la descubre ningún nivel",
            array_diff($speciesSlugs, $revealed),
        ));
    }

    private function normalizeSql(string $sql): string
    {
        return mb_strtolower(trim((string) preg_replace('/\s+/', ' ', rtrim(trim($sql), ';'))));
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

    /** @param  list<array{id: int, nombre: string, especie: string}>  $lookup */
    private function storeDataset(DatasetDefinition $dataset, array $lookup): void
    {
        Dataset::query()->updateOrCreate(['slug' => $dataset->id], [
            'setup_sql' => $dataset->visibleSetupSql(),
            'hidden_setups' => $dataset->hidden,
            'tables' => $this->inspector->tables($dataset->schemaSql),
            'lookup' => $lookup,
            'content_hash' => $dataset->hash(),
        ]);
    }

    /**
     * @param  array<string, array<string, ResultSet>>  $expectations
     * @param  array<string, list<string>>  $reveals
     * @param  array<string, list<string>>  $focusTables
     */
    private function storeChapter(ChapterDefinition $definition, array $expectations, array $reveals, array $focusTables): void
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
                'content' => [...$level->publicContent(), 'focusTables' => $focusTables[$level->slug] ?? []],
                'hints' => $level->hints,
                'watch' => $level->watch,
                'column_match' => $level->columnMatch,
                'order_matters' => $level->orderMatters,
                'solution' => $level->solution,
                'expected' => array_map(fn (ResultSet $result) => $result->toArray(), $expectations[$level->slug]),
                'reveals' => $reveals[$level->slug],
                'content_hash' => $level->hash(),
            ]);
        }
    }

    /** @param  list<array{slug: string, position: int, name: string, element: string, diet: string, fact: string, image: string}>  $species */
    private function storeSpecies(array $species): void
    {
        Species::query()->whereNotIn('slug', array_column($species, 'slug'))->delete();

        foreach ($species as $entry) {
            Species::query()->updateOrCreate(['slug' => $entry['slug']], $entry);
        }
    }

    /** @param  list<ConceptDefinition>  $concepts */
    private function storeConcepts(array $concepts): void
    {
        Concept::query()->whereNotIn('key', array_map(fn (ConceptDefinition $concept) => $concept->key, $concepts))->delete();

        foreach ($concepts as $index => $concept) {
            Concept::query()->updateOrCreate(['key' => $concept->key], [
                'position' => $index + 1,
                'title' => $concept->title,
                'formula' => $concept->formula,
                'example' => $concept->example,
                'explanation' => $concept->explanation,
                'introduced_by' => $concept->introducedBy,
            ]);
        }
    }
}
