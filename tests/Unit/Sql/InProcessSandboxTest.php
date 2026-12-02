<?php

namespace Tests\Unit\Sql;

use App\Domain\Sql\Sandbox\DatasetResult;
use App\Domain\Sql\Sandbox\SandboxRunner;
use Illuminate\Support\Facades\DB;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/** Fallback for hosts without proc_open: same engine, loaded in the web process. */
class InProcessSandboxTest extends TestCase
{
    private const SETUP = <<<'SQL'
        CREATE TABLE dragones (id INTEGER PRIMARY KEY, nombre TEXT NOT NULL, nido TEXT NOT NULL, apodo TEXT);
        CREATE TABLE especies (especie TEXT PRIMARY KEY, nombre TEXT NOT NULL);
        INSERT INTO dragones VALUES (1, 'Bruma', 'bosque', NULL), (2, 'Tizón', 'cueva', 'Tizo'), (3, 'Ola', 'laguna', NULL);
        INSERT INTO especies VALUES ('brasilla', 'Brasilla');
        SQL;

    private SandboxRunner $sandbox;

    protected function setUp(): void
    {
        parent::setUp();

        config(['sandbox.mode' => SandboxRunner::MODE_IN_PROCESS]);
        $this->sandbox = new SandboxRunner;
    }

    public function test_uses_in_process_mode_when_configured(): void
    {
        $this->assertSame(SandboxRunner::MODE_IN_PROCESS, $this->sandbox->mode());
    }

    public function test_runs_level_style_queries(): void
    {
        $result = $this->visible("SELECT nombre, coalesce(apodo, 'sin apodo') AS cartel FROM dragones WHERE nido <> 'cueva' ORDER BY id");

        $this->assertTrue($result->ok, (string) $result->error);
        $this->assertSame([['Bruma', 'sin apodo'], ['Ola', 'sin apodo']], $result->rows);
    }

    public function test_allows_a_join_and_a_subquery(): void
    {
        $this->assertTrue($this->visible('SELECT d.nombre FROM dragones d JOIN dragones e ON e.id = d.id')->ok);
        $this->assertTrue($this->visible('SELECT nombre FROM dragones WHERE id IN (SELECT max(id) FROM dragones)')->ok);
    }

    /** @return array<string, array{0: string}> */
    public static function forbiddenQueries(): array
    {
        return [
            'attach' => ["ATTACH DATABASE 'evil.db' AS evil"],
            'load_extension' => ["SELECT load_extension('evil')"],
            'pragma' => ['PRAGMA writable_schema = ON'],
            'zeroblob' => ['SELECT zeroblob(1000000000)'],
            'recursive cte' => ['WITH RECURSIVE c(x) AS (SELECT 1 UNION ALL SELECT x + 1 FROM c) SELECT count(*) FROM c'],
            'two statements' => ['SELECT 1; SELECT 2'],
        ];
    }

    #[DataProvider('forbiddenQueries')]
    public function test_denies_dangerous_queries(string $sql): void
    {
        $this->assertFalse($this->visible($sql)->ok);
    }

    public function test_limits_table_references(): void
    {
        $result = $this->visible('SELECT count(*) FROM dragones a, dragones b, especies c, "dragones" d');

        $this->assertFalse($result->ok);
        $this->assertSame('too_large', $result->errorCode);
    }

    public function test_table_names_inside_text_or_columns_do_not_count(): void
    {
        $result = $this->visible("SELECT 'dragones dragones dragones', nombre AS dragones_nombre FROM dragones");

        $this->assertTrue($result->ok, (string) $result->error);
    }

    public function test_memory_growth_is_stopped_and_the_app_database_still_works(): void
    {
        // 10^8 characters: far above the 32 MB SQLite heap limit.
        $grow = 'replace(replace(replace(replace(replace(replace(replace(replace(1,1,1111111111),1,1111111111),1,1111111111),1,1111111111),1,1111111111),1,1111111111),1,1111111111),1,1111111111)';

        $this->assertFalse($this->visible("SELECT length({$grow}) FROM dragones a, dragones b")->ok);

        // hard_heap_limit is process-wide: it must be lifted again for the application's SQLite.
        $this->assertSame(1, (int) DB::selectOne('SELECT 1 AS one')->one);
    }

    private function visible(string $sql): DatasetResult
    {
        $result = $this->sandbox->run($sql, ['visible' => self::SETUP])->dataset('visible');
        $this->assertNotNull($result);

        return $result;
    }
}
