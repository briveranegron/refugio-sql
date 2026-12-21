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
 * The CLI PHP to start is found by probing candidates (see resolution()); only when none works
 * does the same engine run in-process, with the stricter guards of sandbox/in_process.php.
 *
 * The command is passed as an ARRAY: the project path contains a double space.
 */
class SandboxRunner
{
    public const MAX_ROWS = 500;

    /** Every level solution runs in milliseconds; this only bounds runaway queries. */
    public const TIMEOUT_SECONDS = 2.0;

    public const MODE_PROCESS = 'process';

    public const MODE_IN_PROCESS = 'in-process';

    /** How long a probed command (or the in-process verdict) is trusted. */
    private const RESOLUTION_TTL_SECONDS = 3600;

    private const PROBE_TIMEOUT_SECONDS = 5;

    /** Oldest CLI PHP accepted when its version differs from the web PHP's. */
    private const MIN_PHP_VERSION = '8.4.0';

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

    /**
     * Separate process whenever a working CLI PHP is found (it can be killed on timeout);
     * otherwise the same engine in-process, with stricter query limits.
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

        return $this->resolution()['command'] !== null ? self::MODE_PROCESS : self::MODE_IN_PROCESS;
    }

    /**
     * The first candidate command that really runs sandbox/run.php, with every attempt and why it
     * failed. Cached for an hour, including "none works" (the in-process verdict).
     *
     * @return array{command: list<string>|null, attempts: list<array{command: list<string>, error: string|null}>}
     */
    public function resolution(bool $fresh = false): array
    {
        $key = 'refugio.sandbox.resolution.'.md5((string) json_encode([
            PHP_BINARY, PHP_VERSION, config('sandbox.php_binary'), config('sandbox.load_sqlite_extension', true), base_path(),
        ]));

        if ($fresh) {
            Cache::forget($key);
        }

        return Cache::remember($key, self::RESOLUTION_TTL_SECONDS, function () {
            $resolution = function_exists('proc_open')
                ? $this->probe($this->candidates())
                : ['command' => null, 'attempts' => []];

            if ($resolution['command'] === null) {
                Log::warning('Refugio sandbox: no CLI PHP could run the sandbox, using in-process mode', [
                    'attempts' => array_map(
                        fn (array $attempt) => implode(' ', $attempt['command']).' => '.$attempt['error'],
                        $resolution['attempts'],
                    ),
                ]);
            }

            return $resolution;
        });
    }

    /**
     * Tries every binary with each way of loading ext/sqlite3 and stops at the first command whose
     * run.php answers a real query with a compatible PHP version.
     *
     * @param  list<string>  $binaries
     * @return array{command: list<string>|null, attempts: list<array{command: list<string>, error: string|null}>}
     */
    public function probe(array $binaries): array
    {
        $attempts = [];

        foreach ($binaries as $binary) {
            if (! self::mayExist($binary)) {
                $attempts[] = ['command' => [$binary], 'error' => 'no existe o no es ejecutable'];

                continue;
            }

            foreach ($this->extensionVariants() as $extension) {
                $command = $this->buildCommand($binary, $extension, base_path('sandbox/run.php'));
                $error = $this->probeCommand($command);
                $attempts[] = ['command' => $command, 'error' => $error];

                if ($error === null) {
                    return ['command' => $command, 'attempts' => $attempts];
                }
            }
        }

        return ['command' => null, 'attempts' => $attempts];
    }

    /** @return list<string> */
    public function candidates(): array
    {
        $configured = config('sandbox.php_binary');

        return self::candidateBinaries(
            is_string($configured) ? $configured : null,
            PHP_BINARY,
            PHP_BINDIR,
            PHP_VERSION,
            PHP_OS_FAMILY === 'Windows',
        );
    }

    /**
     * CLI PHP binaries worth probing, in order. Under PHP-FPM, CGI or LiteSpeed (lsphp) PHP_BINARY
     * is not a CLI binary, so the usual locations of a matching CLI PHP follow (cPanel EasyApache,
     * CloudLinux alt-php, LiteSpeed, distribution packages).
     *
     * @return list<string>
     */
    public static function candidateBinaries(?string $configured, string $phpBinary, string $bindir, string $version, bool $windows): array
    {
        [$major, $minor] = array_map('intval', array_pad(explode('.', $version), 2, '0'));
        $short = "{$major}{$minor}";
        $exe = $windows ? '.exe' : '';
        $separator = $windows ? '\\' : '/';
        $bindir = rtrim($bindir, '/\\');

        $candidates = [];

        if ($configured !== null && trim($configured) !== '') {
            $candidates[] = trim($configured);
        }

        $name = strtolower((string) preg_replace('~^.*[/\\\\]~', '', $phpBinary));
        if (preg_match('/^php(\d+(\.\d+)*)?(\.exe)?$/', $name) === 1) {
            $candidates[] = $phpBinary;
        }

        $candidates[] = $bindir.$separator.'php'.$exe;
        $candidates[] = $bindir.$separator.'php'.$short.$exe;

        if (! $windows) {
            array_push(
                $candidates,
                '/usr/local/bin/php',
                '/usr/bin/php',
                "/usr/bin/php{$major}.{$minor}",
                "/opt/cpanel/ea-php{$short}/root/usr/bin/php",
                "/opt/alt/php{$short}/usr/bin/php",
                "/usr/local/lsws/lsphp{$short}/bin/php",
            );
        }

        return array_values(array_unique($candidates));
    }

