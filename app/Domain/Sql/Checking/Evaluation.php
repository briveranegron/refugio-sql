<?php

namespace App\Domain\Sql\Checking;

use App\Domain\Sql\Feedback\Misconception;

/**
 * The verdict on one attempt.
 */
final readonly class Evaluation
{
    /**
     * @param  array{columns: list<string>, expectedColumns: list<string>, missing: list<list<string|int|float|null>>, extra: list<list<string|int|float|null>>}|null  $diff
     */
    public function __construct(
        public bool $correct,
        public ?Mismatch $mismatch,
        public ?string $error = null,
        public ?string $rawError = null,
        public ?Misconception $misconception = null,
        public ?array $diff = null,
        public int $expectedRowCount = 0,
    ) {}

    public function message(): string
    {
        return $this->correct ? '¡Correcto!' : ($this->mismatch?->message() ?? 'No es correcto.');
    }
}
