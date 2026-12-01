<?php

namespace Tests\Unit\Sql;

use App\Domain\Sql\Checking\ColumnMatch;
use App\Domain\Sql\Checking\Mismatch;
use App\Domain\Sql\Checking\ResultComparator;
use App\Domain\Sql\Checking\ResultSet;
use PHPUnit\Framework\TestCase;

class ResultComparatorTest extends TestCase
{
    private ResultComparator $comparator;

    protected function setUp(): void
    {
        $this->comparator = new ResultComparator;
    }

    public function test_identical_results_match(): void
    {
        $set = new ResultSet(['nombre'], [['Bruma'], ['Ola']]);

        $this->assertTrue($this->comparator->compare($set, $set)->matches());
    }

    public function test_rows_are_a_multiset_when_order_does_not_matter(): void
    {
        $expected = new ResultSet(['nombre'], [['Bruma'], ['Ola'], ['Ola']]);

        $this->assertTrue($this->comparator->compare($expected, new ResultSet(['nombre'], [['Ola'], ['Bruma'], ['Ola']]))->matches());

        $missingDuplicate = $this->comparator->compare($expected, new ResultSet(['nombre'], [['Ola'], ['Bruma']]));
        $this->assertSame(Mismatch::MissingRows, $missingDuplicate->mismatch);
        $this->assertSame([['Ola']], $missingDuplicate->missing);
    }

    public function test_reports_missing_and_extra_rows(): void
    {
        $expected = new ResultSet(['nombre'], [['Bruma'], ['Ola']]);

        $missing = $this->comparator->compare($expected, new ResultSet(['nombre'], [['Bruma'], ['Tizón']]));
        $this->assertSame(Mismatch::MissingRows, $missing->mismatch);
        $this->assertSame([['Ola']], $missing->missing);
        $this->assertSame([['Tizón']], $missing->extra);

        $extra = $this->comparator->compare($expected, new ResultSet(['nombre'], [['Bruma'], ['Ola'], ['Tizón']]));
        $this->assertSame(Mismatch::ExtraRows, $extra->mismatch);
        $this->assertSame([['Tizón']], $extra->extra);
    }

    public function test_order_is_checked_only_when_it_matters(): void
    {
        $expected = new ResultSet(['nombre'], [['Bruma'], ['Ola']]);
        $reversed = new ResultSet(['nombre'], [['Ola'], ['Bruma']]);

        $this->assertTrue($this->comparator->compare($expected, $reversed)->matches());
        $this->assertSame(Mismatch::Order, $this->comparator->compare($expected, $reversed, orderMatters: true)->mismatch);
    }

    public function test_columns_by_name_ignore_case_and_order(): void
    {
        $expected = new ResultSet(['nombre', 'peso_kg'], [['Bruma', 3.2]]);

        $this->assertTrue($this->comparator->compare($expected, new ResultSet(['PESO_KG', 'Nombre'], [[3.2, 'Bruma']]))->matches());
        $this->assertSame(
            Mismatch::Columns,
            $this->comparator->compare($expected, new ResultSet(['nombre', 'peso'], [['Bruma', 3.2]]))->mismatch,
        );
    }

    public function test_columns_by_position_ignore_names_but_not_count(): void
    {
        $expected = new ResultSet(['nombre', 'peso_kg'], [['Bruma', 3.2]]);

        $this->assertTrue(
            $this->comparator->compare($expected, new ResultSet(['n', 'p'], [['Bruma', 3.2]]), ColumnMatch::ByPosition)->matches(),
        );
        $this->assertSame(
            Mismatch::Columns,
            $this->comparator->compare($expected, new ResultSet(['n'], [['Bruma']]), ColumnMatch::ByPosition)->mismatch,
        );
    }

    public function test_floats_compare_to_nine_significant_digits(): void
    {
        $expected = new ResultSet(['v'], [[0.3], [2]]);

        $this->assertTrue($this->comparator->compare($expected, new ResultSet(['v'], [[0.30000000000000004], [2.0]]))->matches());
        $this->assertFalse($this->comparator->compare($expected, new ResultSet(['v'], [[0.3001], [2]]))->matches());
        $this->assertSame($this->comparator->canonicalValue(-0.0), $this->comparator->canonicalValue(0));
    }

    public function test_null_is_explicit(): void
    {
        $expected = new ResultSet(['apodo'], [[null]]);

        $this->assertTrue($this->comparator->compare($expected, new ResultSet(['apodo'], [[null]]))->matches());
        $this->assertFalse($this->comparator->compare($expected, new ResultSet(['apodo'], [['']]))->matches());
        $this->assertFalse($this->comparator->compare($expected, new ResultSet(['apodo'], [[0]]))->matches());
        $this->assertFalse($this->comparator->compare($expected, new ResultSet(['apodo'], [['NULL']]))->matches());
    }

    public function test_text_and_numbers_are_different_values(): void
    {
        $this->assertFalse(
            $this->comparator->compare(new ResultSet(['v'], [[2]]), new ResultSet(['v'], [['2']]))->matches(),
        );
    }
}
