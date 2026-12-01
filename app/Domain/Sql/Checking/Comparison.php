<?php

namespace App\Domain\Sql\Checking;

/**
 * Result of comparing an actual result set with the expected one.
 */
final readonly class Comparison
{
    /**
     * @param  list<list<string|int|float|null>>  $missing  expected rows the player did not return
     * @param  list<list<string|int|float|null>>  $extra  returned rows that should not be there
     */
    public function __construct(
        public ?Mismatch $mismatch,
        public array $missing = [],
        public array $extra = [],
    ) {}

    public function matches(): bool
    {
        return $this->mismatch === null;
    }
}
