<?php

namespace App\Domain\Sql\Checking;

use App\Domain\Sql\Sandbox\DatasetResult;

/**
 * A plain table of values: what a query returned or what it is expected to return.
 */
final readonly class ResultSet
{
    /**
     * @param  list<string>  $columns
     * @param  list<list<string|int|float|null>>  $rows
     */
    public function __construct(
        public array $columns,
        public array $rows,
    ) {}

    public static function fromDatasetResult(DatasetResult $result): self
    {
        return new self($result->columns, $result->rows);
    }

    /**
     * @param  array{columns?: array<int, string>, rows?: array<int, array<int, string|int|float|null>>}  $data  e.g. decoded JSON
     */
    public static function fromArray(array $data): self
    {
        return new self(
            array_values($data['columns'] ?? []),
            array_values(array_map('array_values', $data['rows'] ?? [])),
        );
    }

    /** @return array{columns: list<string>, rows: list<list<string|int|float|null>>} */
    public function toArray(): array
    {
        return ['columns' => $this->columns, 'rows' => $this->rows];
    }

    public function rowCount(): int
    {
        return count($this->rows);
    }
}
