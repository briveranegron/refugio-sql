<?php

/**
 * Refugio SQL sandbox engine (plain PHP, only ext/sqlite3).
 *
 * Used by sandbox/run.php in a separate process (preferred), or loaded in-process by
 * SandboxRunner as a fallback on hosts where no CLI PHP can be started; in-process every attempt
 * also goes through the guards in in_process.php.
 *
 * errorCode is one of: syntax, forbidden, multi_statement, not_read_only, too_large, setup.
 */

declare(strict_types=1);

namespace RefugioSandbox;

use RuntimeException;
use SQLite3;
use SQLite3Result;
use Throwable;

const MAX_SQL_BYTES = 10240;
const MAX_ROWS = 500;
const MAX_OUTPUT_BYTES = 2_097_152;
/** Budget of one dataset's result while it is read into PHP arrays (cells + column names). */
const MAX_DATASET_BYTES = 524_288;
/** Per-cell bookkeeping cost added to the budget (PHP zvals are much bigger than the raw value). */
const CELL_OVERHEAD_BYTES = 16;
/** Well below the process memory_limit (128M) so SQLite fails cleanly before PHP does. */
const HEAP_LIMIT_BYTES = 33_554_432;

const SQLITE_NOMEM = 7;
const SQLITE_TOOBIG = 18;
const SQLITE_AUTH = 23;

const READ_ONLY_PRAGMAS = [
    'table_info', 'table_xinfo', 'index_list', 'index_info', 'index_xinfo', 'foreign_key_list',
];

/** Internal tables SQLite itself writes while running DDL or AUTOINCREMENT inserts (state mode). */
const INTERNAL_WRITABLE_TABLES = ['sqlite_master', 'sqlite_schema', 'sqlite_temp_master', 'sqlite_temp_schema', 'sqlite_sequence'];

/** Readable system tables (besides the dataset's own tables and the read-only pragma functions). */
const READABLE_SYSTEM_TABLES = ['sqlite_master', 'sqlite_schema', 'sqlite_temp_master', 'sqlite_temp_schema'];

const FUNCTION_WHITELIST = [
    // scalar
    'abs', 'coalesce', 'ifnull', 'nullif', 'iif', 'if', 'typeof', 'like', 'glob', 'likely', 'unlikely',
    'max', 'min', 'round', 'sign', 'concat', 'concat_ws',
    // text
    'length', 'lower', 'upper', 'substr', 'substring', 'trim', 'ltrim', 'rtrim', 'replace', 'instr',
    'unicode', 'char', 'hex', 'quote',
    // date & time
    'date', 'time', 'datetime', 'strftime', 'julianday', 'unixepoch',
    // aggregate
    'count', 'sum', 'total', 'avg', 'group_concat', 'string_agg',
    // window
    'row_number', 'rank', 'dense_rank', 'percent_rank', 'cume_dist', 'ntile',
    'lag', 'lead', 'first_value', 'last_value', 'nth_value',
];

/** Thrown when a result outgrows MAX_DATASET_BYTES while it is being read (or a guarded function's cap). */
final class ResultTooLarge extends RuntimeException {}

require_once __DIR__.'/in_process.php';

/** Dataset run first in-process, so the time budget is measured on the data the player can see. */
const VISIBLE_DATASET = 'visible';

/**
 * Runs one payload and returns the output document. In-process, an attempt that uses up its time
 * budget returns {"timedOut": true} instead, exactly like a killed process.
 *
 * @param  array<string, mixed>  $input
 * @return array<string, mixed>
 */
