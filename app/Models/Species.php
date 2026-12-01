<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Table;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Carbon;

/**
 * A dragon species of the bestiary (synced by levels:sync).
 *
 * @property int $id
 * @property string $slug
 * @property int $position
 * @property string $name
 * @property string $element
 * @property string $diet
 * @property string $fact
 * @property string $image
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 */
#[Table('species')]
#[Fillable(['slug', 'position', 'name', 'element', 'diet', 'fact', 'image'])]
class Species extends Model
{
    /** @return array<string, string> */
    protected function casts(): array
    {
        return ['position' => 'integer'];
    }
}
