<?php

namespace App\Domain\Levels\Content;

use JsonException;

/**
 * Reads the game content folder (content/ by default; tests use their own fixtures).
 *
 *   datasets/{id}/schema.sql, seed.sql, hidden/*.sql
 *   chapters/{NN-slug}/chapter.json, levels/*.json
 *   concepts.json (manual) and species.json (bestiary facts): optional, null when missing
 */
class ContentRepository
{
    public function __construct(private readonly string $path) {}

    public static function default(): self
    {
        return new self((string) config('refugio.content_path', base_path('content')));
    }

    public function path(): string
    {
        return $this->path;
    }

    /**
     * @return list<ChapterDefinition> sorted by position
     *
     * @throws ContentException
     */
    public function chapters(): array
    {
        $directories = glob($this->path.'/chapters/*', GLOB_ONLYDIR) ?: [];

        if ($directories === []) {
            throw ContentException::single("No hay capítulos en {$this->path}/chapters");
        }

        $chapters = [];
        $errors = [];

        foreach ($directories as $directory) {
            try {
                $chapters[] = $this->chapter($directory);
            } catch (ContentException $e) {
                array_push($errors, ...$e->errors);
            }
        }

        $errors = [...$errors, ...$this->duplicates($chapters)];

        if ($errors !== []) {
            throw new ContentException($errors);
        }

        usort($chapters, fn (ChapterDefinition $a, ChapterDefinition $b) => $a->position <=> $b->position);

        return $chapters;
    }

    /**
     * The keeper's manual, in order (a list, or an object with a `concepts` list).
     *
     * @return list<ConceptDefinition>|null null when concepts.json does not exist
     *
     * @throws ContentException
     */
    public function concepts(): ?array
    {
        $entries = $this->optionalList('concepts.json', 'concepts');

        if ($entries === null) {
            return null;
        }

        $concepts = $this->definitions($entries, 'concepts.json', ConceptDefinition::fromArray(...));
        $this->assertUnique(array_map(fn (ConceptDefinition $concept) => $concept->key, $concepts), 'concepts.json: la key');

        return $concepts;
    }

    /**
     * Bestiary facts, in order (a list, or an object with a `species` list).
     *
     * @return list<SpeciesDefinition>|null null when species.json does not exist
     *
     * @throws ContentException
     */
    public function species(): ?array
    {
        $entries = $this->optionalList('species.json', 'species');

        if ($entries === null) {
            return null;
        }

        $species = $this->definitions($entries, 'species.json', SpeciesDefinition::fromArray(...));
        $this->assertUnique(array_map(fn (SpeciesDefinition $entry) => $entry->slug, $species), 'species.json: el slug');

        return $species;
    }

    /** @throws ContentException */
    public function dataset(string $id): DatasetDefinition
    {
        $directory = "{$this->path}/datasets/{$id}";

        if (preg_match('/^[a-z0-9-]+$/', $id) !== 1 || ! is_dir($directory)) {
            throw ContentException::single("No existe el dataset «{$id}» en {$this->path}/datasets");
        }

        $schema = $this->read("{$directory}/schema.sql");
        $hidden = [];

        foreach (glob("{$directory}/hidden/*.sql") ?: [] as $file) {
            $sql = $this->read($file);
            // A hidden file may be complete (with CREATE TABLE) or only data for the shared schema.
            $hidden[pathinfo($file, PATHINFO_FILENAME)] = preg_match('/\bCREATE\s+TABLE\b/i', $sql) === 1
                ? $sql
                : rtrim($schema).PHP_EOL.PHP_EOL.$sql;
        }

        ksort($hidden);

        return new DatasetDefinition($id, $schema, $this->read("{$directory}/seed.sql"), $hidden);
    }