function execute(array $input, bool $inProcess = false): array
{
    if (! isset($input['sql'], $input['datasets']) || ! is_array($input['datasets'])) {
        return ['error' => 'invalid input'];
    }

    $mode = ($input['mode'] ?? 'result') === 'state' ? 'state' : 'result';
    $sql = (string) $input['sql'];
    $maxRows = max(1, min(MAX_ROWS, (int) ($input['maxRows'] ?? MAX_ROWS)));
    $stateTables = array_values(array_filter((array) ($input['stateTables'] ?? []), 'is_string'));

    $precheck = precheck($sql, $mode);
    if ($precheck === null && $inProcess) {
        $precheck = $mode === 'state'
            ? ['forbidden', 'Este servidor solo admite consultas de lectura.']
            : inProcessPrecheck($sql);
    }

    $datasets = array_values(array_filter($input['datasets'], 'is_array'));
    $order = array_keys($datasets);
    if ($inProcess) {
        usort($order, fn (int $a, int $b) => (($datasets[$b]['id'] ?? '') === VISIBLE_DATASET) <=> (($datasets[$a]['id'] ?? '') === VISIBLE_DATASET) ?: $a <=> $b);
    }

    $state = $inProcess ? beginInProcess() : null;
    $results = [];

    try {
        foreach ($order as $position => $index) {
            $dataset = $datasets[$index];
            $id = (string) ($dataset['id'] ?? VISIBLE_DATASET);

            if ($precheck !== null) {
                $results[$index] = failure($id, $precheck[0], $precheck[1]);

                continue;
            }

            // The visible dataset always runs; a slow attempt then stops before the hidden ones,
            // with the same answer as a timeout (no timing oracle on hidden data).
            if ($inProcess && $position > 0) {
                checkBudget();
            }

            $results[$index] = runDataset($id, (string) ($dataset['setup_sql'] ?? ''), $sql, $mode, $maxRows, $stateTables, $inProcess);
        }
    } catch (BudgetExceeded) {
        return ['timedOut' => true, 'datasets' => []];
    } finally {
        if ($state !== null) {
            endInProcess($state);
        }
    }

    ksort($results);
    $results = array_values($results);

    $output = json_encode(['datasets' => $results], JSON_INVALID_UTF8_SUBSTITUTE | JSON_PRESERVE_ZERO_FRACTION);

    if ($output === false || strlen($output) > MAX_OUTPUT_BYTES) {
        $results = array_map(
            fn (array $r) => failure($r['id'], 'too_large', 'El resultado es demasiado grande.'),
            $results,
        );
    }

    return ['datasets' => $results];
}

/**
 * SQL without comments, with string literals emptied ('') and quoted identifiers emptied (""), so
 * words and operators inside text or names are ignored.
 */
function sqlCode(string $sql): string
{
    return scanSql($sql, true);
}

/** SQL without comments (string literals and quoted identifiers are kept as they are). */
function stripComments(string $sql): string
{
    return scanSql($sql, false);
}

/**
 * One pass with SQLite's tokenizer rules: a quote opens a literal or identifier that runs to its
 * closing quote (doubled quotes are escapes), so `--` or `/*` inside text is not a comment and a
 * quote inside a comment opens nothing. Comments become one space.
 */
function scanSql(string $sql, bool $blankQuoted): string
{
    $out = '';
    $length = strlen($sql);
    $start = 0;

    for ($i = 0; $i < $length; $i++) {
        $char = $sql[$i];
        $next = $sql[$i + 1] ?? '';

        if (($char === '-' && $next === '-') || ($char === '/' && $next === '*')) {
            $out .= substr($sql, $start, $i - $start).' ';
            if ($char === '-') {
                $end = strpos($sql, "\n", $i);
                $i = $end === false ? $length : $end - 1;
            } else {
                $end = strpos($sql, '*/', $i + 2);
                $i = $end === false ? $length : $end + 1;
            }
            $start = $i + 1;

            continue;
        }

        if ($char === "'" || $char === '"' || $char === '`' || $char === '[') {
            $close = skipQuoted($sql, $i, $char === '[' ? ']' : $char);
            if ($blankQuoted) {
                $out .= substr($sql, $start, $i - $start).($char === "'" ? "''" : '""');
                $start = $close + 1;
            }
            $i = $close;
        }
    }

    return $out.substr($sql, min($start, $length));
}

/**
 * Checks that do not need a database. Returns [errorCode, message] or null.
 *
 * @return array{0: string, 1: string}|null
 */
function precheck(string $sql, string $mode): ?array
{
    if (strlen($sql) > MAX_SQL_BYTES) {
        return ['too_large', 'La consulta supera el límite de 10 KB.'];
    }

    if (trim(stripComments($sql), " \t\n\r\0\x0B;") === '') {
        return ['syntax', 'empty query'];
    }

    if ($mode === 'result' && statementCount($sql) > 1) {
        return ['multi_statement', 'only one statement is allowed'];
    }

    // The authorizer never sees EXPLAIN: refuse it here.
    if (preg_match('/^\s*EXPLAIN\b/i', stripComments($sql)) === 1) {
        return ['forbidden', 'EXPLAIN is not authorized'];
    }

    return null;
}

/**
 * Counts statements separated by ';', ignoring strings, quoted identifiers and comments.
 * Empty statements (e.g. a trailing ';') are not counted.
 */
