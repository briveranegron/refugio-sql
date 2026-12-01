<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Table;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property int $player_id
 * @property int $level_id
 * @property string $status
 * @property int $stars
 * @property int $hints_used
 * @property int|null $predicted row-count prediction, fixed once (predict levels)
 * @property Carbon|null $solved_at
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 */
#[Table('level_progress')]
#[Fillable(['player_id', 'level_id', 'status', 'stars', 'hints_used', 'predicted', 'solved_at'])]
class LevelProgress extends Model
{
    public const SOLVED = 'solved';

    public const AVAILABLE = 'available';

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

    public function isSolved(): bool
    {
        return $this->status === self::SOLVED;
    }

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'stars' => 'integer',
            'hints_used' => 'integer',
            'predicted' => 'integer',
            'solved_at' => 'datetime',
        ];
    }
}