    /** @throws ContentException */
    private function chapter(string $directory): ChapterDefinition
    {
        $source = basename($directory).'/chapter.json';
        $reader = new DefinitionReader($this->json("{$directory}/chapter.json"), $source);

        $slug = $reader->slug('slug');
        $position = $reader->int('position');
        $title = $reader->string('title');
        $intro = $reader->string('intro', required: false);
        $zone = $reader->string('zone');

        if ($zone !== '' && ! in_array($zone, ChapterDefinition::ZONES, true)) {
            $reader->fail('zone debe ser '.implode(', ', ChapterDefinition::ZONES));
        }

        $reader->throwIfFailed();

        $levels = [];
        $errors = [];
        $files = glob("{$directory}/levels/*.json") ?: [];
        sort($files);

        foreach ($files as $file) {
            try {
                $levels[] = LevelDefinition::fromArray($this->json($file), basename($directory).'/levels/'.basename($file));
            } catch (ContentException $e) {
                array_push($errors, ...$e->errors);
            }
        }

        if ($errors !== []) {
            throw new ContentException($errors);
        }

        usort($levels, fn (LevelDefinition $a, LevelDefinition $b) => $a->position <=> $b->position);

        return new ChapterDefinition($slug, $position, $title, $intro, $zone, $levels);
    }

    /**
     * @param  list<ChapterDefinition>  $chapters
     * @return list<string>
     */
    private function duplicates(array $chapters): array
    {
        $errors = [];
        $levelSlugs = [];

        foreach ($chapters as $chapter) {
            $positions = array_map(fn (LevelDefinition $level) => $level->position, $chapter->levels);

            if (count($positions) !== count(array_unique($positions))) {
                $errors[] = "{$chapter->slug}: hay niveles con la misma position";
            }

            foreach ($chapter->levels as $level) {
                $levelSlugs[] = $level->slug;
            }
        }

        foreach (array_count_values($levelSlugs) as $slug => $count) {
            if ($count > 1) {
                $errors[] = "El slug de nivel «{$slug}» está repetido";
            }
        }

        foreach (['slug', 'position'] as $field) {
            $values = array_map(fn (ChapterDefinition $chapter) => $chapter->{$field}, $chapters);

            if (count($values) !== count(array_unique($values))) {
                $errors[] = "Hay capítulos con el mismo {$field}";
            }
        }

        return $errors;
    }

    /**
     * @return list<mixed>|null null when the file does not exist
     *
     * @throws ContentException
     */
    private function optionalList(string $file, string $key): ?array
    {
        $path = "{$this->path}/{$file}";

        if (! is_file($path)) {
            return null;
        }

        $data = $this->json($path);
        $list = array_is_list($data) ? $data : ($data[$key] ?? null);

        if (! is_array($list) || ! array_is_list($list)) {
            throw ContentException::single("{$file}: se esperaba una lista (o un objeto con la lista «{$key}»)");
        }

        return $list;
    }

    /**
     * @template T
     *
     * @param  list<mixed>  $entries
     * @param  callable(array<mixed>, string): T  $factory
     * @return list<T>
     *
     * @throws ContentException
     */
    private function definitions(array $entries, string $file, callable $factory): array
    {
        $definitions = [];
        $errors = [];

        foreach ($entries as $index => $entry) {
            if (! is_array($entry)) {
                $errors[] = "{$file}[{$index}]: se esperaba un objeto";

                continue;
            }

            try {
                $definitions[] = $factory($entry, "{$file}[{$index}]");
            } catch (ContentException $e) {
                array_push($errors, ...$e->errors);
            }
        }

        if ($errors !== []) {
            throw new ContentException($errors);
        }

        return $definitions;
    }

    /**
     * @param  list<string>  $values
     *
     * @throws ContentException
     */
    private function assertUnique(array $values, string $what): void
    {
        $repeated = array_keys(array_filter(array_count_values($values), fn (int $count) => $count > 1));

        if ($repeated !== []) {
            throw ContentException::single("{$what} está repetido: ".implode(', ', $repeated));
        }
    }

    /**
     * @return array<mixed>
     *
     * @throws ContentException
     */
    private function json(string $file): array
    {
        try {
            $data = json_decode($this->read($file), true, 64, JSON_THROW_ON_ERROR);
        } catch (JsonException $e) {
            throw ContentException::single(basename($file).": JSON no válido ({$e->getMessage()})");
        }

        if (! is_array($data)) {
            throw ContentException::single(basename($file).': se esperaba un objeto JSON');
        }

        return $data;
    }

    /** @throws ContentException */
    private function read(string $file): string
    {
        $contents = is_file($file) ? file_get_contents($file) : false;

        if ($contents === false) {
            throw ContentException::single("No se puede leer {$file}");
        }

        return (string) preg_replace('/^\xEF\xBB\xBF/', '', $contents);
    }
}
