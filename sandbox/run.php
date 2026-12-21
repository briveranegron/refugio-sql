<?php

/**
 * Refugio SQL sandbox (separate process).
 *
 * Plain PHP (no framework), only ext/sqlite3. Reads one JSON payload from stdin and writes one JSON
 * document to stdout. Every dataset gets its own fresh in-memory database. The rules live in
 * engine.php, which SandboxRunner can also load in-process (with the extra guards of
 * in_process.php) on hosts where no CLI PHP can be started.
 *
 * Input:  {"mode":"result"|"state","sql":"…","datasets":[{"id":"visible","setup_sql":"…"}],"maxRows":500,"stateTables":[]}
 * Output: {"datasets":[{"id":"visible","ok":true,"error":null,"errorCode":null,"columns":[…],"rows":[[…]],"truncated":false}]}
 *
 * The caller enforces the wall-clock timeout by killing this process.
 */

declare(strict_types=1);

require __DIR__.'/engine.php';

ini_set('serialize_precision', '-1');

$raw = stream_get_contents(STDIN);
$input = is_string($raw) ? json_decode($raw, true) : null;
$output = RefugioSandbox\execute(is_array($input) ? $input : []);

// SandboxRunner probes candidate PHP binaries with {"probe": true}: report which PHP ran this.
if (is_array($input) && ($input['probe'] ?? false) === true) {
    $output['php'] = PHP_VERSION;
}

fwrite(STDOUT, (string) json_encode($output, JSON_INVALID_UTF8_SUBSTITUTE | JSON_PRESERVE_ZERO_FRACTION));
exit(isset($output['error']) ? 2 : 0);
