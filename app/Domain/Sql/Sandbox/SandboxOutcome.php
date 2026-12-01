<?php

namespace App\Domain\Sql\Sandbox;

/**
 * Everything one sandbox process returned: either a timeout or one result per dataset.
 */
final readonly class SandboxOutcome
{
    /**
     * @param  array<string, DatasetResult>  $datasets  keyed by dataset id, in request order
     */
    public function __construct(
        public bool $timedOut,
        public array $datasets,
    ) {}

    public static function timeout(): self
    {
        return new self(true, []);
    }

    public function dataset(string $id): ?DatasetResult
    {
        return $this->datasets[$id] ?? null;
    }
}
