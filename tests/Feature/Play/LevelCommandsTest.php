<?php

namespace Tests\Feature\Play;

use App\Domain\Levels\Dataset;
use App\Models\Chapter;
use App\Models\Level;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\File;
use Tests\Feature\Play\Concerns\PlaysFixtureLevels;
use Tests\TestCase;

class LevelCommandsTest extends TestCase
{
    use PlaysFixtureLevels, RefreshDatabase;

    private ?string $tempContent = null;

    protected function tearDown(): void
    {
        if ($this->tempContent !== null) {
            File::deleteDirectory($this->tempContent);
        }

        parent::tearDown();
    }

    public function test_sync_stores_chapters_levels_datasets_and_expected_results(): void
    {
        $this->artisan('levels:sync', ['--path' => $this->fixturePath()])->assertSuccessful();

        $this->assertSame(2, Chapter::query()->count());
        $this->assertSame(4, Level::query()->count());

        $level = Level::query()->where('slug', 'c01-n02-sin-apodo')->firstOrFail();
        $this->assertSame('SELECT nombre FROM criaturas WHERE apodo IS NULL;', $level->solution);
        $this->assertSame(['visible', 'a', 'b'], array_keys($level->expected));
        $this->assertSame([], $level->expected['b']['rows']);
        $this->assertCount(3, $level->expected['a']['rows']);

        // Secrets are hidden from serialization.
        foreach (['solution', 'expected', 'hints', 'watch'] as $secret) {
            $this->assertArrayNotHasKey($secret, $level->toArray());
        }

        $dataset = Dataset::query()->where('slug', 'refugio')->firstOrFail();
        $this->assertArrayNotHasKey('hidden_setups', $dataset->toArray());
        $this->assertSame(['especies', 'criaturas'], array_column($dataset->tables, 'name'));
        $this->assertStringContainsString('CREATE TABLE criaturas', $dataset->hidden_setups['a']);
    }

    public function test_sync_is_idempotent(): void
    {
        $this->artisan('levels:sync', ['--path' => $this->fixturePath()])->assertSuccessful();
        $this->artisan('levels:sync', ['--path' => $this->fixturePath()])->assertSuccessful();

        $this->assertSame(4, Level::query()->count());
    }

    public function test_sync_fails_and_writes_nothing_when_a_solution_is_broken(): void
    {
        $this->editFixtureLevel('01-recepcion/levels/02-sin-apodo.json', ['solution' => 'SELECT nombre FROM criaturas WHERE apodo IS NULL AND 1 = 0']);

        $this->artisan('levels:sync', ['--path' => $this->tempContent])
            ->expectsOutputToContain('0 filas')
            ->assertFailed();

        $this->assertSame(0, Level::query()->count());
    }

    public function test_sync_reports_invalid_json_fields(): void
    {
        $this->editFixtureLevel('01-recepcion/levels/01-primer-vistazo.json', ['type' => 'quiz', 'watch' => ['made_up']]);

        $this->artisan('levels:sync', ['--path' => $this->tempContent])
            ->expectsOutputToContain('type debe ser')
            ->assertFailed();
    }

    public function test_verify_passes_on_the_fixtures(): void
    {
        $this->artisan('levels:verify', ['--path' => $this->fixturePath()])
            ->expectsOutputToContain('0 fallos')
            ->assertSuccessful();
    }

    public function test_verify_fails_when_a_reject_test_is_accepted(): void
    {
        $this->editFixtureLevel('01-recepcion/levels/02-sin-apodo.json', ['tests' => [
            'accept' => [],
            'reject' => [['sql' => 'SELECT nombre FROM criaturas WHERE apodo IS NULL', 'expect' => 'missing_rows']],
        ]]);

        $this->artisan('levels:verify', ['--path' => $this->tempContent])
            ->expectsOutputToContain('se aceptó')
            ->assertFailed();
    }

    /** Copies the fixtures to a temp folder and overrides fields of one level file. */
    private function editFixtureLevel(string $file, array $overrides): void
    {
        $this->tempContent = sys_get_temp_dir().DIRECTORY_SEPARATOR.'refugio-content-'.uniqid();
        File::copyDirectory($this->fixturePath(), $this->tempContent);

        $path = "{$this->tempContent}/chapters/{$file}";
        $data = json_decode((string) file_get_contents($path), true);
        file_put_contents($path, json_encode([...$data, ...$overrides]));
    }
}
