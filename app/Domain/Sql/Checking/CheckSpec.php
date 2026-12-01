<?php

namespace App\Domain\Sql\Checking;

use App\Domain\Sql\Schema\DatasetSchema;
use InvalidArgumentException;

/**
 * Everything needed to judge an attempt for one level. Never sent to the browser.
 */
final readonly class CheckSpec
{
    public const VISIBLE = 'visible';

    /**
     * @param  array<string, string>  $datasets  dataset id => setup SQL; must include 'visible'
     * @param  array<string, ResultSet>  $expected  dataset id => expected result
     * @param  list<string>  $watch  misconception codes this level watches
     * @param  string  $task  the task text shown to the player (columns it names may be revealed)
     */
    public function __construct(
        public array $datasets,
        public array $expected,
        public DatasetSchema $schema,
        public ColumnMatch $columnMatch = ColumnMatch::ByName,
        public bool $orderMatters = false,
        public array $watch = [],
        public string $task = '',
    ) {
        if (! isset($datasets[self::VISIBLE], $expected[self::VISIBLE])) {
            throw new InvalidArgumentException('A check needs the visible dataset and its expected result.');
        }
    }

    /** @return list<string> */
    public function hiddenIds(): array
    {
        return array_values(array_filter(array_keys($this->datasets), fn ($id) => $id !== self::VISIBLE));
    }

    /**
     * Identifiers the task already shows in `code` (lower-cased): naming them gives nothing away.
     *
     * @return array<string, true>
     */
    public function namedInTask(): array
    {
        preg_match_all('/`([^`]+)`/u', $this->task, $matches);
        preg_match_all('/[\p{L}_][\p{L}\p{N}_]*/u', implode(' ', $matches[1]), $words);

        return array_fill_keys(array_map(mb_strtolower(...), $words[0]), true);
    }
}
