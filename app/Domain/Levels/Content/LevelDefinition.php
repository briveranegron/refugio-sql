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
        ];
    }

    public function hash(): string
    {
        return hash('sha256', (string) json_encode(get_object_vars($this)));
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
