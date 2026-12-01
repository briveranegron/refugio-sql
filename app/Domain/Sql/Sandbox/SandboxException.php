<?php

namespace App\Domain\Sql\Sandbox;

use Illuminate\Support\Str;
use RuntimeException;

/**
 * The sandbox process crashed or returned something unreadable.
 *
 * The message only carries a reference: the sandbox output (paths, PHP errors) stays in $detail,
 * which is meant for the log, never for a response.
 */
final class SandboxException extends RuntimeException
{
    public readonly string $reference;

    public function __construct(public readonly string $detail)
    {
        $this->reference = (string) Str::ulid();

        parent::__construct("Sandbox failure {$this->reference}");
    }
}