function statementCount(string $sql): int
{
    $count = 0;
    $hasContent = false;
    $length = strlen($sql);

    for ($i = 0; $i < $length; $i++) {
        $char = $sql[$i];
        $next = $sql[$i + 1] ?? '';

        if ($char === '-' && $next === '-') {
            $end = strpos($sql, "\n", $i);
            $i = $end === false ? $length : $end;

            continue;
        }

        if ($char === '/' && $next === '*') {
            $end = strpos($sql, '*/', $i + 2);
            $i = $end === false ? $length : $end + 1;

            continue;
        }

        if ($char === "'" || $char === '"' || $char === '`' || $char === '[') {
            $close = $char === '[' ? ']' : $char;
            $hasContent = true;
            $i = skipQuoted($sql, $i, $close);

            continue;
        }

        if ($char === ';') {
            if ($hasContent) {
                $count++;
            }
            $hasContent = false;

            continue;
        }

        if (! ctype_space($char)) {
            $hasContent = true;
        }
    }

    return $hasContent ? $count + 1 : $count;
}

/** Returns the index of the closing quote (doubled quotes are escapes). */
function skipQuoted(string $sql, int $start, string $close): int
{
    $length = strlen($sql);

    for ($i = $start + 1; $i < $length; $i++) {
        if ($sql[$i] !== $close) {
            continue;
        }
        if ($close !== ']' && ($sql[$i + 1] ?? '') === $close) {
            $i++;

            continue;
        }

        return $i;
    }

    return $length;
}

function startsWithWriteKeyword(string $sql): bool
{
    return preg_match(
        '/^\s*(INSERT|UPDATE|DELETE|REPLACE|DROP|CREATE|ALTER|REINDEX)\b/i',
        stripComments($sql),
    ) === 1;
}

/**
 * @param  list<string>  $stateTables
 * @return array<string, mixed>
 */
function runDataset(string $id, string $setupSql, string $sql, string $mode, int $maxRows, array $stateTables, bool $inProcess = false): array
{
    try {
        $db = new SQLite3(':memory:');
        $db->enableExceptions(true);
        // hard_heap_limit is process-wide and can only be lowered: never in the web process.
        $db->exec(($inProcess ? '' : 'PRAGMA hard_heap_limit='.HEAP_LIMIT_BYTES.'; ').'PRAGMA temp_store=MEMORY; PRAGMA trusted_schema=OFF;');
        $db->exec($setupSql);
        $db->exec('PRAGMA foreign_keys=ON;');
        readableTables(schemaObjectNames($db));
    } catch (Throwable $e) {
        return failure($id, 'setup', isset($db) ? $db->lastErrorMsg() : $e->getMessage());
    }

    if ($inProcess) {
        registerGuardedFunctions($db);
    }

    lastDenial(clear: true);
    $db->setAuthorizer(__NAMESPACE__.'\authorize');

    try {
        return $mode === 'result'
            ? runResult($db, $id, $sql, $maxRows)
            : runState($db, $id, $sql, $maxRows, $stateTables);
    } catch (BudgetExceeded $e) {
        throw $e;
    } catch (ResultTooLarge) {
        return failure($id, 'too_large', 'El resultado es demasiado grande.');
    } catch (QueryError $e) {
        return failure($id, 'syntax', $e->getMessage());
    } catch (Throwable) {
        return sqliteFailure($db, $id);
    } finally {
        $db->close();
    }
}

/** What the authorizer last refused for a reason worth its own message ('recursive'), if anything. */
function lastDenial(?string $set = null, bool $clear = false): ?string
{
    static $denial = null;

    if ($clear) {
        $denial = null;
    } elseif ($set !== null) {
        $denial = $set;
    }

    return $denial;
}

/** @return list<string> lower-cased names of the tables and views created by the setup SQL */
function schemaObjectNames(SQLite3 $db): array
{
    $names = [];
    $result = $db->query("SELECT name FROM sqlite_schema WHERE type IN ('table', 'view')");

    while ($result !== false && ($row = $result->fetchArray(SQLITE3_NUM)) !== false) {
        $names[] = strtolower((string) $row[0]);
    }

    return $names;
}

/**
 * Tables the query may read. Table-valued functions (json_each, dbstat, generate_series, …) are reported
 * to the authorizer as table reads, not as functions, so reads are whitelisted by table name.
 *
 * @param  list<string>|null  $replace  new set (one per dataset)
 * @return array<string, true>
 */
