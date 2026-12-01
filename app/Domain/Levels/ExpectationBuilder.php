<?php

namespace App\Domain\Levels;

use App\Domain\Levels\Content\ContentException;
use App\Domain\Levels\Content\DatasetDefinition;
use App\Domain\Levels\Content\LevelDefinition;
use App\Domain\Sql\Checking\CheckSpec;
use App\Domain\Sql\Checking\ResultSet;
use App\Domain\Sql\Sandbox\SandboxRunner;

/**
 * Runs a level's solution on every dataset (visible + hidden) to obtain the expected results.
 */
class ExpectationBuilder
{
    public function __construct(private readonly SandboxRunner $sandbox) {}

    /**
     * @return array<string, ResultSet> dataset id => expected result
     *
     * @throws ContentException
     */
    public function build(LevelDefinition $level, DatasetDefinition $dataset): array
    {
        $outcome = $this->sandbox->run($level->solution, $dataset->setups());

        if ($outcome->timedOut) {
            throw ContentException::single("{$level->slug}: la solución tarda demasiado");
        }

        $expected = [];
        $errors = [];

        foreach (array_keys($dataset->setups()) as $id) {
            $result = $outcome->dataset($id);

            if ($result === null || ! $result->ok) {
                $errors[] = "{$level->slug}: la solución falla en el dataset «{$id}»: ".($result->error ?? 'sin resultado');

                continue;
            }

            if ($result->truncated) {
                $errors[] = "{$level->slug}: la solución devuelve más de ".SandboxRunner::MAX_ROWS." filas en «{$id}»";
            }

            $expected[$id] = ResultSet::fromDatasetResult($result);
        }

        if (($expected[CheckSpec::VISIBLE] ?? null)?->rowCount() === 0) {
            $errors[] = "{$level->slug}: la solución devuelve 0 filas en el dataset visible";
        }

        if ($errors !== []) {
            throw new ContentException($errors);
        }

        return $expected;
    }
}