    /**
     * Ways to get ext/sqlite3 into a `php -n` (no php.ini) process: from the web PHP's extension
     * folder, from the candidate's own default folder, or compiled in.
     *
     * @return list<list<string>>
     */
    private function extensionVariants(): array
    {
        $variants = [
            ['-d', 'extension_dir='.ini_get('extension_dir'), '-d', 'extension=sqlite3'],
            ['-d', 'extension=sqlite3'],
            [],
        ];

        return config('sandbox.load_sqlite_extension', true) ? $variants : array_reverse($variants);
    }

    /**
     * @param  list<string>  $extension
     * @return list<string>
     */
    private function buildCommand(string $binary, array $extension, string $script): array
    {
        return [
            $binary,
            '-n',
            ...$extension,
            '-d', 'sqlite3.defensive=1',
            '-d', 'sqlite3.extension_dir=',
            '-d', 'memory_limit=128M',
            '-d', 'display_errors=stderr',
            $script,
        ];
    }

    /** @param  list<string>  $command  null when it works, otherwise why not */
    private function probeCommand(array $command): ?string
    {
        try {
            $process = new Process(
                command: $command,
                cwd: sys_get_temp_dir(),
                env: $this->scrubbedEnvironment(),
                input: '{"probe":true,"sql":"SELECT 1 AS ok","datasets":[{"id":"probe","setup_sql":""}]}',
                timeout: self::PROBE_TIMEOUT_SECONDS,
            );
            $process->run();
        } catch (ProcessTimedOutException) {
            return 'no respondió en '.self::PROBE_TIMEOUT_SECONDS.' s';
        } catch (Throwable $e) {
            return 'no se pudo lanzar: '.$e->getMessage();
        }

        $decoded = json_decode($process->getOutput(), true);
        $probe = is_array($decoded) ? ($decoded['datasets'][0] ?? null) : null;

        if (! is_array($probe) || ($probe['ok'] ?? false) !== true || ($probe['rows'] ?? null) !== [[1]]) {
            $detail = trim($process->getErrorOutput()) ?: trim($process->getOutput());

            return 'no ejecutó el sandbox (código '.$process->getExitCode().')'
                .($detail !== '' ? ': '.mb_substr($detail, 0, 300) : '');
        }

        $version = $decoded['php'] ?? null;

        if (! is_string($version)) {
            return 'no informó su versión de PHP';
        }

        return self::compatibleVersion($version, PHP_VERSION)
            ? null
            : "PHP {$version} no sirve: se necesita ".PHP_MAJOR_VERSION.'.'.PHP_MINOR_VERSION.' (como la web) o '.self::MIN_PHP_VERSION.' o superior';
    }

    /** Same major.minor as the web PHP, or at least MIN_PHP_VERSION. */
    public static function compatibleVersion(string $candidate, string $web): bool
    {
        $branch = fn (string $version) => implode('.', array_slice(explode('.', $version), 0, 2));

        return $branch($candidate) === $branch($web) || version_compare($candidate, self::MIN_PHP_VERSION, '>=');
    }

    /** False only when the binary certainly cannot be run (with open_basedir nothing is certain). */
    private static function mayExist(string $binary): bool
    {
        if ((string) ini_get('open_basedir') !== '') {
            return true;
        }

        try {
            return @is_file($binary) && @is_executable($binary);
        } catch (Throwable) {
            return true;
        }
    }

    /** @param  array<string, mixed>  $payload */
    private function runInProcess(array $payload): SandboxOutcome
    {
        require_once base_path('sandbox/engine.php');

        // A backstop only: the engine bounds every query itself (PHP cannot interrupt SQLite's C code).
        $canLimit = function_exists('set_time_limit');
        $previousLimit = (int) ini_get('max_execution_time');
        if ($canLimit) {
            @set_time_limit(max(1, (int) ceil($this->timeoutSeconds)) + 1);
        }

        try {
            $output = \RefugioSandbox\execute($payload, inProcess: true);
        } finally {
            if ($canLimit) {
                @set_time_limit($previousLimit);
            }
        }

        if (($output['timedOut'] ?? false) === true) {
            return SandboxOutcome::timeout();
        }

        return $this->parse((string) json_encode($output, JSON_INVALID_UTF8_SUBSTITUTE | JSON_PRESERVE_ZERO_FRACTION), '');
    }

    /** @return list<string> */
    private function command(): array
    {
        $command = (function_exists('proc_open') ? $this->resolution()['command'] : null)
            ?? $this->buildCommand($this->candidates()[0] ?? PHP_BINARY, $this->extensionVariants()[0], '');

        $command[array_key_last($command)] = $this->scriptPath;

        return $command;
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
