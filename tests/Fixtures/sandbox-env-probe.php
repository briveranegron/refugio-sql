<?php

// Stand-in for sandbox/run.php that reports which secrets reached the child process.
echo json_encode(['datasets' => [[
    'id' => 'visible',
    'ok' => true,
    'columns' => ['app_key', 'db_password'],
    'rows' => [[getenv('APP_KEY') ?: null, getenv('DB_PASSWORD') ?: null]],
]]]);
