<?php

/**
 * Extra guards for the in-process fallback (SandboxRunner::MODE_IN_PROCESS).
 *
 * In a separate process a runaway query is simply killed. In-process nothing can interrupt SQLite
 * while it runs C code, and its memory is shared with the web application, so every query must be
 * bounded before it starts or from inside the PHP callbacks it calls:
 *
 *  - no recursion (authorizer, SQLite3::RECURSIVE), no compound SELECT and no multi-row VALUES;
 *  - at most IN_PROCESS_MAX_SCANS table scans/searches in the query plan (≈ 20^3 row combinations);
 *  - every function that can grow a string is replaced by a PHP version with a size cap, LIKE/GLOB
 *    run as linear PCRE patterns, and `||` is limited, so no value can get big;
 *  - one time budget for the whole attempt, checked between datasets and inside every PHP callback;
 *  - no hard_heap_limit (it is process-wide and can never be raised again), only soft_heap_limit.
 */

declare(strict_types=1);

namespace RefugioSandbox;

use RuntimeException;
use SQLite3;
use SQLite3Stmt;
use Throwable;

/** Time for one whole attempt (every dataset) when it runs in-process. */
const IN_PROCESS_BUDGET_SECONDS = 1.0;
/** SCAN/SEARCH steps allowed in the query plan: nested loops over tables of ~20 rows. */
const IN_PROCESS_MAX_SCANS = 3;
/** `||` operators allowed (in the SQL text and in the compiled program). */
const IN_PROCESS_MAX_CONCATS = 8;
/** Largest value replace(), hex(), quote(), concat(), concat_ws() and char() may return. */
const MAX_FUNCTION_RESULT_BYTES = 4096;
/** Largest LIKE/GLOB subject and pattern. */
const MAX_PATTERN_BYTES = 4096;
/** Largest group_concat() / string_agg() result. */
const MAX_AGGREGATE_BYTES = 8192;
/** Bound for functions whose cost is |X|·|Y| in SQLite (instr, replace, trim with a character set). */
const MAX_WORK_PRODUCT = 16_777_216;
/** PCRE backtracking cap while LIKE/GLOB patterns run. */
const PCRE_BACKTRACK_LIMIT = 100_000;
/** soft_heap_limit while in-process queries run (advisory: SQLite frees cache memory above it). */
const SOFT_HEAP_LIMIT_BYTES = 33_554_432;

/** The attempt used up its time budget: reported exactly like a process timeout. */
final class BudgetExceeded extends RuntimeException {}

/** An error raised by a guarded function with SQLite's own wording (reported as a syntax error). */
final class QueryError extends RuntimeException {}

/** Whether the engine is running inside the web process (set by execute()). */
function inProcess(?bool $set = null): bool
{
    static $inProcess = false;

    if ($set !== null) {
        $inProcess = $set;
    }

    return $inProcess;
}

/** Absolute deadline (microtime) of the in-process attempt, or null when there is none. */
function deadline(?float $set = null, bool $clear = false): ?float
{
    static $deadline = null;

    if ($clear) {
        $deadline = null;
    } elseif ($set !== null) {
        $deadline = $set;
    }

    return $deadline;
}

/** @throws BudgetExceeded */
function checkBudget(): void
{
    $deadline = deadline();

    if ($deadline !== null && microtime(true) > $deadline) {
        throw new BudgetExceeded('time budget exceeded');
    }
}

/**
 * Starts an in-process attempt. Returns what endInProcess() must restore.
 *
 * @return array{softHeapLimit: int, backtrackLimit: string|false}
 */
function beginInProcess(): array
{
    inProcess(true);
    deadline(microtime(true) + IN_PROCESS_BUDGET_SECONDS);

    $state = ['softHeapLimit' => 0, 'backtrackLimit' => ini_get('pcre.backtrack_limit')];

    try {
        $db = new SQLite3(':memory:');
        $state['softHeapLimit'] = (int) $db->querySingle('PRAGMA soft_heap_limit');
        $db->exec('PRAGMA soft_heap_limit='.SOFT_HEAP_LIMIT_BYTES);
        $db->close();
    } catch (Throwable) {
        // Advisory only.
    }

    ini_set('pcre.backtrack_limit', (string) PCRE_BACKTRACK_LIMIT);

    return $state;
}

