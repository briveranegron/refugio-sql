<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property int $player_id
 * @property int $level_id
 * @property string $sql
 * @property string $sql_hash
 * @property bool $correct
 * @property string|null $mismatch
 * @property string|null $misconception
 * @property int|null $predicted
 * @property int $hints_used
 * @property int $duration_ms
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 */
#[Fillable([
    'player_id', 'level_id', 'sql', 'sql_hash', 'correct', 'mismatch', 'misconception',
    'predicted', 'hints_used', 'duration_ms',
])]
class Attempt extends Model
{
    /** @return BelongsTo<Player, $this> */
    public function player(): BelongsTo
    {
        return $this->belongsTo(Player::class);
    }

    /** @return BelongsTo<Level, $this> */
    public function level(): BelongsTo
    {
        return $this->belongsTo(Level::class);
    }

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'correct' => 'boolean',
            'predicted' => 'integer',
            'hints_used' => 'integer',
            'duration_ms' => 'integer',
        ];
    }
}
