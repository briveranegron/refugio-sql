<?php

return [

    /*
    | auto: separate PHP process when the host allows it (preferred: it can be killed on timeout),
    | otherwise in-process with stricter limits. Force with "process" or "in-process".
    */
    'mode' => env('SANDBOX_MODE', 'auto'),

    /*
    | CLI PHP binary that runs sandbox/run.php. Leave empty to auto-detect:
    | under PHP-FPM/CGI, PHP_BINARY points to php-fpm, so the runner falls back
    | to PHP_BINDIR/php. Set it explicitly on hosts where that guess is wrong
    | (e.g. /usr/bin/php8.4 or /opt/cpanel/ea-php84/root/usr/bin/php).
    */
    'php_binary' => env('SANDBOX_PHP_BINARY'),

    /*
    | The sandbox starts PHP with -n (no php.ini) and loads ext/sqlite3 by hand.
    | Set to false when sqlite3 is compiled into the PHP binary (no sqlite3.so).
    */
    'load_sqlite_extension' => (bool) env('SANDBOX_LOAD_SQLITE_EXT', true),

];