/** @param  array{softHeapLimit: int, backtrackLimit: string|false}  $state */
function endInProcess(array $state): void
{
    inProcess(false);
    deadline(clear: true);

    if ($state['backtrackLimit'] !== false) {
        ini_set('pcre.backtrack_limit', $state['backtrackLimit']);
    }

    try {
        // Unlike hard_heap_limit, the soft limit can be lifted again for the host application.
        $db = new SQLite3(':memory:');
        $db->exec('PRAGMA soft_heap_limit='.max(0, $state['softHeapLimit']));
        $db->close();
    } catch (Throwable) {
        // Advisory only.
    }
}

/**
 * Checks on the SQL text: a clear message for RECURSIVE (the authorizer is what really blocks
 * recursion) and a limit on `||`, the one string-growing operator that is not a function.
 *
 * @return array{0: string, 1: string}|null
 */
function inProcessPrecheck(string $sql): ?array
{
    $code = sqlCode($sql);

    if (preg_match('/\bRECURSIVE\b/i', $code) === 1) {
        return ['forbidden', RECURSION_MESSAGE];
    }

    if (substr_count($code, '||') > IN_PROCESS_MAX_CONCATS) {
        return ['too_large', CONCAT_MESSAGE];
    }

    return null;
}

const RECURSION_MESSAGE = 'Las consultas recursivas no están disponibles en este servidor.';
const CONCAT_MESSAGE = 'La consulta encadena demasiados textos (||) para este servidor.';
const SCANS_MESSAGE = 'La consulta combina demasiadas tablas para este servidor.';
const COMPOUND_MESSAGE = 'UNION, INTERSECT, EXCEPT y VALUES no están disponibles en este servidor.';

/**
 * Inspects the compiled statement (the authorizer has already accepted it): the query plan bounds
 * how many rows it can combine, the bytecode how many concatenations it really performs (CTEs and
 * subqueries are inlined, so `s || s` over a CTE of `s || s` counts twice).
 *
 * @return array{0: string, 1: string}|null
 */
function inProcessPlanCheck(SQLite3 $db, string $sql): ?array
{
    $scans = 0;

    foreach (explainRows($db, 'EXPLAIN QUERY PLAN '.$sql) as $row) {
        $detail = strtoupper((string) ($row['detail'] ?? ''));

        if (str_contains($detail, 'RECURSIVE')) {
            return ['forbidden', RECURSION_MESSAGE];
        }

        // A single "SCAN CONSTANT ROW" (SELECT without FROM) is one row; several constant rows are not.
        if (preg_match('/\b(COMPOUND|UNION|INTERSECT|EXCEPT)\b|CONSTANT ROWS|VALUES CLAUSE/', $detail) === 1) {
            return ['forbidden', COMPOUND_MESSAGE];
        }

        if (preg_match('/^(SCAN|SEARCH)\b/', $detail) === 1 && ++$scans > IN_PROCESS_MAX_SCANS) {
            return ['too_large', SCANS_MESSAGE];
        }
    }

    $concats = 0;

    foreach (explainRows($db, 'EXPLAIN '.$sql) as $row) {
        if (($row['opcode'] ?? '') === 'Concat' && ++$concats > IN_PROCESS_MAX_CONCATS) {
            return ['too_large', CONCAT_MESSAGE];
        }
    }

    return null;
}

/**
 * EXPLAIN output never runs the query (nor any PHP callback).
 *
 * @return list<array<string, mixed>>
 */
function explainRows(SQLite3 $db, string $sql): array
{
    $rows = [];
    $result = $db->query($sql);

    if ($result === false) {
        return [];
    }

    while (($row = $result->fetchArray(SQLITE3_ASSOC)) !== false) {
        $rows[] = $row;
    }
    $result->finalize();

    return $rows;
}

/**
 * Replaces every built-in that can grow a value or cost |X|·|Y| with a bounded PHP version. Results
 * are computed by the real built-in (on a separate, clean connection) once the bounds are checked,
 * so the semantics stay SQLite's own; LIKE and GLOB are matched in PHP.
 */
