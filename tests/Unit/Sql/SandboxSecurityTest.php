<?php

namespace Tests\Unit\Sql;

use App\Domain\Sql\Sandbox\DatasetResult;
use App\Domain\Sql\Sandbox\SandboxRunner;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class SandboxSecurityTest extends TestCase
{
    private const SETUP = <<<'SQL'
        CREATE TABLE criaturas (id INTEGER PRIMARY KEY, nombre TEXT NOT NULL, corral TEXT NOT NULL, apodo TEXT);
        INSERT INTO criaturas VALUES (1, 'Bruma', 'bosque', NULL), (2, 'Tizón', 'cueva', 'Tizo'), (3, 'Ola', 'laguna', NULL);
        SQL;

    private SandboxRunner $sandbox;

    protected function setUp(): void
    {
        parent::setUp();

        $this->sandbox = new SandboxRunner;
    }

    public function test_runs_a_plain_select(): void
    {
        $result = $this->visible("SELECT nombre, upper(corral) AS c FROM criaturas WHERE nombre LIKE 'b%' ORDER BY id");

        $this->assertTrue($result->ok, (string) $result->error);
        $this->assertSame(['nombre', 'c'], $result->columns);
        $this->assertSame([['Bruma', 'BOSQUE']], $result->rows);
        $this->assertFalse($result->truncated);
    }

    public function test_allows_common_functions_and_read_only_pragmas(): void
    {
        $sql = 'SELECT count(*) OVER (), row_number() OVER (ORDER BY id), coalesce(apodo, \'-\'), '
            ."date('2025-01-01', '+1 day'), round(2.567, 1) FROM criaturas";

        $this->assertTrue($this->visible($sql)->ok);
        $this->assertTrue($this->visible('PRAGMA table_info(criaturas)')->ok);
    }

    /** @return array<string, array{0: string}> */
    public static function forbiddenQueries(): array
    {
        return [
            'attach' => ["ATTACH DATABASE 'evil.db' AS evil"],
            'load_extension' => ["SELECT load_extension('evil')"],
            'writable_schema pragma' => ['PRAGMA writable_schema = ON'],
            'other pragma' => ['PRAGMA journal_mode'],
            'randomblob' => ['SELECT randomblob(16)'],
            'zeroblob' => ['SELECT zeroblob(1000000000)'],
            'printf' => ["SELECT printf('%s', nombre) FROM criaturas"],
            'random' => ['SELECT random()'],
        ];
    }

    #[DataProvider('forbiddenQueries')]
    public function test_denies_dangerous_operations(string $sql): void
    {
        $result = $this->visible($sql);

        $this->assertFalse($result->ok);
        $this->assertSame('forbidden', $result->errorCode, (string) $result->error);
    }

    public function test_vacuum_into_never_writes_a_file(): void
    {
        $target = sys_get_temp_dir().DIRECTORY_SEPARATOR.'refugio-vacuum-'.uniqid().'.db';

        $resultMode = $this->visible("VACUUM INTO '{$target}'");
        $stateMode = $this->sandbox->run("VACUUM INTO '{$target}'", ['visible' => self::SETUP], 'state')->dataset('visible');

        $this->assertFalse($resultMode->ok);
        $this->assertFalse($stateMode?->ok);
        $this->assertSame('forbidden', $stateMode?->errorCode);
        $this->assertFileDoesNotExist($target);
    }

    public function test_state_mode_cannot_write_sqlite_internal_tables(): void
    {
        $result = $this->sandbox->run(
            "UPDATE sqlite_master SET sql = 'x'",
            ['visible' => self::SETUP],
            'state',
        )->dataset('visible');

        $this->assertFalse($result?->ok);
        $this->assertSame('forbidden', $result?->errorCode);
    }

    public function test_result_mode_rejects_writes(): void
    {
        foreach (['DELETE FROM criaturas', 'DROP TABLE criaturas', "INSERT INTO criaturas VALUES (9, 'X', 'y', NULL)"] as $sql) {
            $result = $this->visible($sql);

            $this->assertFalse($result->ok);
            $this->assertSame('not_read_only', $result->errorCode, $sql);
        }
    }

    public function test_result_mode_rejects_two_statements(): void
    {
        $result = $this->visible('SELECT nombre FROM criaturas; SELECT id FROM criaturas');

        $this->assertFalse($result->ok);
        $this->assertSame('multi_statement', $result->errorCode);
    }

    public function test_semicolons_inside_strings_and_comments_are_not_statements(): void
    {
        $result = $this->visible("SELECT 'a;b' AS t; -- trailing; comment\n/* ; */");

        $this->assertTrue($result->ok, (string) $result->error);
        $this->assertSame([['a;b']], $result->rows);
    }

    public function test_infinite_recursive_cte_is_cut_by_the_timeout(): void
    {
        $started = microtime(true);

        $outcome = $this->sandbox->run(
            'WITH RECURSIVE c(x) AS (SELECT 1 UNION ALL SELECT x + 1 FROM c) SELECT count(*) FROM c',
            ['visible' => self::SETUP],
        );

        $this->assertTrue($outcome->timedOut);
        $this->assertLessThan(5.0, microtime(true) - $started);
    }

    public function test_memory_explosion_is_stopped_by_the_heap_limit(): void
    {
        $started = microtime(true);

        $result = $this->visible(
            "WITH RECURSIVE c(x) AS (SELECT 'abcdefghij' UNION ALL SELECT x || x FROM c LIMIT 40) SELECT max(length(x)) FROM c",
        );

        $this->assertFalse($result->ok);
        $this->assertSame('too_large', $result->errorCode);
        $this->assertLessThan(5.0, microtime(true) - $started);
    }

    public function test_huge_cells_are_cut_by_the_result_budget_before_php_runs_out_of_memory(): void
    {
        // 500 rows of 1 MB each: PHP would hit memory_limit long before the 2 MB output check.
        $cell = 'replace(replace(replace(replace(replace(replace(1,1,1111111111),1,1111111111),1,1111111111),1,1111111111),1,1111111111),1,1111111111)';

        $outcome = $this->sandbox->run(
            "WITH RECURSIVE c(x) AS (SELECT 1 UNION ALL SELECT x+1 FROM c LIMIT 500) SELECT {$cell} AS nombre FROM c",
            ['visible' => self::SETUP, 'a' => self::SETUP],
        );

        foreach (['visible', 'a'] as $id) {
            $this->assertFalse($outcome->dataset($id)?->ok);
            $this->assertSame('too_large', $outcome->dataset($id)?->errorCode);
        }
    }

    /** @return array<string, array{0: string}> */
    public static function tableValuedFunctions(): array
    {
        return [
            'json_each' => ["SELECT * FROM json_each('[1,2]')"],
            'json_each without columns' => ["SELECT count(*) FROM json_each('[1,2]')"],
            'json_tree' => ["SELECT key FROM json_tree('{\"a\":1}')"],
            'pragma function outside the whitelist' => ['SELECT * FROM pragma_function_list'],
            'explain' => ['EXPLAIN SELECT nombre FROM criaturas'],
        ];
    }

    #[DataProvider('tableValuedFunctions')]
    public function test_denies_table_valued_functions_and_explain(string $sql): void
    {
        $result = $this->visible($sql);

        $this->assertFalse($result->ok);
        $this->assertSame('forbidden', $result->errorCode, (string) $result->error);
    }

    public function test_ctes_subqueries_and_schema_introspection_still_work(): void
    {
        foreach ([
            'WITH RECURSIVE c(x) AS (SELECT 1 UNION ALL SELECT x + 1 FROM c LIMIT 3) SELECT 5 FROM c',
            'WITH c AS MATERIALIZED (SELECT nombre FROM criaturas) SELECT count(*) FROM c, c AS d',
            'SELECT count(*) FROM (SELECT 1 FROM criaturas) s',
            "SELECT name FROM pragma_table_info('criaturas')",
            "SELECT name FROM sqlite_master WHERE type = 'table'",
        ] as $sql) {
            $this->assertTrue($this->visible($sql)->ok, $sql);
        }
    }

    public function test_state_mode_can_create_tables_but_not_edit_the_schema(): void
    {
        $outcome = $this->sandbox->run(
            "CREATE TABLE notas (texto TEXT); INSERT INTO notas VALUES ('hola'); CREATE INDEX i ON notas (texto)",
            ['visible' => self::SETUP],
            'state',
            ['notas'],
        );
        $tampered = $this->sandbox->run(
            "CREATE TABLE notas (texto TEXT); UPDATE sqlite_master SET sql = 'x' WHERE name = 'notas'",
            ['visible' => self::SETUP],
            'state',
        )->dataset('visible');

        $this->assertTrue($outcome->dataset('visible')?->ok, (string) $outcome->dataset('visible')?->error);
        $this->assertFalse($tampered?->ok);
        $this->assertSame('forbidden', $tampered?->errorCode);
    }

    public function test_results_are_truncated_at_500_rows(): void
    {
        $result = $this->visible('WITH RECURSIVE c(x) AS (SELECT 1 UNION ALL SELECT x + 1 FROM c LIMIT 2000) SELECT x FROM c');

        $this->assertTrue($result->ok);
        $this->assertTrue($result->truncated);
        $this->assertCount(SandboxRunner::MAX_ROWS, $result->rows);
    }

    public function test_rejects_sql_longer_than_10_kb(): void
    {
        $result = $this->visible('SELECT 1 '.str_repeat(' ', 10_300));

        $this->assertFalse($result->ok);
        $this->assertSame('too_large', $result->errorCode);
    }

    public function test_every_dataset_runs_in_its_own_database(): void
    {
        $outcome = $this->sandbox->run('SELECT count(*) FROM criaturas', [
            'visible' => self::SETUP,
            'a' => 'CREATE TABLE criaturas (id INTEGER); INSERT INTO criaturas VALUES (1);',
        ]);

        $this->assertSame([[3]], $outcome->dataset('visible')?->rows);
        $this->assertSame([[1]], $outcome->dataset('a')?->rows);
    }

    public function test_environment_secrets_are_not_inherited_by_the_sandbox_process(): void
    {
        // Like Dotenv does: visible through $_ENV, $_SERVER and getenv(), so Symfony Process would forward them.
        $backup = [$_ENV, $_SERVER];
        $_ENV['APP_KEY'] = 'base64:super-secret';
        $_SERVER['DB_PASSWORD'] = 'hunter2';
        putenv('DB_PASSWORD=hunter2');

        try {
            $probe = new SandboxRunner(base_path('tests/Fixtures/sandbox-env-probe.php'));
            $rows = $probe->run('SELECT 1', ['visible' => ''])->dataset('visible')?->rows;
        } finally {
            [$_ENV, $_SERVER] = $backup;
            putenv('DB_PASSWORD');
        }

        $this->assertSame([[null, null]], $rows);
    }

    private function visible(string $sql): DatasetResult
    {
        $result = $this->sandbox->run($sql, ['visible' => self::SETUP])->dataset('visible');
        $this->assertNotNull($result);

        return $result;
    }
}
