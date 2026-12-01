<?php

namespace App\Console\Commands;

use App\Domain\Levels\Content\ContentException;
use App\Domain\Levels\Content\ContentRepository;
use App\Domain\Levels\LevelSynchronizer;
use Illuminate\Console\Command;

class LevelsSync extends Command
{
    protected $signature = 'levels:sync {--path= : Content folder (default: content/)}';

    protected $description = 'Validate content/, compute expected results in the sandbox and upsert chapters and levels';

    public function handle(LevelSynchronizer $synchronizer): int
    {
        $content = $this->option('path') ? new ContentRepository((string) $this->option('path')) : ContentRepository::default();

        $this->components->info("Sincronizando niveles desde {$content->path()}");

        try {
            $report = $synchronizer->sync($content);
        } catch (ContentException $e) {
            foreach ($e->errors as $error) {
                $this->components->error($error);
            }

            return self::FAILURE;
        }

        foreach ($report['warnings'] as $warning) {
            $this->components->warn($warning);
        }

        $this->components->info(sprintf(
            '%d capítulos, %d niveles, %d datasets, %d especies y %d conceptos sincronizados.',
            $report['chapters'],
            $report['levels'],
            $report['datasets'],
            $report['species'],
            $report['concepts'],
        ));

        return self::SUCCESS;
    }
}
