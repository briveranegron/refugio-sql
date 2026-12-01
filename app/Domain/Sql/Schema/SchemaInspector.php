<?php

namespace App\Domain\Sql\Schema;

use SQLite3;

/**
 * Lists tables and columns of a TRUSTED schema (content files, never player SQL).
 */
class SchemaInspector
{
    /** @return list<array{name: string, columns: list<array{name: string, type: string}>}> */
    public function tables(string $schemaSql): array
    {
        $db = new SQLite3(':memory:');
        $db->enableExceptions(true);

        try {
            $db->exec($schemaSql);

            $tables = [];
            $names = $db->query("SELECT name FROM sqlite_schema WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY rowid");

            while ($names !== false && ($row = $names->fetchArray(SQLITE3_ASSOC)) !== false) {
                $tables[] = ['name' => (string) $row['name'], 'columns' => $this->columns($db, (string) $row['name'])];
            }

            return $tables;
        } finally {
            $db->close();
        }
    }

    /** @return list<array{name: string, type: string}> */
    private function columns(SQLite3 $db, string $table): array
    {
        $statement = $db->prepare('SELECT name, type FROM pragma_table_info(:table) ORDER BY cid');

        if ($statement === false) {
            return [];
        }

        $statement->bindValue(':table', $table);
        $result = $statement->execute();

        $columns = [];
        while ($result !== false && ($row = $result->fetchArray(SQLITE3_ASSOC)) !== false) {
            $columns[] = ['name' => (string) $row['name'], 'type' => strtoupper((string) $row['type'])];
        }

        $statement->close();

        return $columns;
    }
}
