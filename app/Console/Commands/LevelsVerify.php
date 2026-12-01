<?php

namespace App\Console\Commands;

use App\Domain\Levels\Content\ContentException;
use App\Domain\Levels\Content\ContentRepository;
use App\Domain\Levels\LevelVerifier;
use Illuminate\Console\Command;

class LevelsVerify extends Command
{
    protected $signature = 'levels:verify {--path= : Content folder (default: content/)}';

    protected $description = 'Run every level\'s tests.accept / tests.reject against its solution';

    public function handle(LevelVerifier $verifier): int
    {
        $content = $this->option('path') ? new ContentRepository((string) $this->option('path')) : ContentRepository::default();

        try {
            $report = $verifier->verify($content, function (string $slug) {
                if ($this->output->isVerbose()) {
                    $this->line("  · {$slug}");
                }
            });
        } catch (ContentException $e) {
            foreach ($e->errors as $error) {
                $this->components->error($error);
            }

            return self::FAILURE;
        }

        foreach ($report['failures'] as $failure) {
            $this->components->error($failure);
        }

        $summary = sprintf('%d niveles, %d comprobaciones, %d fallos.', $report['levels'], $report['checks'], count($report['failures']));

        if ($report['failures'] !== []) {
            $this->components->error($summary);

            return self::FAILURE;
        }

        $this->components->info($summary);

        return self::SUCCESS;
    }
}
