<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Carbon;

/**
 * An SQL technique of the keeper's manual (synced by levels:sync from content/concepts.json).
 *
 * @property int $id
 * @property string $key
 * @property int $position
 * @property string $title
 * @property string $formula
 * @property string $example
 * @property string $explanation
 * @property string|null $introduced_by level slug
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 */
#[Fillable(['key', 'position', 'title', 'formula', 'example', 'explanation', 'introduced_by'])]
class Concept extends Model
{
    /** @return array<string, string> */
    protected function casts(): array
    {
        return ['position' => 'integer'];
    }
}
