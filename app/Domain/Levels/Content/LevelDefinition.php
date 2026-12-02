<?php

namespace App\Domain\Levels\Content;

use App\Domain\Levels\LevelType;
use App\Domain\Sql\Checking\ColumnMatch;
use App\Domain\Sql\Checking\Mismatch;
use App\Domain\Sql\Feedback\Misconception;

/**
 * A level as written in content/chapters/{chapter}/levels/{NN}-{slug}.json (validated).
 */
final readonly class LevelDefinition
{
    public const MOODS = ['idle', 'happy', 'worried', 'thinking', 'surprised'];

    public const VISUAL_STEPS = ['from', 'where', 'select', 'order', 'limit'];

    /** The diary's opening line is short: at most this many words. */
    public const INTRO_MAX_WORDS = 12;

    public const LESSON_TITLE_MAX = 60;

    public const LESSON_TEXT_MAX = 400;

    public const NEW_COLUMN_FROM_MAX = 80;

    public const NEW_COLUMN_HOW_MAX = 24;

    public const NEW_COLUMN_MEANING_MAX = 40;

    /**
     * @param  list<string>  $concepts
     * @param  list<array{speaker: string, mood: string, text: string, name?: string}>  $briefing
     * @param  list<string>  $hints
     * @param  list<string>  $visualize
     * @param  list<string>  $watch
     * @param  list<array{speaker: string, mood: string, text: string, name?: string}>  $success
     * @param  list<string>  $accept
     * @param  list<array{sql: string, expect: string}>  $reject
     * @param  list<string>|null  $reveals  species this level reveals; null = computed from the solution
     * @param  string|null  $intro  one short italic line that opens the diary
     * @param  array{title: string, text: string, example: string}|null  $lesson  "Truco de Lumo" card
     * @param  list<array{name: string, from: string, how: string, meaning?: string}>  $newColumns  columns the player creates (not in the tables)
     * @param  list<string>|null  $tables  table cards to show first; null = the tables the solution reads
     */
    public function __construct(
        public string $slug,
        public int $position,
        public LevelType $type,
        public string $title,
        public array $concepts,
        public string $dataset,
        public string $character,
        public array $briefing,
        public string $task,
        public string $starterSql,
        public ColumnMatch $columnMatch,
        public bool $orderMatters,
        public string $solution,
        public array $hints,
        public ?string $predictQuestion,
        public array $visualize,
        public array $watch,
        public array $success,
        public array $accept,
        public array $reject,
        public ?array $reveals = null,
        public ?string $intro = null,
        public ?array $lesson = null,
        public array $newColumns = [],
        public ?array $tables = null,
    ) {}

    /**
     * @param  array<mixed>  $data
     *
     * @throws ContentException
     */
    public static function fromArray(array $data, string $source): self
    {
        $reader = new DefinitionReader($data, $source);

        $type = LevelType::tryFrom($reader->string('type'));
        $check = $reader->object('check');
        $columnMatch = ColumnMatch::tryFrom((string) ($check['columns'] ?? 'by_name'));

        if ($type === null) {
            $reader->fail('type debe ser write, predict o debug');
        }
        if (($check['mode'] ?? 'result') !== 'result') {
            $reader->fail('check.mode solo admite "result" en el MVP');
        }
        if ($columnMatch === null) {
            $reader->fail('check.columns debe ser by_name o by_position');
        }

        $predict = $data['predict'] ?? null;
        $predictQuestion = is_array($predict) && is_string($predict['question'] ?? null) ? $predict['question'] : null;

        if ($type === LevelType::Predict && $predictQuestion === null) {
            $reader->fail('un nivel predict necesita predict.question');
        }

        $tests = is_array($data['tests'] ?? null) ? $data['tests'] : [];

        $definition = new self(
            slug: $reader->slug('slug'),
            position: $reader->int('position'),
            type: $type ?? LevelType::Write,
            title: $reader->string('title'),
            concepts: $reader->strings('concepts', required: false),
            dataset: $reader->string('dataset'),
            character: $reader->string('character'),
            briefing: $reader->dialogue('briefing'),
            task: $reader->string('task'),
            starterSql: $reader->string('starterSql', required: false),
            columnMatch: $columnMatch ?? ColumnMatch::ByName,
            orderMatters: (bool) ($check['orderMatters'] ?? false),
            solution: $reader->string('solution'),
            hints: $reader->strings('hints', required: false),
            predictQuestion: $type === LevelType::Predict ? $predictQuestion : null,
            visualize: $reader->subset('visualize', self::VISUAL_STEPS),
            watch: $reader->strings('watch', required: false),
            success: $reader->dialogue('success', required: false),
            accept: array_values(array_filter((array) ($tests['accept'] ?? []), 'is_string')),
            reject: self::rejectTests($tests['reject'] ?? [], $reader),
            reveals: array_key_exists('reveals', $data) ? $reader->strings('reveals') : null,
            intro: self::intro($data['intro'] ?? null, $reader),
            lesson: self::lesson($data['lesson'] ?? null, $reader),
            newColumns: self::newColumns($data['newColumns'] ?? null, $reader),
            tables: array_key_exists('tables', $data) ? $reader->strings('tables') : null,
        );

        foreach ($definition->watch as $code) {
            if (Misconception::tryFrom($code) === null) {
                $reader->fail("watch contiene un código desconocido: {$code}");
            }
        }

        foreach ($definition->reject as $test) {
            if ($test['expect'] !== 'any' && Mismatch::tryFrom($test['expect']) === null) {
                $reader->fail("tests.reject espera un mismatch desconocido: {$test['expect']}");
            }
        }

        $reader->throwIfFailed();

        return $definition;
    }

    /**
     * Fields that are safe to show the player (no solution, no hints, no tests).
     *
     * @return array<string, mixed>
     */
    public function publicContent(): array
    {
        return [
            'character' => $this->character,
            'briefing' => $this->briefing,
            'task' => $this->task,
            'starterSql' => $this->starterSql,
            'predict' => $this->predictQuestion === null ? null : ['question' => $this->predictQuestion],
            'visualize' => $this->visualize,
            'success' => $this->success,
            'intro' => $this->intro,
            'lesson' => $this->lesson,
            'newColumns' => $this->newColumns,
        ];
    }

    public function hash(): string
    {
        return hash('sha256', (string) json_encode(get_object_vars($this)));
    }

    /** The diary's opening line: optional, short (≤ INTRO_MAX_WORDS words). */
    private static function intro(mixed $value, DefinitionReader $reader): ?string
    {
        if ($value === null) {
            return null;
        }

        if (! is_string($value) || trim($value) === '') {
            $reader->fail('intro debe ser un texto no vacío');

            return null;
        }

        $intro = trim($value);
        $words = count(preg_split('/\s+/u', $intro, -1, PREG_SPLIT_NO_EMPTY) ?: []);

        if ($words > self::INTRO_MAX_WORDS) {
            $reader->fail('intro debe tener como mucho '.self::INTRO_MAX_WORDS." palabras (tiene {$words})");
        }

        return $intro;
    }

    /**
     * The "Truco de Lumo" card: a short explanation and an SQL example the player can try.
     *
     * @return array{title: string, text: string, example: string}|null
     */
    private static function lesson(mixed $value, DefinitionReader $reader): ?array
    {
        if ($value === null) {
            return null;
        }

        if (! is_array($value) || array_is_list($value)) {
            $reader->fail('lesson debe ser un objeto con title, text y example');

            return null;
        }

        $lesson = [];
        $limits = ['title' => self::LESSON_TITLE_MAX, 'text' => self::LESSON_TEXT_MAX, 'example' => null];

        foreach ($limits as $key => $max) {
            $field = $value[$key] ?? null;

            if (! is_string($field) || trim($field) === '') {
                $reader->fail("lesson.{$key} debe ser un texto no vacío");

                return null;
            }

            if ($max !== null && mb_strlen(trim($field)) > $max) {
                $reader->fail("lesson.{$key} es demasiado largo (máximo {$max} caracteres)");
            }

            $lesson[$key] = trim($field);
        }

        foreach (array_diff(array_keys($value), array_keys($limits)) as $unknown) {
            $reader->fail("lesson tiene un campo desconocido: {$unknown}");
        }

        /** @var array{title: string, text: string, example: string} $lesson */
        return $lesson;
    }

    /**
     * Columns the task asks the player to create (with AS): they are not in any table card.
     * `meaning` (optional) says in words what the column holds; the task card shows it instead of `from`.
     *
     * @return list<array{name: string, from: string, how: string, meaning?: string}>
     */
    private static function newColumns(mixed $value, DefinitionReader $reader): array
    {
        if ($value === null) {
            return [];
        }

        if (! is_array($value) || ! array_is_list($value)) {
            $reader->fail('newColumns debe ser una lista de {name, from, how}');

            return [];
        }

        $columns = [];
        $seen = [];

        foreach ($value as $index => $column) {
            $name = is_array($column) ? ($column['name'] ?? null) : null;
            $from = is_array($column) ? ($column['from'] ?? null) : null;
            $how = is_array($column) ? ($column['how'] ?? null) : null;

            if (! is_string($name) || ! is_string($from) || ! is_string($how) || trim($from) === '' || trim($how) === '') {
                $reader->fail("newColumns[{$index}] necesita name, from y how (textos no vacíos)");

                continue;
            }

            if (preg_match('/^[a-z_][a-z0-9_]*$/', $name) !== 1) {
                $reader->fail("newColumns[{$index}].name debe ser un nombre de columna en minúsculas, sin tildes ni espacios");

                continue;
            }

            if (isset($seen[$name])) {
                $reader->fail("newColumns repite la columna «{$name}»");

                continue;
            }

            if (mb_strlen(trim($from)) > self::NEW_COLUMN_FROM_MAX || mb_strlen(trim($how)) > self::NEW_COLUMN_HOW_MAX) {
                $reader->fail("newColumns[{$index}]: from o how son demasiado largos");
            }

            $meaning = is_array($column) ? ($column['meaning'] ?? null) : null;

            if ($meaning !== null && (! is_string($meaning) || trim($meaning) === '' || mb_strlen(trim($meaning)) > self::NEW_COLUMN_MEANING_MAX)) {
                $reader->fail("newColumns[{$index}].meaning debe ser un texto corto (máximo ".self::NEW_COLUMN_MEANING_MAX.' caracteres)');
                $meaning = null;
            }

            $seen[$name] = true;
            $entry = ['name' => $name, 'from' => trim($from), 'how' => trim($how)];

            if (is_string($meaning)) {
                $entry['meaning'] = trim($meaning);
            }

            $columns[] = $entry;
        }

        return $columns;
    }

    /** @return list<array{sql: string, expect: string}> */
    private static function rejectTests(mixed $reject, DefinitionReader $reader): array
    {
        $tests = [];

        foreach ((array) $reject as $index => $test) {
            if (! is_array($test) || ! is_string($test['sql'] ?? null) || ! is_string($test['expect'] ?? null)) {
                $reader->fail("tests.reject[{$index}] necesita sql y expect");

                continue;
            }

            $tests[] = ['sql' => $test['sql'], 'expect' => $test['expect']];
        }

        return $tests;
    }
}
