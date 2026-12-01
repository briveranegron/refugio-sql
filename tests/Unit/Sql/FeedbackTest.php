<?php

namespace Tests\Unit\Sql;

use App\Domain\Sql\Checking\Mismatch;
use App\Domain\Sql\Feedback\ErrorExplainer;
use App\Domain\Sql\Feedback\Misconception;
use App\Domain\Sql\Feedback\MisconceptionDetector;
use App\Domain\Sql\Schema\DatasetSchema;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

class FeedbackTest extends TestCase
{
    private DatasetSchema $schema;

    protected function setUp(): void
    {
        $this->schema = new DatasetSchema(
            [
                ['name' => 'criaturas', 'columns' => [
                    ['name' => 'id', 'type' => 'INTEGER'],
                    ['name' => 'nombre', 'type' => 'TEXT'],
                    ['name' => 'corral', 'type' => 'TEXT'],
                    ['name' => 'apodo', 'type' => 'TEXT'],
                ]],
                ['name' => 'especies', 'columns' => [
                    ['name' => 'especie', 'type' => 'TEXT'],
                    ['name' => 'nombre', 'type' => 'TEXT'],
                ]],
            ],
            "CREATE TABLE criaturas (id, nombre, corral, apodo);\nINSERT INTO criaturas VALUES (1, 'Bruma', 'bosque', NULL);\n"
            ."CREATE TABLE especies (especie, nombre);\nINSERT INTO especies VALUES ('chispurra', 'Chispurra');\n"
            ."INSERT INTO criaturas VALUES (2, 'Canela', 'laguna', NULL);",
        );
    }

    public function test_explainer_suggests_a_close_column(): void
    {
        $message = (new ErrorExplainer)->explain('no such column: nmbre', 'syntax', $this->schema);

        $this->assertStringContainsString('¿Quisiste decir `nombre`?', $message);
    }

    public function test_explainer_suggests_quotes_for_text_values(): void
    {
        $message = (new ErrorExplainer)->explain('no such column: bosque', 'syntax', $this->schema);

        $this->assertStringContainsString("`'bosque'`", $message);
        $this->assertStringNotContainsString('Quisiste decir', $message);
    }

    public function test_explainer_covers_tables_syntax_and_unknown_errors(): void
    {
        $explainer = new ErrorExplainer;

        $this->assertStringContainsString('`criaturas`', $explainer->explain('no such table: criatura', 'syntax', $this->schema));
        $this->assertStringContainsString('cerca de `FROM`', $explainer->explain('near "FROM": syntax error', 'syntax', $this->schema));
        $this->assertStringContainsString('`load_extension`', $explainer->explain('not authorized to use function: load_extension', 'forbidden', $this->schema));
        $this->assertStringStartsWith('SQLite responde (en inglés):', $explainer->explain('something unexpected', 'syntax', $this->schema));
    }

    /** @return array<string, array{0: string, 1: string}> */
    public static function explanations(): array
    {
        return [
            'order by position' => [
                '1st ORDER BY term out of range - should be between 1 and 3',
                'tu resultado solo tiene 3 columnas (puedes usar del 1 al 3)',
            ],
            'missing columns' => ['near "FROM": syntax error', '¿Falta indicar qué columnas quieres'],
            'keyword typo' => ['near "FORM": syntax error', '¿Querías escribir `FROM`?'],
            'reversed operator' => ['near "<": syntax error', '¿Querías escribir `<=` o `>=`?'],
            'missing comma between texts' => ['near "\'b\'": syntax error', '¿Falta una coma antes de este texto?'],
            'typographic quotes' => ['no such column: ‘Laguna’', "la comilla recta `'`: escribe `'laguna'`"],
            'text in the data case' => ['no such column: Laguna', "escríbelo entre comillas simples: `'laguna'`"],
        ];
    }

    #[DataProvider('explanations')]
    public function test_explainer_messages(string $error, string $expected): void
    {
        $this->assertStringContainsString($expected, (new ErrorExplainer)->explain($error, 'syntax', $this->schema));
    }