function registerGuardedFunctions(SQLite3 $db): void
{
    $flags = SQLITE3_DETERMINISTIC;

    $db->createFunction('replace', function (mixed $x, mixed $y, mixed $z): mixed {
        checkBudget();
        $lx = textLength($x);
        $ly = textLength($y);
        if ($lx * max(1, $ly) > MAX_WORK_PRODUCT) {
            throw new ResultTooLarge;
        }
        $occurrences = $ly === 0 ? 0 : (is_string($x) && is_string($y) ? substr_count($x, $y) : intdiv($lx, $ly));
        capResult($lx + $occurrences * max(0, textLength($z) - $ly));

        return builtin('replace', [$x, $y, $z]);
    }, 3, $flags);

    $db->createFunction('hex', function (mixed $x): mixed {
        checkBudget();
        capResult(2 * textLength($x));

        return builtin('hex', [$x]);
    }, 1, $flags);

    $db->createFunction('quote', function (mixed $x): mixed {
        checkBudget();
        capResult(2 * textLength($x) + 3);

        return builtin('quote', [$x]);
    }, 1, $flags);

    $db->createFunction('concat', function (mixed ...$args): mixed {
        checkBudget();
        capResult(array_sum(array_map(textLength(...), $args)));

        return builtin('concat', $args);
    }, -1, $flags);

    $db->createFunction('concat_ws', function (mixed ...$args): mixed {
        checkBudget();
        $separator = textLength($args[0] ?? null);
        capResult(array_sum(array_map(textLength(...), $args)) + $separator * max(0, count($args) - 2));

        return builtin('concat_ws', $args);
    }, -1, $flags);

    $db->createFunction('char', function (mixed ...$args): mixed {
        checkBudget();
        capResult(4 * count($args));

        return builtin('char', $args);
    }, -1, $flags);

    $db->createFunction('instr', function (mixed $x, mixed $y): mixed {
        checkBudget();
        capWork($x, $y);

        return builtin('instr', [$x, $y]);
    }, 2, $flags);

    foreach (['trim', 'ltrim', 'rtrim'] as $trim) {
        $db->createFunction($trim, function (mixed $x, mixed $y) use ($trim): mixed {
            checkBudget();
            capWork($x, $y);

            return builtin($trim, [$x, $y]);
        }, 2, $flags);
    }

    $db->createFunction('like', fn (mixed $pattern, mixed $subject): ?int => patternMatch('like', $pattern, $subject), 2, $flags);
    $db->createFunction('like', fn (mixed $pattern, mixed $subject, mixed $escape): ?int => patternMatch('like', $pattern, $subject, $escape, true), 3, $flags);
    $db->createFunction('glob', fn (mixed $pattern, mixed $subject): ?int => patternMatch('glob', $pattern, $subject), 2, $flags);

    $final = fn (?array $context): ?string => $context === null ? null : $context['text'];
    $db->createAggregate('group_concat', fn (?array $context, int $row, mixed $value): ?array => concatStep($context, $value, ','), $final, 1);
    $db->createAggregate('group_concat', fn (?array $context, int $row, mixed $value, mixed $separator): ?array => concatStep($context, $value, text($separator) ?? ''), $final, 2);
    $db->createAggregate('string_agg', fn (?array $context, int $row, mixed $value, mixed $separator): ?array => concatStep($context, $value, text($separator) ?? ''), $final, 2);
}

/**
 * group_concat()/string_agg() step: NULL values are skipped, the separator goes before every value
 * but the first, and no values at all give NULL.
 *
 * @param  array{text: string}|null  $context
 * @return array{text: string}|null
 */
function concatStep(?array $context, mixed $value, string $separator): ?array
{
    checkBudget();

    if ($value === null) {
        return $context;
    }

    $text = $context === null ? '' : $context['text'].$separator;
    $text .= text($value);

    if (strlen($text) > MAX_AGGREGATE_BYTES) {
        throw new ResultTooLarge;
    }

    return ['text' => $text];
}

/** @throws ResultTooLarge */
function capResult(int $bytes): void
{
    if ($bytes > MAX_FUNCTION_RESULT_BYTES) {
        throw new ResultTooLarge;
    }
}

/** @throws ResultTooLarge */
function capWork(mixed $x, mixed $y): void
{
    if (textLength($x) * textLength($y) > MAX_WORK_PRODUCT) {
        throw new ResultTooLarge;
    }
}

