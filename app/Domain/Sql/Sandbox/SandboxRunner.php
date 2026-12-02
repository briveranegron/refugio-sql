<?php

namespace App\Domain\Sql\Sandbox;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;
use Symfony\Component\Process\Exception\ProcessTimedOutException;
use Symfony\Component\Process\Process;
use Throwable;

/**
 * Runs untrusted SQL in a separate, framework-free PHP process (sandbox/run.php).
 *
 * The command is passed as an ARRAY: the project path contains a double space.
 */
class SandboxRunner
{
    public const MAX_ROWS = 500;

    /** Every level solution runs in milliseconds; this only bounds runaway queries. */
    public const TIMEOUT_SECONDS = 2.0;

    /** Environment variables never forwarded to the sandbox. */
    private const SECRET_ENV_PATTERN = '/^(APP_|DB_|REDIS_|MAIL_|AWS_|SESSION_|CACHE_|QUEUE_)|KEY|SECRET|PASSWORD|TOKEN/i';

    private readonly string $scriptPath;

    public function __construct(
        ?string $scriptPath = null,
        private readonly float $timeoutSeconds = self::TIMEOUT_SECONDS,
    ) {
        $this->scriptPath = $scriptPath ?? base_path('sandbox/run.php');
    }

    /**
     * @param  array<string, string>  $datasets  dataset id => setup SQL
     * @param  list<string>  $stateTables
     */
    public function run(string $sql, array $datasets, string $mode = 'result', array $stateTables = []): SandboxOutcome
    {
        $payload = [
            'mode' => $mode,
            'sql' => $sql,
            'maxRows' => self::MAX_ROWS,
            'stateTables' => $stateTables,
            'datasets' => array_map(
                fn (string $id, string $setup) => ['id' => $id, 'setup_sql' => $setup],
                array_keys($datasets),
                array_values($datasets),
            ),
        ];

        if ($this->mode() === self::MODE_IN_PROCESS) {
            return $this->runInProcess($payload);
        }

        $process = new Process(
            command: $this->command(),
            cwd: sys_get_temp_dir(),
            env: $this->scrubbedEnvironment(),
            input: json_encode($payload, JSON_THROW_ON_ERROR),
            timeout: $this->timeoutSeconds,
        );

        try {
            $process->run();
        } catch (ProcessTimedOutException) {
            return SandboxOutcome::timeout();
        }

        return $this->parse($process->getOutput(), $process->getErrorOutput());
    }

    public const MODE_PROCESS = 'process';

    public const MODE_IN_PROCESS = 'in-process';

    /**
     * Separate process when the host can start one (it can be killed on timeout); otherwise the
     * same engine in-process, with stricter query limits. Probed once and cached for an hour.
     */
    public function mode(): string
    {
        $configured = config('sandbox.mode', 'auto');
        if (in_array($configured, [self::MODE_PROCESS, self::MODE_IN_PROCESS], true)) {
            return $configured;
        }

        if (! function_exists('proc_open')) {
            return self::MODE_IN_PROCESS;
        }

        return Cache::remember(
            'refugio.sandbox.mode.'.md5(self::phpBinary()),
            now()->addHour(),
            fn () => $this->processWorks() ? self::MODE_PROCESS : self::MODE_IN_PROCESS,
        );
    }

    private function processWorks(): bool
    {
        try {
            // Probes the real engine script, whatever script this runner was built with.
            $command = $this->command();
            $command[array_key_last($command)] = base_path('sandbox/run.php');

            $process = new Process(
                command: $command,
                cwd: sys_get_temp_dir(),
                env: $this->scrubbedEnvironment(),
                input: '{"sql":"SELECT 1 AS ok","datasets":[{"id":"probe","setup_sql":""}]}',
                timeout: 5,
            );
            $process->run();
            $outcome = $this->parse($process->getOutput(), $process->getErrorOutput());

            return $outcome->dataset('probe')?->ok === true;
        } catch (Throwable $e) {
            Log::warning('Refugio sandbox: separate process unavailable, using in-process mode', ['error' => $e->getMessage()]);

            return false;
        }
    }

    /** @param  array<string, mixed>  $payload */
    private function runInProcess(array $payload): SandboxOutcome
    {
        require_once base_path('sandbox/engine.php');

        // Without a process to kill, PHP's own limit (plus its hard timeout) bounds a runaway query.
        $previousLimit = (int) ini_get('max_execution_time');
        set_time_limit(max(1, (int) ceil($this->timeoutSeconds)) + 1);

        try {
            $output = \RefugioSandbox\execute($payload, inProcess: true);
        } finally {
            set_time_limit($previousLimit);
        }

        return $this->parse((string) json_encode($output, JSON_INVALID_UTF8_SUBSTITUTE | JSON_PRESERVE_ZERO_FRACTION), '');
    }

    /** @return list<string> */
    private function command(): array
    {
        $extension = config('sandbox.load_sqlite_extension', true)
            ? ['-d', 'extension_dir='.ini_get('extension_dir'), '-d', 'extension=sqlite3']
            : [];

        return [
            self::phpBinary(),
            '-n',
            ...$extension,
            '-d', 'sqlite3.defensive=1',
            '-d', 'sqlite3.extension_dir=',
            '-d', 'memory_limit=128M',
            '-d', 'display_errors=stderr',
            $this->scriptPath,
        ];
    }

    /** CLI PHP to run the sandbox with; under PHP-FPM/CGI PHP_BINARY is not usable. */
    public static function phpBinary(): string
    {
        $configured = config('sandbox.php_binary');
        if (is_string($configured) && $configured !== '') {
            return $configured;
        }

        if (preg_match('/(fpm|cgi)/i', basename(PHP_BINARY)) === 1) {
            foreach (['php', 'php.exe'] as $name) {
                $candidate = PHP_BINDIR.DIRECTORY_SEPARATOR.$name;
                if (is_file($candidate) && is_executable($candidate)) {
                    return $candidate;
                }
            }
        }

        return PHP_BINARY;
    }

    /** @return array<string, false> */
    private function scrubbedEnvironment(): array
    {
        $names = array_keys([...getenv(), ...$_ENV, ...$_SERVER]);

        $secrets = array_filter(
            $names,
            fn ($name) => is_string($name) && preg_match(self::SECRET_ENV_PATTERN, $name) === 1,
        );

        return array_fill_keys($secrets, false);
    }

    private function parse(string $stdout, string $stderr): SandboxOutcome
    {
        $decoded = json_decode($stdout, true);

        if (! is_array($decoded) || ! isset($decoded['datasets']) || ! is_array($decoded['datasets'])) {
            throw new SandboxException('Sandbox returned invalid output: '.mb_substr($stdout.' '.$stderr, 0, 2000));
        }

        $results = [];
        foreach ($decoded['datasets'] as $data) {
            $result = DatasetResult::fromArray((array) $data);
            $results[$result->id] = $result;
        }

        return new SandboxOutcome(false, $results);
    }
}
