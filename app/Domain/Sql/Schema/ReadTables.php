<?php

namespace App\Domain\Sql\Schema;

use SQLite3;
use Throwable;

/**
 * The tables a TRUSTED query reads (a level's solution, never player SQL): SQLite reports every
 * table it reads while preparing the statement. Used to show only the relevant table cards.
 */
class ReadTables
{
    /**
     * @return list<string> table names of the schema, in schema order; [] when the query does not prepare
     */
    public function of(string $schemaSql, string $sql): array
    {
        $db = new SQLite3(':memory:');
        $db->enableExceptions(true);
        $read = [];

        try {
            $db->exec($schemaSql);

            $tables = [];
            $names = $db->query("SELECT name FROM sqlite_schema WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY rowid");
            while ($names !== false && ($row = $names->fetchArray(SQLITE3_ASSOC)) !== false) {
                $tables[] = (string) $row['name'];
            }

            $db->setAuthorizer(function (int $action, mixed $table = null) use (&$read): int {
                if ($action === SQLite3::READ && is_string($table)) {
                    $read[mb_strtolower($table)] = true;
                }

                return SQLite3::OK;
            });

            $statement = $db->prepare($sql);
            $statement?->close();
            $db->setAuthorizer(null);

            return array_values(array_filter($tables, fn (string $name) => isset($read[mb_strtolower($name)])));
        } catch (Throwable) {
            return [];
        } finally {
            $db->close();
        }
    }
}