/** Upper bound of a value's length as text (a REAL never needs more than 32 characters). */
function textLength(mixed $value): int
{
    return match (true) {
        $value === null => 0,
        is_float($value) => 32,
        default => strlen((string) $value),
    };
}

/** A value as SQLite would turn it into text (REAL formatting is SQLite's own). */
function text(mixed $value): ?string
{
    return match (true) {
        $value === null => null,
        is_float($value) => (string) builtinQuery('SELECT CAST(?1 AS TEXT)', [$value]),
        default => (string) $value,
    };
}

/**
 * Runs a built-in function on a separate connection without overrides or user data.
 *
 * @param  list<mixed>  $args
 */
function builtin(string $function, array $args): mixed
{
    $placeholders = implode(', ', array_map(fn (int $i) => '?'.($i + 1), array_keys($args)));

    return builtinQuery("SELECT {$function}({$placeholders})", $args);
}

/** @param  list<mixed>  $args */
function builtinQuery(string $sql, array $args): mixed
{
    /** @var array<string, SQLite3Stmt> $statements */
    static $statements = [];
    static $db = null;

    try {
        if ($db === null) {
            $db = new SQLite3(':memory:');
            $db->enableExceptions(true);
        }

        $statement = $statements[$sql] ??= $db->prepare($sql);
        $statement->reset();
        $statement->clear();

        foreach (array_values($args) as $index => $arg) {
            $statement->bindValue($index + 1, $arg, sqliteType($arg));
        }

        $result = $statement->execute();
        $row = $result->fetchArray(SQLITE3_NUM);
        $result->finalize();

        return $row === false ? null : $row[0];
    } catch (Throwable) {
        throw new QueryError($db instanceof SQLite3 ? $db->lastErrorMsg() : 'function failed');
    }
}

function sqliteType(mixed $value): int
{
    return match (true) {
        $value === null => SQLITE3_NULL,
        is_int($value) => SQLITE3_INTEGER,
        is_float($value) => SQLITE3_FLOAT,
        is_string($value) && ! mb_check_encoding($value, 'UTF-8') => SQLITE3_BLOB,
        default => SQLITE3_TEXT,
    };
}

/**
 * LIKE / GLOB with SQLite's semantics, matched by a PCRE pattern that never backtracks across
 * wildcards (see patternRegex()).
 *
 * LIKE: `%` any run, `_` one character, optional single-character ESCAPE, case-insensitive for
 * ASCII letters only. GLOB: `*`, `?`, `[...]` sets (`^` negates, `a-z` ranges), case-sensitive.
 */
function patternMatch(string $kind, mixed $pattern, mixed $subject, mixed $escape = null, bool $hasEscape = false): ?int
{
    checkBudget();

    if ($pattern === null || $subject === null || ($hasEscape && $escape === null)) {
        return null;
    }

    $escapeChar = null;
    if ($hasEscape) {
        $escapeChar = (string) text($escape);
        if (mb_strlen($escapeChar, 'UTF-8') !== 1) {
            throw new QueryError('ESCAPE expression must be a single character');
        }
    }

    $patternText = (string) text($pattern);
    $subjectText = (string) text($subject);

    if (strlen($patternText) > MAX_PATTERN_BYTES || strlen($subjectText) > MAX_PATTERN_BYTES) {
        throw new ResultTooLarge;
    }

    $utf8 = mb_check_encoding($patternText, 'UTF-8') && mb_check_encoding($subjectText, 'UTF-8')
        && ($escapeChar === null || mb_check_encoding($escapeChar, 'UTF-8'));

    $regex = patternRegex($kind, $patternText, $escapeChar, $utf8);

    if ($regex === null) {
        return 0;
    }

    $matched = preg_match($regex, $kind === 'like' ? strtolower($subjectText) : $subjectText);

    if ($matched === false) {
        throw new ResultTooLarge('pattern too complex');
    }

    return $matched;
}

/**
 * Compiles a LIKE/GLOB pattern. The pattern is split at its "any run" wildcards into fixed-length
 * segments; the first is anchored at the start, the last at the end, and every middle one is
 * matched at its earliest position inside an atomic group. For fixed-length segments the earliest
 * position is always a valid choice, so the match is linear instead of exponential.
 *
 * Returns null for patterns that can never match (dangling escape, unterminated GLOB set).
 */
