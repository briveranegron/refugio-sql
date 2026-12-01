<?php

namespace App\Domain\Levels\Content;

use App\Domain\Sql\Checking\CheckSpec;

/**
 * A dataset as written in content/datasets/{id}/.
 */
final readonly class DatasetDefinition
{
    /**
     * @param  array<string, string>  $hidden  hidden dataset id ('a', 'b', …) => full setup SQL
     */
    public function __construct(
        public string $id,
        public string $schemaSql,
        public string $seedSql,
        public array $hidden,
    ) {}

    public function visibleSetupSql(): string
    {
        return rtrim($this->schemaSql).PHP_EOL.PHP_EOL.trim($this->seedSql).PHP_EOL;
    }

    /** @return array<string, string> dataset id => setup SQL, visible first */
    public function setups(): array
    {
        return [CheckSpec::VISIBLE => $this->visibleSetupSql(), ...$this->hidden];
    }

    public function hash(): string
    {
        return hash('sha256', (string) json_encode($this->setups()));
    }
}
