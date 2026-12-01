<?php

namespace App\Domain\Sql\Feedback;

use App\Domain\Sql\Checking\Mismatch;
use App\Domain\Sql\Lexing\SqlToken;
use App\Domain\Sql\Lexing\SqlTokenizer;
use App\Domain\Sql\Schema\DatasetSchema;

/**
 * Spots a likely misconception behind an attempt, from its tokens plus what went wrong.
 * Works on tokens (never on the authorizer) and is deliberately conservative.
 */
class MisconceptionDetector
{
    private const COMPARISON = ['=', '==', '!=', '<>'];

    private const ORDERING = ['=', '==', '!=', '<>', '<', '>', '<=', '>='];

    public function __construct(private readonly SqlTokenizer $tokenizer = new SqlTokenizer) {}

    /**
     * @param  list<string>  $watch  codes the level cares about most; they win ties
     */
    public function detect(
        string $sql,
        ?Mismatch $mismatch,
        ?string $rawError,
        DatasetSchema $schema,
        array $watch = [],
    ): ?Misconception {
        $tokens = $this->tokenizer->tokenize($sql);
        $found = $this->candidates($tokens, $mismatch, $rawError, $schema);

        foreach ($found as $misconception) {
            if (in_array($misconception->value, $watch, true)) {
                return $misconception;
            }
        }

        return $found[0] ?? null;
    }

    /**
     * @param  list<SqlToken>  $tokens
     * @return list<Misconception>
     */
    private function candidates(array $tokens, ?Mismatch $mismatch, ?string $rawError, DatasetSchema $schema): array
    {
        if ($mismatch === null) {
            // A correct answer can still rely on SQLite being lenient with double quotes.
            return $this->usesDoubleQuotesForText($tokens, $schema) ? [Misconception::DoubleQuotesText] : [];
        }

        $dataMismatch = in_array($mismatch, [Mismatch::MissingRows, Mismatch::ExtraRows, Mismatch::HiddenData], true);

        $checks = [
            [Misconception::MissingQuotesText, fn () => $this->missesQuotes($tokens, $rawError, $schema)],
            [Misconception::EqNull, fn () => $this->comparesWithNull($tokens)],
            [Misconception::DoubleQuotesText, fn () => $this->usesDoubleQuotesForText($tokens, $schema)],
            [Misconception::CaseSensitiveText, fn () => $dataMismatch && $this->hasCaseMismatchedText($tokens, $schema)],
            [Misconception::LikeWithoutWildcard, fn () => $dataMismatch && $this->likeWithoutWildcard($tokens)],
            [Misconception::SelectStar, fn () => $mismatch === Mismatch::Columns && $this->selectsStar($tokens)],
        ];

        $found = [];
        foreach ($checks as [$misconception, $check]) {
            if ($check()) {
                $found[] = $misconception;
            }
        }

        return $found;
    }

    /** @param  list<SqlToken>  $tokens */
    private function comparesWithNull(array $tokens): bool
    {
        foreach ($tokens as $i => $token) {
            if (! $token->isWord('NULL')) {
                continue;
            }

            $before = $tokens[$i - 1] ?? null;
            $after = $tokens[$i + 1] ?? null;

            if ($before?->isSymbol(...self::COMPARISON) || $after?->isSymbol(...self::COMPARISON)) {
                return true;
            }
        }

        return false;
    }

    /** @param  list<SqlToken>  $tokens */
    private function usesDoubleQuotesForText(array $tokens, DatasetSchema $schema): bool
    {
        $aliases = $this->aliases($tokens);

        foreach ($tokens as $i => $token) {
            if ($token->type !== SqlToken::QUOTED || ! str_starts_with($token->raw, '"')) {
                continue;
            }

            $before = $tokens[$i - 1] ?? null;
            $after = $tokens[$i + 1] ?? null;

            $isName = $schema->isIdentifier($token->value)
                || in_array(mb_strtolower($token->value), $aliases, true)
                || $before?->isWord('AS')
                || $after?->isSymbol('.');

            if (! $isName && ($before?->isSymbol(...[...self::ORDERING, '(', ',']) || $before?->isWord('LIKE', 'GLOB', 'IN'))) {
                return true;
            }
        }

        return false;
    }

    /** @param  list<SqlToken>  $tokens */
    private function missesQuotes(array $tokens, ?string $rawError, DatasetSchema $schema): bool
    {
        if ($rawError === null || preg_match('/no such column: ([^\s.]+)$/i', trim($rawError), $match) !== 1) {
            return false;
        }

        $word = $match[1];

        if ($schema->containsText($word, ignoreCase: true)) {
            return true;
        }

        if (DatasetSchema::closest($word, $schema->columnNames()) !== null) {
            return false; // more likely a typo in a column name
        }

        foreach ($tokens as $i => $token) {
            $before = $tokens[$i - 1] ?? null;

            if ($token->type === SqlToken::WORD && $token->value === $word
                && ($before?->isSymbol(...self::ORDERING) || $before?->isWord('LIKE', 'GLOB'))) {
                return true;
            }
        }

        return false;
    }

