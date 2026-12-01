<?php

namespace App\Domain\Bestiary;

use SQLite3;
use Throwable;

/**
 * Reads the dragons and species of a TRUSTED visible setup (content files, never player SQL).
 *
 * Only the dataset tables named here matter to the bestiary; every other part of the backend is
 * table-agnostic. A dataset without these tables (or columns) simply has no lookup and no species.
 */
class DragonCatalog
{
    /** Table with one row per dragon: id, nombre, especie. */
    public const DRAGONS_TABLE = 'dragones';

    /** Table with one row per species: especie, nombre, elemento, dieta, imagen. */
    public const SPECIES_TABLE = 'especies';

    /** Columns that identify a dragon in a result row, in order of preference. */
    public const IDENTIFYING_COLUMNS = ['id', 'nombre', 'especie'];

    /**
     * Visible dragon rows, by id.
     *
     * @return list<array{id: int, nombre: string, especie: string}>
     */
    public function lookup(string $setupSql): array
    {
        $rows = $this->select($setupSql, self::DRAGONS_TABLE, ['id', 'nombre', 'especie'], 'id');

        return array_map(fn (array $row) => [
            'id' => (int) $row['id'],
            'nombre' => (string) $row['nombre'],
            'especie' => (string) $row['especie'],
        ], $rows);
    }

    /**
     * Species of the visible dataset, in table order.
     *
     * @return list<array{slug: string, name: string, element: string, diet: string, image: string}>
     */
    public function species(string $setupSql): array
    {
        $rows = $this->select($setupSql, self::SPECIES_TABLE, ['especie', 'nombre', 'elemento', 'dieta', 'imagen'], 'rowid');

        return array_map(fn (array $row) => [
            'slug' => (string) $row['especie'],
            'name' => (string) $row['nombre'],
            'element' => (string) $row['elemento'],
            'diet' => (string) $row['dieta'],
            'image' => (string) $row['imagen'],
        ], $rows);
    }

    /**
     * @param  list<string>  $columns
     * @return list<array<string, mixed>> empty when the table or a column does not exist
     */
    private function select(string $setupSql, string $table, array $columns, string $orderBy): array
    {
        $db = new SQLite3(':memory:');
        $db->enableExceptions(true);

        try {
            $db->exec($setupSql);

            if (array_diff($columns, $this->columns($db, $table)) !== []) {
                return [];
            }

            $list = implode(', ', array_map(fn (string $column) => '"'.$column.'"', $columns));
            $result = $db->query("SELECT {$list} FROM \"{$table}\" ORDER BY {$orderBy}");

            $rows = [];
            while ($result !== false && ($row = $result->fetchArray(SQLITE3_ASSOC)) !== false) {
                $rows[] = $row;
            }

            return $rows;
        } catch (Throwable) {
            return [];
        } finally {
            $db->close();
        }
    }

    /** @return list<string> */
    private function columns(SQLite3 $db, string $table): array
    {
        $statement = $db->prepare('SELECT name FROM pragma_table_info(:table)');

        if ($statement === false) {
            return [];
        }

        $statement->bindValue(':table', $table);
        $result = $statement->execute();

        $names = [];
        while ($result !== false && ($row = $result->fetchArray(SQLITE3_ASSOC)) !== false) {
            $names[] = (string) $row['name'];
        }

        $statement->close();

        return $names;
    }
}
