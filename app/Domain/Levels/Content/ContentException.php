<?php

namespace App\Domain\Levels\Content;

use RuntimeException;

/**
 * Invalid or missing content. Carries every problem found, not just the first.
 */
final class ContentException extends RuntimeException
{
    /** @param  list<string>  $errors */
    public function __construct(public readonly array $errors)
    {
        parent::__construct(implode(PHP_EOL, $errors));
    }

    public static function single(string $error): self
    {
        return new self([$error]);
    }
}