function readableTables(?array $replace = null, ?string $add = null): array
{
    static $tables = [];

    if ($replace !== null) {
        $tables = array_fill_keys([...READABLE_SYSTEM_TABLES, ...$replace], true);
        foreach (READ_ONLY_PRAGMAS as $pragma) {
            $tables['pragma_'.$pragma] = true;
        }
    }

    if ($add !== null) {
        $tables[strtolower($add)] = true;
    }

    return $tables;
}

/** @return array<string, mixed> */
function runResult(SQLite3 $db, string $id, string $sql, int $maxRows): array
{
    try {
        $statement = $db->prepare($sql);
    } catch (Throwable) {
        $statement = false;
    }

    if ($statement === false) {
        if (lastDenial() === 'recursive') {
            return failure($id, 'forbidden', RECURSION_MESSAGE);
        }

        $failure = sqliteFailure($db, $id);

        // e.g. DROP TABLE is denied by the authorizer (it touches sqlite_schema): report it as a write.
        return $failure['errorCode'] === 'forbidden' && startsWithWriteKeyword($sql)
            ? failure($id, 'not_read_only', 'the query modifies data')
            : $failure;
    }

    if (! $statement->readOnly()) {
        $statement->close();

        return failure($id, 'not_read_only', 'the query modifies data');
    }

    if (inProcess() && ($limit = inProcessPlanCheck($db, $sql)) !== null) {
        $statement->close();

        return failure($id, $limit[0], $limit[1]);
    }

    // ext/sqlite3 steps once in execute() and resets, so the first row is computed twice. That is
    // its only API (there is no "step without reset"); every bound above already allows for it.
    $result = $statement->execute();

    if ($result === false) {
        return sqliteFailure($db, $id);
    }

    $table = readResult($result, $maxRows);
    $statement->close();

    return ['id' => $id, 'ok' => true, 'error' => null, 'errorCode' => null, ...$table];
}

/**
 * @param  list<string>  $stateTables
 * @return array<string, mixed>
 */
function runState(SQLite3 $db, string $id, string $sql, int $maxRows, array $stateTables): array
{
    $db->exec($sql);

    $tables = [];
    foreach ($stateTables as $table) {
        $quoted = '"'.str_replace('"', '""', $table).'"';
        $result = $db->query("SELECT * FROM {$quoted} ORDER BY rowid");
        $tables[$table] = $result === false ? null : readResult($result, $maxRows);
    }

    return [
        'id' => $id, 'ok' => true, 'error' => null, 'errorCode' => null,
        'columns' => [], 'rows' => [], 'truncated' => false, 'tables' => $tables,
    ];
}

/**
 * Reads at most $maxRows rows, keeping count of the bytes held in memory: a few huge cells must not
 * exhaust PHP's memory_limit before the output limit is ever checked.
 *
 * @return array{columns: list<string>, rows: list<list<string|int|float|null>>, truncated: bool}
 *
 * @throws ResultTooLarge
 */
function readResult(SQLite3Result $result, int $maxRows): array
{
    $columns = [];
    $bytes = 0;
    for ($i = 0, $n = $result->numColumns(); $i < $n; $i++) {
        $columns[] = $name = (string) $result->columnName($i);
        $bytes += strlen($name) + CELL_OVERHEAD_BYTES;
    }

    $rows = [];
    $truncated = false;

    try {
        while (($row = $result->fetchArray(SQLITE3_NUM)) !== false) {
            if (count($rows) >= $maxRows) {
                $truncated = true;
                break;
            }

            $cells = [];
            foreach ($row as $index => $value) {
                $cell = normalizeValue($value, $result->columnType($index));
                $bytes += (is_string($cell) ? strlen($cell) : 8) + CELL_OVERHEAD_BYTES;
                $cells[] = $cell;
            }
            unset($row);

            if ($bytes > MAX_DATASET_BYTES) {
                throw new ResultTooLarge;
            }

            $rows[] = $cells;
        }
    } finally {
        $result->finalize();
    }

    return ['columns' => $columns, 'rows' => $rows, 'truncated' => $truncated];
}

function normalizeValue(mixed $value, int|false $type): string|int|float|null
{
    if ($value === null) {
        return null;
    }

    if ($type === SQLITE3_BLOB) {
        return "x'".strtoupper(bin2hex((string) $value))."'";
    }

    if (is_float($value)) {
        if (is_nan($value)) {
            return null;
        }
        if (is_infinite($value)) {
            return $value > 0 ? 'Inf' : '-Inf';
        }

        // Canonical: no negative zero; JSON uses the shortest round-trip form (serialize_precision=-1).
        return $value == 0.0 ? 0.0 : $value;
    }

    return is_int($value) ? $value : (string) $value;
}

