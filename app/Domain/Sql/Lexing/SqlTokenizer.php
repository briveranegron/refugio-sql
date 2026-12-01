<?php

namespace App\Domain\Sql\Lexing;

/**
 * Small, forgiving SQL tokenizer for feedback heuristics. Skips whitespace and comments.
 */
class SqlTokenizer
{
    private const MULTI_CHAR_SYMBOLS = ['<>', '!=', '==', '<=', '>=', '||', '->>', '->', '<<', '>>'];

    /** @return list<SqlToken> */
    public function tokenize(string $sql): array
    {
        $tokens = [];
        $length = strlen($sql);
        $i = 0;

        while ($i < $length) {
            $char = $sql[$i];
            $next = $sql[$i + 1] ?? '';

            if (ctype_space($char)) {
                $i++;
            } elseif ($char === '-' && $next === '-') {
                $end = strpos($sql, "\n", $i);
                $i = $end === false ? $length : $end + 1;
            } elseif ($char === '/' && $next === '*') {
                $end = strpos($sql, '*/', $i + 2);
                $i = $end === false ? $length : $end + 2;
            } elseif ($char === "'") {
                $tokens[] = $this->quoted($sql, $i, "'", SqlToken::STRING);
            } elseif ($char === '"' || $char === '`') {
                $tokens[] = $this->quoted($sql, $i, $char, SqlToken::QUOTED);
            } elseif ($char === '[') {
                $end = strpos($sql, ']', $i);
                $end = $end === false ? $length : $end;
                $tokens[] = new SqlToken(SqlToken::QUOTED, substr($sql, $i + 1, $end - $i - 1), substr($sql, $i, $end - $i + 1));
                $i = $end + 1;
            } elseif (ctype_digit($char) || ($char === '.' && ctype_digit($next))) {
                preg_match('/\G(0x[0-9a-f]+|\d*\.?\d+(e[+-]?\d+)?\.?)/i', $sql, $match, 0, $i);
                $raw = $match[0] ?? $char;
                $tokens[] = new SqlToken(SqlToken::NUMBER, $raw, $raw);
                $i += strlen($raw);
            } elseif (preg_match('/\G[\p{L}_][\p{L}\p{N}_$]*/u', $sql, $match, 0, $i) === 1) {
                $tokens[] = new SqlToken(SqlToken::WORD, $match[0], $match[0]);
                $i += strlen($match[0]);
            } else {
                $symbol = $this->symbol($sql, $i);
                $tokens[] = new SqlToken(SqlToken::SYMBOL, $symbol, $symbol);
                $i += strlen($symbol);
            }
        }

        return $tokens;
    }

    private function quoted(string $sql, int &$i, string $quote, string $type): SqlToken
    {
        $start = $i;
        $length = strlen($sql);
        $value = '';

        for ($i++; $i < $length; $i++) {
            if ($sql[$i] !== $quote) {
                $value .= $sql[$i];

                continue;
            }

            if (($sql[$i + 1] ?? '') === $quote) {
                $value .= $quote;
                $i++;

                continue;
            }

            break;
        }

        $i = min($i + 1, $length);

        return new SqlToken($type, $value, substr($sql, $start, $i - $start));
    }

    private function symbol(string $sql, int $i): string
    {
        foreach (self::MULTI_CHAR_SYMBOLS as $symbol) {
            if (substr_compare($sql, $symbol, $i, strlen($symbol)) === 0) {
                return $symbol;
            }
        }

        return $sql[$i];
    }
}
