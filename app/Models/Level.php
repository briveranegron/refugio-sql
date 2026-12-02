<?php

namespace App\Models;

use App\Domain\Levels\LevelType;
use App\Domain\Sql\Checking\ColumnMatch;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Attributes\RouteKey;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * A synced level. The solution, expected results, hints, watched misconceptions and reveals are hidden
 * from serialization: props are always built explicitly (see Play controllers).
 *
 * @property int $id
 * @property int $chapter_id
 * @property string $slug
 * @property int $position
 * @property LevelType $type
 * @property string $title
 * @property list<string> $concepts
 * @property string $dataset_slug
 * @property array{character: string, briefing: list<array{speaker: string, mood: string, text: string, name?: string}>, task: string, starterSql: string, predict: array{question: string}|null, visualize: list<string>, success: list<array{speaker: string, mood: string, text: string, name?: string}>, intro?: string|null, lesson?: array{title: string, text: string, example: string}|null, newColumns?: list<array{name: string, from: string, how: string, meaning?: string}>} $content
 * @property list<string> $hints
 * @property list<string> $watch
 * @property ColumnMatch $column_match
 * @property bool $order_matters
 * @property string $solution
 * @property array<string, array{columns: list<string>, rows: list<list<string|int|float|null>>}> $expected
 * @property list<string>|null $reveals species slugs whose dragons the solution returns (visible dataset)
 * @property string $content_hash
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 * @property-read Chapter $chapter
 */
#[RouteKey('slug')]
#[Fillable([
    'chapter_id', 'slug', 'position', 'type', 'title', 'concepts', 'dataset_slug', 'content', 'hints',
    'watch', 'column_match', 'order_matters', 'solution', 'expected', 'reveals', 'content_hash',
])]
#[Hidden(['solution', 'expected', 'hints', 'watch', 'reveals'])]
class Level extends Model
{
    /** @return BelongsTo<Chapter, $this> */
    public function chapter(): BelongsTo
    {
        return $this->belongsTo(Chapter::class);
    }

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'position' => 'integer',
            'type' => LevelType::class,
            'concepts' => 'array',
            'content' => 'array',
            'hints' => 'array',
            'watch' => 'array',
            'column_match' => ColumnMatch::class,
            'order_matters' => 'boolean',
            'expected' => 'array',
            'reveals' => 'array',
        ];
    }
}
