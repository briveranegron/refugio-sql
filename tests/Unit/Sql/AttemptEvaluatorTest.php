<?php

namespace Tests\Unit\Sql;

use App\Domain\Levels\CheckSpecFactory;
use App\Domain\Levels\Content\ContentRepository;
use App\Domain\Levels\Content\LevelDefinition;
use App\Domain\Levels\ExpectationBuilder;
use App\Domain\Sql\Checking\AttemptEvaluator;
use App\Domain\Sql\Checking\CheckSpec;
use App\Domain\Sql\Checking\Mismatch;
use App\Domain\Sql\Feedback\Misconception;
use App\Domain\Sql\Schema\SchemaInspector;
use Tests\TestCase;

class AttemptEvaluatorTest extends TestCase
{
    private AttemptEvaluator $evaluator;

    protected function setUp(): void
    {
        parent::setUp();

        $this->evaluator = $this->app->make(AttemptEvaluator::class);
    }

    public function test_accepts_a_correct_query_on_every_dataset(): void
    {
        $evaluation = $this->evaluator->evaluate($this->spec('c01-n02-sin-apodo'), 'SELECT nombre FROM criaturas WHERE apodo IS NULL');

        $this->assertTrue($evaluation->correct);
        $this->assertNull($evaluation->mismatch);
        $this->assertNull($evaluation->diff);
        $this->assertSame(3, $evaluation->expectedRowCount);
    }

    public function test_query_hardcoded_to_the_visible_data_fails_with_hidden_data(): void
    {
        $evaluation = $this->evaluator->evaluate($this->spec('c01-n02-sin-apodo'), 'SELECT nombre FROM criaturas WHERE id IN (2, 4, 5)');

        $this->assertFalse($evaluation->correct);
        $this->assertSame(Mismatch::HiddenData, $evaluation->mismatch);
        $this->assertNull($evaluation->diff, 'hidden datasets must never leak through a diff');
    }

    public function test_eq_null_gives_missing_rows_a_diff_and_the_misconception(): void
    {
        $evaluation = $this->evaluator->evaluate($this->spec('c01-n02-sin-apodo'), 'SELECT nombre FROM criaturas WHERE apodo = NULL');

        $this->assertSame(Mismatch::MissingRows, $evaluation->mismatch);
        $this->assertSame(Misconception::EqNull, $evaluation->misconception);
        $this->assertSame(['nombre'], $evaluation->diff['expectedColumns'] ?? null);
        $this->assertSame([], $evaluation->diff['missing'] ?? null, 'expected rows never reach the player');
        $this->assertSame(3, $evaluation->diff['missingCount'] ?? null);
    }

    public function test_select_star_gives_a_columns_mismatch(): void
    {
        $evaluation = $this->evaluator->evaluate($this->spec('c01-n01-primer-vistazo'), 'SELECT * FROM criaturas');

        $this->assertSame(Mismatch::Columns, $evaluation->mismatch);
        $this->assertSame(Misconception::SelectStar, $evaluation->misconception);
    }

    public function test_unknown_column_is_explained_in_spanish_with_a_suggestion(): void
    {
        $evaluation = $this->evaluator->evaluate($this->spec('c01-n01-primer-vistazo'), 'SELECT nmbre FROM criaturas');

        $this->assertSame(Mismatch::Syntax, $evaluation->mismatch);
        $this->assertStringContainsString('`nombre`', (string) $evaluation->error);
    }

    public function test_text_without_quotes_is_detected(): void
    {
        $evaluation = $this->evaluator->evaluate($this->spec('c01-n03-cuantas-en-el-bosque'), 'SELECT nombre FROM criaturas WHERE corral = bosque');

        $this->assertSame(Mismatch::Syntax, $evaluation->mismatch);
        $this->assertSame(Misconception::MissingQuotesText, $evaluation->misconception);
        $this->assertStringContainsString("'bosque'", (string) $evaluation->error);
    }

    public function test_wrong_case_text_is_detected(): void
    {
        $evaluation = $this->evaluator->evaluate($this->spec('c01-n03-cuantas-en-el-bosque'), "SELECT nombre FROM criaturas WHERE corral = 'Bosque'");

        $this->assertSame(Mismatch::MissingRows, $evaluation->mismatch);
        $this->assertSame(Misconception::CaseSensitiveText, $evaluation->misconception);
    }

    public function test_order_mismatch_when_order_matters(): void
    {
        $evaluation = $this->evaluator->evaluate($this->spec('c02-n01-de-mayor-a-menor'), 'SELECT nombre, peso_kg FROM criaturas ORDER BY peso_kg');

        $this->assertSame(Mismatch::Order, $evaluation->mismatch);
    }

    public function test_security_failures_map_to_their_mismatch(): void
    {
        $spec = $this->spec('c01-n01-primer-vistazo');

        $this->assertSame(Mismatch::MultiStatement, $this->evaluator->evaluate($spec, 'SELECT nombre FROM criaturas; SELECT 1')->mismatch);
        $this->assertSame(Mismatch::NotReadOnly, $this->evaluator->evaluate($spec, 'DELETE FROM criaturas')->mismatch);
        $this->assertSame(Mismatch::Forbidden, $this->evaluator->evaluate($spec, "ATTACH 'x.db' AS x")->mismatch);
    }

    private function spec(string $slug): CheckSpec
    {
        $content = new ContentRepository(base_path('tests/Fixtures/content'));
        $dataset = $content->dataset('refugio');

        $level = collect($content->chapters())
            ->flatMap(fn ($chapter) => $chapter->levels)
            ->first(fn (LevelDefinition $level) => $level->slug === $slug);

        $this->assertNotNull($level);

        $expected = $this->app->make(ExpectationBuilder::class)->build($level, $dataset);
        $tables = (new SchemaInspector)->tables($dataset->schemaSql);

        return (new CheckSpecFactory)->forDefinition($level, $dataset, $expected, $tables);
    }
}
