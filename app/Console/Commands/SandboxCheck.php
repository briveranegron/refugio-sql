<?php

namespace App\Console\Commands;

use App\Domain\Sql\Sandbox\SandboxException;
use App\Domain\Sql\Sandbox\SandboxRunner;
use Illuminate\Console\Command;

class SandboxCheck extends Command
{
    protected $signature = 'sandbox:check';

    protected $description = 'Comprueba que el sandbox SQL puede ejecutarse en este servidor';

    public function handle(SandboxRunner $runner): int
    {
        $this->line('PHP de la web: '.PHP_BINARY.' ('.PHP_VERSION.', '.PHP_SAPI.')');

        if (! function_exists('proc_open')) {
            $this->components->warn('proc_open está desactivado: no se puede lanzar el proceso aparte.');
        } else {
            // Probes again (and refreshes the cached choice) so the report reflects the server now.
            $resolution = $runner->resolution(fresh: true);

            $this->line('Candidatos probados:');
            foreach ($resolution['attempts'] as $attempt) {
                $command = implode(' ', array_map(
                    fn (string $part) => str_contains($part, ' ') ? '"'.$part.'"' : $part,
                    $attempt['command'],
                ));
                $this->line($attempt['error'] === null
                    ? "  <info>OK</info>    {$command}"
                    : "  <comment>FALLA</comment> {$command}\n        → {$attempt['error']}");
            }

            if ($resolution['attempts'] === []) {
                $this->line('  (ninguno)');
            }
        }

        $this->line('Modo: '.($runner->mode() === SandboxRunner::MODE_PROCESS
            ? 'proceso aparte (recomendado)'
            : 'dentro de PHP (no se pudo lanzar ningún PHP de consola; límites más estrictos). '
                .'Configura SANDBOX_PHP_BINARY con la ruta del PHP CLI del hosting.'));

        try {
            $outcome = $runner->run(
                'SELECT nombre FROM prueba;',
                ['check' => "CREATE TABLE prueba (nombre TEXT); INSERT INTO prueba VALUES ('Lumo');"],
            );
        } catch (SandboxException $e) {
            $this->components->error('El sandbox falló: '.$e->getMessage());
            $this->line($e->detail);

            return self::FAILURE;
        }

        $result = $outcome->dataset('check');

        if ($outcome->timedOut || $result === null || ! $result->ok || ($result->rows[0][0] ?? null) !== 'Lumo') {
            $this->components->error('El sandbox no devolvió el resultado esperado: '.($result?->error ?? 'sin respuesta'));

            return self::FAILURE;
        }

        $this->components->info('Sandbox OK: SQLite responde correctamente.');

        return self::SUCCESS;
    }
}
