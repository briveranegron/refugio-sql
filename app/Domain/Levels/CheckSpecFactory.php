<?php

namespace App\Domain\Levels;

use App\Domain\Levels\Content\DatasetDefinition;
use App\Domain\Levels\Content\LevelDefinition;
use App\Domain\Sql\Checking\CheckSpec;
use App\Domain\Sql\Checking\ResultSet;
use App\Domain\Sql\Schema\DatasetSchema;
use App\Models\Level;

/**
 * Builds the evaluation spec of a level, from the database (play) or from content files (verify).
 */
class CheckSpecFactory
{
    public function forLevel(Level $level, Dataset $dataset): CheckSpec
    {
        return new CheckSpec(
            datasets: $dataset->setups(),
            expected: array_map(ResultSet::fromArray(...), $level->expected),
            schema: $dataset->schema(),
            columnMatch: $level->column_match,
            orderMatters: $level->order_matters,
            watch: $level->watch,
            task: (string) ($level->content['task'] ?? ''),
        );
    }

    /**
     * @param  array<string, ResultSet>  $expected
     * @param  list<array{name: string, columns: list<array{name: string, type: string}>}>  $tables
     */
    public function forDefinition(LevelDefinition $level, DatasetDefinition $dataset, array $expected, array $tables): CheckSpec
    {
        return new CheckSpec(
            datasets: $dataset->setups(),
            expected: $expected,
            schema: new DatasetSchema($tables, $dataset->visibleSetupSql()),
            columnMatch: $level->columnMatch,
            orderMatters: $level->orderMatters,
            watch: $level->watch,
            task: $level->task,
        );
    }
}
