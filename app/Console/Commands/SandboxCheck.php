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
        $this->line('PHP del sandbox: '.SandboxRunner::phpBinary());
        $this->line('Modo: '.($runner->mode() === SandboxRunner::MODE_PROCESS
            ? 'proceso aparte (recomendado)'
            : 'dentro de PHP (el hosting no permite lanzar el proceso aparte; límites más estrictos)'));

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
