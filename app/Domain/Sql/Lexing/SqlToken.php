<?php

namespace App\Domain\Sql\Lexing;

final readonly class SqlToken
{
    public const WORD = 'word';           // keywords and bare identifiers

    public const STRING = 'string';       // 'single quoted'

    public const QUOTED = 'quoted';       // "double quoted", `backticks`, [brackets]

    public const NUMBER = 'number';

    public const SYMBOL = 'symbol';       // operators and punctuation

    public function __construct(
        public string $type,
        public string $value, // unquoted value for STRING/QUOTED
        public string $raw,
    ) {}

    public function isWord(string ...$words): bool
    {
        return $this->type === self::WORD && in_array(strtoupper($this->value), $words, true);
    }

    public function isSymbol(string ...$symbols): bool
    {
        return $this->type === self::SYMBOL && in_array($this->value, $symbols, true);
    }
}
