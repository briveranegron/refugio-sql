<?php

namespace App\Domain\Levels;

use App\Domain\Sql\Checking\CheckSpec;
use App\Domain\Sql\Schema\DatasetSchema;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Attributes\Table;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Carbon;

/**
 * A synced dataset (stored by levels:sync). Hidden setups never leave the server.
 *
 * @property int $id
 * @property string $slug
 * @property string $setup_sql
 * @property array<string, string> $hidden_setups
 * @property list<array{name: string, columns: list<array{name: string, type: string}>}> $tables
 * @property list<array{id: int, nombre: string, especie: string}>|null $lookup visible dragon rows (public)
 * @property string $content_hash
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 */
#[Table('datasets')]
#[Fillable(['slug', 'setup_sql', 'hidden_setups', 'tables', 'lookup', 'content_hash'])]
#[Hidden(['hidden_setups'])]
class Dataset extends Model
{
    /** @return array<string, string> dataset id => setup SQL, visible first */
    public function setups(): array
    {
        return [CheckSpec::VISIBLE => $this->setup_sql, ...$this->hidden_setups];
    }

    public function schema(): DatasetSchema
    {
        return new DatasetSchema($this->tables, $this->setup_sql);
    }

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'hidden_setups' => 'array',
            'tables' => 'array',
            'lookup' => 'array',
        ];
    }
}
