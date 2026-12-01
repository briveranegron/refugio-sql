<?php

namespace App\Domain\Bestiary;

use App\Domain\Sql\Checking\ResultSet;

/**
 * Which species a result shows: rows are matched to visible dragons by `id`, else by `nombre`
 * (same rule as the scene in the browser), and a result column `especie` counts on its own.
 */
class RevealCalculator
{
    /**
     * @param  list<array{id: int, nombre: string, especie: string}>  $lookup  visible dragons
     * @param  list<string>  $speciesSlugs  known species, in bestiary order
     * @return list<string> revealed species slugs, in bestiary order
     */
    public function reveals(ResultSet $result, array $lookup, array $speciesSlugs): array
    {
        $index = $this->columnIndex($result->columns);
        $byId = [];
        $byName = [];

        foreach ($lookup as $dragon) {
            $byId[(string) $dragon['id']] = $dragon['especie'];
            $byName[$dragon['nombre']][] = $dragon['especie'];
        }

        $found = [];

        foreach ($result->rows as $row) {
            $id = isset($index['id']) ? $this->text($row[$index['id']] ?? null) : null;
            $name = isset($index['nombre']) ? $this->text($row[$index['nombre']] ?? null) : null;

            if ($id !== null && isset($byId[$id])) {
                $found[$byId[$id]] = true;
            } elseif ($name !== null && isset($byName[$name])) {
                foreach ($byName[$name] as $species) {
                    $found[$species] = true;
                }
            }

            $species = isset($index['especie']) ? $this->text($row[$index['especie']] ?? null) : null;

            if ($species !== null) {
                $found[$species] = true;
            }
        }

        return array_values(array_filter($speciesSlugs, fn (string $slug) => isset($found[$slug])));
    }

    /**
     * First column with each identifying name (case-insensitive; `d.nombre` comes back as `nombre`).
     *
     * @param  list<string>  $columns
     * @return array<string, int>
     */
    private function columnIndex(array $columns): array
    {
        $index = [];

        foreach ($columns as $position => $column) {
            $name = mb_strtolower($column);

            if (in_array($name, DragonCatalog::IDENTIFYING_COLUMNS, true)) {
                $index[$name] ??= $position;
            }
        }

        return $index;
    }

    private function text(mixed $value): ?string
    {
        if (is_int($value) || is_string($value)) {
            return (string) $value;
        }

        if (is_float($value) && floor($value) === $value) {
            return (string) (int) $value;
        }

        return null;
    }
}