/** @return array<string, mixed> */
function sqliteFailure(SQLite3 $db, string $id): array
{
    $code = $db->lastErrorCode();
    $message = $db->lastErrorMsg();

    $errorCode = match (true) {
        $code === SQLITE_AUTH,
        str_contains($message, 'not authorized'),
        str_contains($message, 'authorization denied'),
        str_contains($message, 'may not be modified') => 'forbidden',
        $code === SQLITE_NOMEM, $code === SQLITE_TOOBIG => 'too_large',
        default => 'syntax',
    };

    return failure($id, $errorCode, $message);
}

/** @return array<string, mixed> */
function failure(string $id, string $errorCode, string $message): array
{
    return [
        'id' => $id, 'ok' => false, 'error' => $message, 'errorCode' => $errorCode,
        'columns' => [], 'rows' => [], 'truncated' => false,
    ];
}

function authorize(int $action, ?string $first = null, ?string $second = null): int
{
    $name = strtolower((string) $first);

    return match ($action) {
        SQLite3::ATTACH, SQLite3::DETACH, SQLite3::CREATE_VTABLE, SQLite3::DROP_VTABLE => SQLite3::DENY,
        // Reported for every self-referencing CTE, with or without the RECURSIVE keyword: nothing
        // could stop an endless one in-process.
        SQLite3::RECURSIVE => inProcess() ? denyAs('recursive') : SQLite3::OK,
        SQLite3::PRAGMA => in_array($name, READ_ONLY_PRAGMAS, true)
            ? SQLite3::OK
            : SQLite3::DENY,
        SQLite3::FUNCTION => in_array(strtolower((string) $second), FUNCTION_WHITELIST, true)
            ? SQLite3::OK
            : SQLite3::DENY,
        SQLite3::READ => authorizeRead($name, (string) $second),
        // State mode: tables and views created by the attempt become readable.
        SQLite3::CREATE_TABLE, SQLite3::CREATE_TEMP_TABLE, SQLite3::CREATE_VIEW, SQLite3::CREATE_TEMP_VIEW => str_starts_with($name, 'sqlite_')
            ? SQLite3::DENY
            : authorizeCreated($name),
        // SQLite runs DDL as writes on sqlite_schema; direct edits are still blocked by
        // sqlite3.defensive and the PRAGMA writable_schema denial.
        SQLite3::INSERT, SQLite3::UPDATE, SQLite3::DELETE => ! str_starts_with($name, 'sqlite_') || in_array($name, INTERNAL_WRITABLE_TABLES, true)
            ? SQLite3::OK
            : SQLite3::DENY,
        SQLite3::DROP_TABLE => str_starts_with($name, 'sqlite_') ? SQLite3::DENY : SQLite3::OK,
        default => SQLite3::OK,
    };
}

/**
 * Table-valued functions (json_each, dbstat, generate_series, …) reach the authorizer as table reads,
 * not as functions. Column reads must name a dataset table; a read without columns (count(*), CTEs,
 * subqueries) only has to avoid the table-valued functions.
 */
function authorizeRead(string $table, string $column): int
{
    if (isset(readableTables()[$table])) {
        return SQLite3::OK;
    }

    return $column === '' && ! isTableValuedFunction($table) ? SQLite3::OK : SQLite3::DENY;
}

function isTableValuedFunction(string $name): bool
{
    static $modules = null;
    $modules ??= virtualTableModules();

    return isset($modules[$name])
        || preg_match('/^(json|jsonb|pragma|sqlite)_|^(dbstat|generate_series|fsdir|zipfile|sqlar|carray|completion|csv|series|stmt|fts\d\w*)$/', $name) === 1;
}

/** @return array<string, true> virtual table modules compiled into this SQLite build */
function virtualTableModules(): array
{
    $modules = [];

    try {
        $db = new SQLite3(':memory:');
        $result = $db->query('SELECT name FROM pragma_module_list');
        while ($result !== false && ($row = $result->fetchArray(SQLITE3_NUM)) !== false) {
            $modules[strtolower((string) $row[0])] = true;
        }
        $db->close();
    } catch (Throwable) {
        // Without the list the name patterns still apply.
    }

    return $modules;
}

function denyAs(string $reason): int
{
    lastDenial($reason);

    return SQLite3::DENY;
}

function authorizeCreated(string $name): int
{
    readableTables(add: $name);

    return SQLite3::OK;
}