    /**
     * A text compared with = / IN whose capitalisation differs from the data. When the compared
     * column is known, only its own values count ('Chispurra' exists in especies.nombre, but
     * criaturas.especie holds 'chispurra').
     *
     * @param  list<SqlToken>  $tokens
     */
    private function hasCaseMismatchedText(array $tokens, DatasetSchema $schema): bool
    {
        foreach ($tokens as $i => $token) {
            if ($token->type !== SqlToken::STRING || ! $this->isComparedByEquality($tokens, $i)) {
                continue;
            }

            $column = $this->comparedColumn($tokens, $i);
            $values = $column === null ? null : $schema->textValues($column);

            if ($values === null) {
                if (! $schema->containsText($token->value) && $schema->containsText($token->value, ignoreCase: true)) {
                    return true;
                }

                continue;
            }

            $lower = mb_strtolower($token->value);
            $hasExact = in_array($token->value, $values, true);
            $hasVariant = array_filter($values, fn (string $value) => $value !== $token->value && mb_strtolower($value) === $lower) !== [];

            if (! $hasExact && $hasVariant) {
                return true;
            }
        }

        return false;
    }

    /**
     * Column on the other side of `col = 'x'`, `'x' = col` or `col IN ('x', …)`, if it is a plain name.
     *
     * @param  list<SqlToken>  $tokens
     */
    private function comparedColumn(array $tokens, int $index): ?string
    {
        $before = $tokens[$index - 1] ?? null;
        $after = $tokens[$index + 1] ?? null;

        if ($before?->isSymbol(...self::COMPARISON)) {
            $candidate = $tokens[$index - 2] ?? null;
        } elseif ($after?->isSymbol(...self::COMPARISON)) {
            $candidate = $tokens[$index + 2] ?? null;
        } else {
            $candidate = null;
            for ($i = $index - 1; $i >= 1; $i--) {
                if ($tokens[$i]->isSymbol('(') && $tokens[$i - 1]->isWord('IN')) {
                    $candidate = $tokens[$i - 2] ?? null;
                    break;
                }
            }
        }

        return $candidate !== null && in_array($candidate->type, [SqlToken::WORD, SqlToken::QUOTED], true)
            ? $candidate->value
            : null;
    }

    /** @param  list<SqlToken>  $tokens */
    private function isComparedByEquality(array $tokens, int $index): bool
    {
        $before = $tokens[$index - 1] ?? null;
        $after = $tokens[$index + 1] ?? null;

        if ($before?->isSymbol(...self::COMPARISON) || $after?->isSymbol(...self::COMPARISON)) {
            return true;
        }

        // Inside an IN ( 'a', 'b' ) list.
        for ($i = $index - 1; $i >= 0; $i--) {
            $token = $tokens[$i];

            if ($token->type === SqlToken::STRING || $token->isSymbol(',')) {
                continue;
            }

            return $token->isSymbol('(') && ($tokens[$i - 1] ?? null)?->isWord('IN') === true;
        }

        return false;
    }

    /** @param  list<SqlToken>  $tokens */
    private function likeWithoutWildcard(array $tokens): bool
    {
        foreach ($tokens as $i => $token) {
            $pattern = $tokens[$i + 1] ?? null;

            if ($token->isWord('LIKE') && $pattern?->type === SqlToken::STRING
                && strpbrk($pattern->value, '%_') === false) {
                return true;
            }
        }

        return false;
    }

    /** @param  list<SqlToken>  $tokens */
    private function selectsStar(array $tokens): bool
    {
        foreach ($tokens as $i => $token) {
            $before = $tokens[$i - 1] ?? null;

            if ($token->isSymbol('*') && ($before === null || $before->isWord('SELECT', 'DISTINCT', 'ALL') || $before->isSymbol('.', ','))) {
                return true;
            }
        }

        return false;
    }

    /**
     * Lowercase names introduced with AS (column or table aliases).
     *
     * @param  list<SqlToken>  $tokens
     * @return list<string>
     */
    private function aliases(array $tokens): array
    {
        $aliases = [];

        foreach ($tokens as $i => $token) {
            $next = $tokens[$i + 1] ?? null;

            if ($token->isWord('AS') && $next !== null && in_array($next->type, [SqlToken::WORD, SqlToken::QUOTED], true)) {
                $aliases[] = mb_strtolower($next->value);
            }
        }

        return $aliases;
    }
}
