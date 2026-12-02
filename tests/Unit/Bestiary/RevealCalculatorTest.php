<?php

namespace Tests\Unit\Bestiary;

use App\Domain\Bestiary\DragonCatalog;
use App\Domain\Bestiary\RevealCalculator;
use App\Domain\Progress\Rank;
use App\Domain\Sql\Checking\ResultSet;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

class RevealCalculatorTest extends TestCase
{
    private const LOOKUP = [
        ['id' => 1, 'nombre' => 'Bruma', 'especie' => 'musgario'],
        ['id' => 2, 'nombre' => 'Tizón', 'especie' => 'brasilla'],
        ['id' => 3, 'nombre' => 'Chispa', 'especie' => 'nimbo'],
        ['id' => 4, 'nombre' => 'Ola', 'especie' => 'marejo'],
    ];

    private const SPECIES = ['brasilla', 'marejo', 'musgario', 'nimbo', 'geodo'];

    /** @return array<string, array{0: list<string>, 1: list<list<string|int|float|null>>, 2: list<string>}> */
    public static function results(): array
    {
        return [
            'by name' => [['nombre'], [['Ola'], ['Bruma']], ['marejo', 'musgario']],
            'by id, case-insensitive column' => [['ID', 'peso_kg'], [[2, 5.75], [3, 1.4]], ['brasilla', 'nimbo']],
            'id wins over a misleading name' => [['id', 'nombre'], [[2, 'Bruma']], ['brasilla']],
            'unknown id falls back to the name' => [['id', 'nombre'], [[99, 'Ola']], ['marejo']],
            'species column on its own' => [['especie', 'total'], [['geodo', 0], ['nimbo', 2]], ['nimbo', 'geodo']],
            'unknown species slug is ignored' => [['especie'], [['Nimbo'], ['dragon-x']], []],
            'aggregates reveal nothing' => [['count(*)'], [[4]], []],
            'names of other things reveal nothing' => [['nombre'], [['Brasilla'], [null]], []],
            'float ids still match' => [['id'], [[1.0]], ['musgario']],
        ];
    }

    /**
     * @param  list<string>  $columns
     * @param  list<list<string|int|float|null>>  $rows
     * @param  list<string>  $expected
     */
    #[DataProvider('results')]
    public function test_reveals_species_in_bestiary_order(array $columns, array $rows, array $expected): void
    {
        $reveals = (new RevealCalculator)->reveals(new ResultSet($columns, $rows), self::LOOKUP, self::SPECIES);

        $this->assertSame($expected, $reveals);
    }

    public function test_catalog_reads_dragons_and_species_from_a_trusted_setup(): void
    {
        $setup = "CREATE TABLE especies (especie, nombre, elemento, dieta, imagen);\n"
            ."INSERT INTO especies VALUES ('vilano', 'Vilano', 'viento', 'semillas', '/dragones/vilano.svg');\n"
            ."CREATE TABLE dragones (id, nombre, especie, apodo);\n"
            ."INSERT INTO dragones VALUES (7, 'Pelusa', 'vilano', NULL), (3, 'Soplo', 'vilano', 'So');";

        $catalog = new DragonCatalog;

        $this->assertSame([
            ['id' => 3, 'nombre' => 'Soplo', 'especie' => 'vilano'],
            ['id' => 7, 'nombre' => 'Pelusa', 'especie' => 'vilano'],
        ], $catalog->lookup($setup));
        $this->assertSame([
            ['slug' => 'vilano', 'name' => 'Vilano', 'element' => 'viento', 'diet' => 'semillas', 'image' => '/dragones/vilano.svg'],
        ], $catalog->species($setup));
    }

    public function test_catalog_is_empty_without_the_tables(): void
    {
        $catalog = new DragonCatalog;

        $this->assertSame([], $catalog->lookup('CREATE TABLE criaturas (id, nombre, especie);'));
        $this->assertSame([], $catalog->lookup('CREATE TABLE dragones (id, nombre);'));
        $this->assertSame([], $catalog->species('CREATE TABLE especies (especie, nombre);'));
        $this->assertSame([], $catalog->lookup('esto no es SQL'));
    }

    /** @return array<string, array{0: int, 1: string, 2: int|null}> */
    public static function ranks(): array
    {
        return [
            'start' => [0, 'semilla', 60],
            'just below brote' => [59, 'semilla', 60],
            'brote' => [60, 'brote', 170],
            'just below farolillo' => [169, 'brote', 170],
            'farolillo' => [170, 'farolillo', 400],
            'end of chapter 2 is not the top' => [330, 'farolillo', 400],
            'luz' => [400, 'luz', null],
            'way above' => [9999, 'luz', null],
        ];
    }

    #[DataProvider('ranks')]
    public function test_rank_by_xp(int $xp, string $key, ?int $nextAt): void
    {
        $rank = Rank::forXp($xp);

        $this->assertSame($key, $rank['key']);
        $this->assertSame($nextAt, $rank['nextAt']);
        $this->assertNotSame('', $rank['title']);
    }
}