    /** @return array<string, array{0: string, 1: Mismatch|null, 2: string|null, 3: Misconception|null}> */
    public static function attempts(): array
    {
        return [
            'eq null' => ['SELECT nombre FROM criaturas WHERE apodo = NULL', Mismatch::MissingRows, null, Misconception::EqNull],
            'not eq null' => ['SELECT nombre FROM criaturas WHERE apodo <> NULL', Mismatch::MissingRows, null, Misconception::EqNull],
            'double quotes' => ['SELECT nombre FROM criaturas WHERE corral = "bosque"', null, null, Misconception::DoubleQuotesText],
            'double quoted column is fine' => ['SELECT "nombre" FROM criaturas', null, null, null],
            'missing quotes' => ['SELECT nombre FROM criaturas WHERE corral = bosque', Mismatch::Syntax, 'no such column: bosque', Misconception::MissingQuotesText],
            'typo is not missing quotes' => ['SELECT nmbre FROM criaturas', Mismatch::Syntax, 'no such column: nmbre', null],
            'select star' => ['SELECT * FROM criaturas', Mismatch::Columns, null, Misconception::SelectStar],
            'count star is fine' => ['SELECT count(*) FROM criaturas', Mismatch::Columns, null, null],
            'like without wildcard' => ["SELECT nombre FROM criaturas WHERE nombre LIKE 'Bru'", Mismatch::MissingRows, null, Misconception::LikeWithoutWildcard],
            'like with wildcard' => ["SELECT nombre FROM criaturas WHERE nombre LIKE 'Bru%'", Mismatch::MissingRows, null, null],
            'case sensitive' => ["SELECT nombre FROM criaturas WHERE nombre = 'bruma'", Mismatch::MissingRows, null, Misconception::CaseSensitiveText],
            'case sensitive in list' => ["SELECT nombre FROM criaturas WHERE corral IN ('Bosque', 'x')", Mismatch::MissingRows, null, Misconception::CaseSensitiveText],
            'case variant only in another column' => ["SELECT nombre FROM especies WHERE nombre = 'chispurra'", Mismatch::MissingRows, null, Misconception::CaseSensitiveText],
            'case variant of the compared column' => ["SELECT e.nombre FROM especies e WHERE e.especie IN ('Chispurra')", Mismatch::MissingRows, null, Misconception::CaseSensitiveText],
            'right case is fine' => ["SELECT nombre FROM especies WHERE especie = 'chispurra'", Mismatch::ExtraRows, null, null],
            'comment is ignored' => ["SELECT nombre FROM criaturas -- apodo = NULL\nWHERE id = 1", Mismatch::MissingRows, null, null],
        ];
    }

    #[DataProvider('attempts')]
    public function test_detects_misconceptions(string $sql, ?Mismatch $mismatch, ?string $error, ?Misconception $expected): void
    {
        $this->assertSame($expected, (new MisconceptionDetector)->detect($sql, $mismatch, $error, $this->schema));
    }

    public function test_watched_misconceptions_win(): void
    {
        $sql = "SELECT * FROM criaturas WHERE apodo = NULL AND nombre LIKE 'Bru'";
        $detector = new MisconceptionDetector;

        $this->assertSame(Misconception::EqNull, $detector->detect($sql, Mismatch::MissingRows, null, $this->schema));
        $this->assertSame(
            Misconception::LikeWithoutWildcard,
            $detector->detect($sql, Mismatch::MissingRows, null, $this->schema, ['like_without_wildcard']),
        );
    }

    public function test_every_misconception_has_spanish_copy(): void
    {
        foreach (Misconception::cases() as $misconception) {
            $data = $misconception->toArray();

            $this->assertSame($misconception->value, $data['code']);
            $this->assertNotSame('', $data['title']);
            $this->assertNotSame('', $data['text']);
        }
    }
}
