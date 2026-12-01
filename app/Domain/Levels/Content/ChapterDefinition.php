<?php

namespace App\Domain\Levels\Content;

/**
 * A chapter as written in content/chapters/{NN-slug}/chapter.json, with its levels.
 */
final readonly class ChapterDefinition
{
    /** Illustrated zones of the valley (one scene each). */
    public const ZONES = ['criadero', 'nidos', 'niebla'];

    /** @param  list<LevelDefinition>  $levels  sorted by position */
    public function __construct(
        public string $slug,
        public int $position,
        public string $title,
        public string $intro,
        public string $zone,
        public array $levels,
    ) {}
}
