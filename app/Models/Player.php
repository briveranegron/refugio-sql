<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\MassPrunable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;

/**
 * Whoever is playing: a registered user or a guest identified by the refugio_guest cookie.
 *
 * @property int $id
 * @property int|null $user_id
 * @property string|null $guest_token
 * @property int $xp
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 */
#[Fillable(['user_id', 'guest_token', 'xp'])]
#[Hidden(['guest_token'])]
class Player extends Model
{
    use MassPrunable;

    /** Guests that never played (no attempts, no hints) are removed after this many days. */
    public const IDLE_GUEST_DAYS = 30;

    /**
     * Mirrors the column default so a freshly created player serializes xp as 0, not null.
     *
     * @var array<string, mixed>
     */
    protected $attributes = ['xp' => 0];

    /** @return BelongsTo<User, $this> */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /** @return HasMany<LevelProgress, $this> */
    public function progress(): HasMany
    {
        return $this->hasMany(LevelProgress::class);
    }

    /** @return HasMany<Attempt, $this> */
    public function attempts(): HasMany
    {
        return $this->hasMany(Attempt::class);
    }

    public function isGuest(): bool
    {
        return $this->user_id === null;
    }

    /**
     * Idle guests, for `php artisan model:prune` (scheduled daily in routes/console.php).
     *
     * @return Builder<self>
     */
    public function prunable(): Builder
    {
        return self::query()
            ->whereNull('user_id')
            ->where('updated_at', '<', now()->subDays(self::IDLE_GUEST_DAYS))
            ->whereDoesntHave('attempts')
            ->whereDoesntHave('progress');
    }

    /** @return array<string, string> */
    protected function casts(): array
    {
        return ['xp' => 'integer', 'user_id' => 'integer'];
    }
}