function patternRegex(string $kind, string $pattern, ?string $escape, bool $utf8): ?string
{
    /** @var array<string, string|null> $cache */
    static $cache = [];

    $key = $kind."\0".($escape ?? '')."\0".($utf8 ? 'u' : 'b')."\0".$pattern;
    if (array_key_exists($key, $cache)) {
        return $cache[$key];
    }

    $chars = $utf8 ? mb_str_split($pattern, 1, 'UTF-8') : str_split($pattern);
    $segments = [''];
    $count = count($chars);

    for ($i = 0; $i < $count; $i++) {
        $char = $chars[$i];

        if ($kind === 'like') {
            if ($escape !== null && $char === $escape) {
                if (++$i >= $count) {
                    return $cache[$key] = null;
                }
                $segments[array_key_last($segments)] .= regexLiteral(strtolower($chars[$i]), $utf8);
            } elseif ($char === '%') {
                $segments[] = '';
            } elseif ($char === '_') {
                $segments[array_key_last($segments)] .= '.';
            } else {
                $segments[array_key_last($segments)] .= regexLiteral(strtolower($char), $utf8);
            }

            continue;
        }

        if ($char === '*') {
            $segments[] = '';
        } elseif ($char === '?') {
            $segments[array_key_last($segments)] .= '.';
        } elseif ($char === '[') {
            $set = globSet($chars, $i, $utf8);
            if ($set === null) {
                return $cache[$key] = null;
            }
            [$atom, $i] = $set;
            $segments[array_key_last($segments)] .= $atom;
        } else {
            $segments[array_key_last($segments)] .= regexLiteral($char, $utf8);
        }
    }

    $last = count($segments) - 1;
    if ($last === 0) {
        $body = $segments[0].'\z';
    } else {
        $body = $segments[0];
        for ($s = 1; $s < $last; $s++) {
            if ($segments[$s] !== '') {
                $body .= '(?>.*?'.$segments[$s].')';
            }
        }
        $body .= '.*'.$segments[$last].'\z';
    }

    if (count($cache) > 256) {
        $cache = [];
    }

    return $cache[$key] = '~\A'.$body.'~s'.($utf8 ? 'u' : '');
}

/**
 * Parses a GLOB set starting at $chars[$start] === '[' like SQLite's patternCompare(): `^` right
 * after `[` negates, `]` right after `[` or `[^` is literal, `x-y` is a range when there is a
 * previous character and the `-` is not last. Returns [regex atom, index of the closing `]`].
 *
 * @param  list<string>  $chars
 * @return array{0: string, 1: int}|null
 */
function globSet(array $chars, int $start, bool $utf8): ?array
{
    $count = count($chars);
    $i = $start + 1;
    $invert = false;
    $items = '';
    $codepoint = fn (string $c): int => $utf8 ? (int) mb_ord($c, 'UTF-8') : ord($c);

    if (($chars[$i] ?? null) === '^') {
        $invert = true;
        $i++;
    }

    if (($chars[$i] ?? null) === ']') {
        $items .= sprintf('\x{%X}', $codepoint(']'));
        $i++;
    }

    $prior = null;
    for (; $i < $count && $chars[$i] !== ']'; $i++) {
        $next = $chars[$i + 1] ?? null;

        if ($chars[$i] === '-' && $prior !== null && $next !== null && $next !== ']') {
            $high = $codepoint($next);
            if ($prior <= $high) {
                $items .= sprintf('\x{%X}-\x{%X}', $prior, $high);
            }
            $prior = null;
            $i++;

            continue;
        }

        $prior = $codepoint($chars[$i]);
        $items .= sprintf('\x{%X}', $prior);
    }

    if ($i >= $count) {
        return null;
    }

    $atom = match (true) {
        $items !== '' => '['.($invert ? '^' : '').$items.']',
        $invert => '.',
        default => '(?!)',
    };

    return [$atom, $i];
}

function regexLiteral(string $char, bool $utf8): string
{
    return $utf8 && strlen($char) > 1
        ? sprintf('\x{%X}', mb_ord($char, 'UTF-8'))
        : preg_quote($char, '~');
}
