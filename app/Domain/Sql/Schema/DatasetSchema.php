<?php

namespace App\Domain\Sql\Schema;

use SQLite3;
use Throwable;

/**
 * What the player can see of a dataset: its tables and the visible setup SQL.
 * Used by the feedback helpers (suggest column names, recognise text values).
 */
final readonly class DatasetSchema
{
    /**
     * @param  list<array{name: string, columns: list<array{name: string, type: string}>}>  $tables
     */
    public function __construct(
        public array $tables,
        public string $visibleSetupSql = '',
    ) {}

    /** @return list<string> */
    public function tableNames(): array
    {
        return array_column($this->tables, 'name');
    }

    /** @return list<string> */
    public function columnNames(): array
    {
        $names = [];
        foreach ($this->tables as $table) {
            foreach ($table['columns'] as $column) {
                $names[] = $column['name'];
            }
        }

        return array_values(array_unique($names));
    }

    public function isIdentifier(string $name): bool
    {
        $needle = mb_strtolower($name);

        foreach ([...$this->tableNames(), ...$this->columnNames()] as $identifier) {
            if (mb_strtolower($identifier) === $needle) {
                return true;
            }
        }

        return false;
    }

    /** Whether the visible data contains the text literal 'value' (optionally ignoring case). */
    public function containsText(string $value, bool $ignoreCase = false): bool
    {
        if ($value === '') {
            return false;
        }

        $literal = "'".str_replace("'", "''", $value)."'";

        return $ignoreCase
            ? mb_stripos($this->visibleSetupSql, $literal) !== false
            : str_contains($this->visibleSetupSql, $literal);
    }

    /**
     * The text literal as the visible data writes it ('laguna' for 'Laguna'), or null when absent.
     */
    public function textAsWritten(string $value): ?string
    {
        if ($value === '') {
            return null;
        }

        $literal = "'".str_replace("'", "''", $value)."'";
        $position = mb_stripos($this->visibleSetupSql, $literal);

        if ($position === false) {
            return null;
        }

        return str_replace("''", "'", mb_substr($this->visibleSetupSql, $position + 1, mb_strlen($literal) - 2));
    }

    /**
     * Distinct text values of a column in the visible data (any table), or null when the column is
     * unknown. The setup SQL is trusted content, never player SQL.
     *
     * @return list<string>|null
     */
    public function textValues(string $column): ?array
    {
        static $cache = [];

        $key = md5($this->visibleSetupSql);
        $cache[$key] ??= $this->collectTextValues();

        return $cache[$key][mb_strtolower($column)] ?? null;
    }

    /** @return array<string, list<string>> lower-cased column name => distinct text values */
    private function collectTextValues(): array
    {
        $values = [];

        try {
            $db = new SQLite3(':memory:');
            $db->enableExceptions(true);
            $db->exec($this->visibleSetupSql);

            foreach ($this->tables as $table) {
                foreach ($table['columns'] as $column) {
                    $quotedTable = '"'.str_replace('"', '""', $table['name']).'"';
                    $quotedColumn = '"'.str_replace('"', '""', $column['name']).'"';
                    $result = $db->query("SELECT DISTINCT {$quotedColumn} FROM {$quotedTable} WHERE typeof({$quotedColumn}) = 'text'");
                    $name = mb_strtolower($column['name']);
                    $values[$name] ??= [];

                    while ($result !== false && ($row = $result->fetchArray(SQLITE3_NUM)) !== false) {
                        $values[$name][] = (string) $row[0];
                    }
                }
            }

            $db->close();
        } catch (Throwable) {
            return [];
        }

        return array_map(fn (array $list) => array_values(array_unique($list)), $values);
    }

    /**
     * Closest known name (case-insensitive Levenshtein), or null if nothing is close enough.
     *
     * @param  list<string>  $candidates
     */
    public static function closest(string $name, array $candidates): ?string
    {
        $needle = mb_strtolower($name);
        $best = null;
        $bestDistance = PHP_INT_MAX;

        foreach ($candidates as $candidate) {
            $distance = levenshtein($needle, mb_strtolower($candidate));

            if ($distance < $bestDistance) {
                [$best, $bestDistance] = [$candidate, $distance];
            }
        }

        $threshold = max(1, min(3, intdiv(mb_strlen($needle), 3)));

        return $best !== null && $bestDistance <= $threshold ? $best : null;
    }
}
