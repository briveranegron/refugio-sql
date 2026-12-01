<?php

namespace App\Domain\Sql\Sandbox;

use RuntimeException;

/**
 * No sandbox slot is free: the player already has an evaluation running, or the server is full.
 */
final class SandboxBusyException extends RuntimeException
{
    private function __construct(string $message, public readonly bool $perPlayer)
    {
        parent::__construct($message);
    }

    public static function player(): self
    {
        return new self('Todavía estamos revisando tu entrega anterior. Espera un momento.', true);
    }

    public static function server(): self
    {
        return new self('El refugio está muy ocupado ahora mismo. Inténtalo de nuevo en unos segundos.', false);
    }
}
