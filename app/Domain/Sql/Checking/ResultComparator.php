<?php

namespace App\Domain\Sql\Checking;

/**
 * Compares two result sets.
 *
 * - Same number of columns; names compared case-insensitively (by_name, any order) or ignored (by_position).
 * - Rows compared as a multiset unless the order matters.
 * - Numbers: integers exact, floats to 9 significant digits (2 and 2.0 are equal).
 * - NULL is its own value: it never equals '' or 0, and text '2' never equals number 2.
 */
class ResultComparator
{
    private const SIGNIFICANT_DIGITS = 9;

    public function compare(
        ResultSet $expected,
        ResultSet $actual,
        ColumnMatch $columnMatch = ColumnMatch::ByName,
        bool $orderMatters = false,
    ): Comparison {
        if (count($expected->columns) !== count($actual->columns)) {
            return new Comparison(Mismatch::Columns);
        }

        $actualRows = $actual->rows;

        if ($columnMatch === ColumnMatch::ByName) {
            $permutation = $this->columnPermutation($expected->columns, $actual->columns);

            if ($permutation === null) {
                return new Comparison(Mismatch::Columns);
            }

            $actualRows = array_map(
                fn (array $row) => array_map(fn (int $index) => $row[$index] ?? null, $permutation),
                $actualRows,
            );
        }

        [$missing, $extra] = $this->multisetDifference($expected->rows, $actualRows);

        if ($missing !== []) {
            return new Comparison(Mismatch::MissingRows, $missing, $extra);
        }

        if ($extra !== []) {
            return new Comparison(Mismatch::ExtraRows, [], $extra);
        }

        if ($orderMatters && $this->keys($expected->rows) !== $this->keys($actualRows)) {
            return new Comparison(Mismatch::Order);
        }

        return new Comparison(null);
    }

    /** Canonical string for one cell, used for equality. */
    public function canonicalValue(string|int|float|null $value): string
    {
        return match (true) {
            $value === null => 'null',
            is_int($value), is_float($value) => 'n:'.$this->canonicalNumber($value),
            default => 's:'.$value,
        };
    }

    /**
     * For each expected column, the index of the actual column with the same name.
     *
     * @param  list<string>  $expected
     * @param  list<string>  $actual
     * @return list<int>|null
     */
    private function columnPermutation(array $expected, array $actual): ?array
    {
        $available = array_map($this->normalizeColumnName(...), $actual);
        $permutation = [];

        foreach ($expected as $name) {
            $index = array_search($this->normalizeColumnName($name), $available, true);

            if (! is_int($index)) {
                return null;
            }

            $permutation[] = $index;
            $available[$index] = null;
        }

        return $permutation;
    }

    private function normalizeColumnName(string $name): string
    {
        return mb_strtolower((string) preg_replace('/\s+/', '', $name));
    }

    /**
     * @param  list<list<string|int|float|null>>  $expected
     * @param  list<list<string|int|float|null>>  $actual
     * @return array{0: list<list<string|int|float|null>>, 1: list<list<string|int|float|null>>}
     */
    private function multisetDifference(array $expected, array $actual): array
    {
        $pending = [];
        foreach ($actual as $index => $row) {
            $pending[$this->rowKey($row)][] = $index;
        }

        $missing = [];
        foreach ($expected as $row) {
            $key = $this->rowKey($row);

            if (($pending[$key] ?? []) === []) {
                $missing[] = $row;

                continue;
            }

            array_shift($pending[$key]);
        }

        $extraIndexes = array_merge(...array_values($pending));
        sort($extraIndexes);
        $extra = array_map(fn (int $index) => $actual[$index], $extraIndexes);

        return [$missing, $extra];
    }

    /**
     * @param  list<list<string|int|float|null>>  $rows
     * @return list<string>
     */
    private function keys(array $rows): array
    {
        return array_map($this->rowKey(...), $rows);
    }

    /** @param  list<string|int|float|null>  $row */
    private function rowKey(array $row): string
    {
        return (string) json_encode(array_map($this->canonicalValue(...), $row));
    }

    private function canonicalNumber(int|float $value): string
    {
        if (is_int($value)) {
            return (string) $value;
        }

        if (! is_finite($value)) {
            return (string) $value;
        }

        $value += 0.0; // turns -0.0 into 0.0

        if (floor($value) === $value && abs($value) < 1e15) {
            return sprintf('%.0f', $value);
        }

        return sprintf('%.'.self::SIGNIFICANT_DIGITS.'g', $value);
    }
}
