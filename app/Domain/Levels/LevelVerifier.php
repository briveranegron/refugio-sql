<?php

namespace App\Domain\Levels;

use App\Domain\Levels\Content\ContentException;
use App\Domain\Levels\Content\ContentRepository;
use App\Domain\Levels\Content\LevelDefinition;
use App\Domain\Sql\Checking\AttemptEvaluator;
use App\Domain\Sql\Checking\CheckSpec;
use App\Domain\Sql\Sandbox\SandboxRunner;
use App\Domain\Sql\Schema\SchemaInspector;

/**
 * Checks every level's own tests: each `accept` must be correct and each `reject`
 * must fail with its `expect` mismatch ("any" accepts any failure). A level's lesson example
 * (the "Truco de Lumo" card the player can copy to the editor) must run on the visible dataset.
 */
class LevelVerifier
{
    public function __construct(
        private readonly LevelSynchronizer $synchronizer,
        private readonly ExpectationBuilder $expectations,
        private readonly CheckSpecFactory $specs,
        private readonly AttemptEvaluator $evaluator,
        private readonly SchemaInspector $inspector,
        private readonly SandboxRunner $sandbox,
    ) {}

    /**
     * @param  callable(string): void|null  $progress  called with each level slug before it is checked
     * @return array{levels: int, checks: int, failures: list<string>}
     *
     * @throws ContentException when the content itself cannot be loaded
     */
    public function verify(ContentRepository $content, ?callable $progress = null): array
    {
        $chapters = $content->chapters();
        $datasets = $this->synchronizer->loadDatasets($content, $chapters);
        $tables = array_map(fn ($dataset) => $this->inspector->tables($dataset->schemaSql), $datasets);

        $failures = [];
        $checks = 0;
        $levels = $this->synchronizer->levels($chapters);

        foreach ($levels as $level) {
            if ($progress !== null) {
                $progress($level->slug);
            }

            try {
                $expected = $this->expectations->build($level, $datasets[$level->dataset]);
            } catch (ContentException $e) {
                array_push($failures, ...$e->errors);

                continue;
            }

            $spec = $this->specs->forDefinition($level, $datasets[$level->dataset], $expected, $tables[$level->dataset]);

            foreach ($this->cases($level) as [$label, $sql, $expect]) {
                $checks++;
                $failure = $this->check($spec, $sql, $expect);

                if ($failure !== null) {
                    $failures[] = "{$level->slug} {$label}: {$failure}";
                }
            }

            if ($level->lesson !== null) {
                $checks++;
                $failure = $this->checkExample($level->lesson['example'], $datasets[$level->dataset]->visibleSetupSql());

                if ($failure !== null) {
                    $failures[] = "{$level->slug} lesson.example: {$failure}";
                }
            }
        }

        return ['levels' => count($levels), 'checks' => $checks, 'failures' => $failures];
    }

    /** @return list<array{0: string, 1: string, 2: string|null}> [label, sql, expected mismatch or null for "correct"] */
    private function cases(LevelDefinition $level): array
    {
        $cases = [['solution', $level->solution, null]];

        foreach ($level->accept as $index => $sql) {
            $cases[] = ["accept[{$index}]", $sql, null];
        }

        foreach ($level->reject as $index => $test) {
            $cases[] = ["reject[{$index}]", $test['sql'], $test['expect']];
        }

        return $cases;
    }

    /** The example must run without error and return at least one row. */
    private function checkExample(string $sql, string $setupSql): ?string
    {
        $outcome = $this->sandbox->run($sql, [CheckSpec::VISIBLE => $setupSql]);

        if ($outcome->timedOut) {
            return 'tarda demasiado';
        }

        $result = $outcome->dataset(CheckSpec::VISIBLE);

        if ($result === null || ! $result->ok) {
            return 'falla en el dataset visible: '.($result->error ?? 'sin resultado');
        }

        return $result->rows === [] ? 'no devuelve ninguna fila' : null;
    }

    private function check(CheckSpec $spec, string $sql, ?string $expect): ?string
    {
        $evaluation = $this->evaluator->evaluate($spec, $sql);
        $got = $evaluation->correct ? 'correct' : ($evaluation->mismatch->value ?? 'unknown');
        $detail = $evaluation->rawError !== null ? " ({$evaluation->rawError})" : '';

        if ($expect === null) {
            return $evaluation->correct ? null : "debía ser correcta y dio {$got}{$detail}";
        }

        if ($evaluation->correct) {
            return "debía fallar con {$expect} y se aceptó";
        }

        return $expect === 'any' || $got === $expect ? null : "debía fallar con {$expect} y dio {$got}{$detail}";
    }
}
