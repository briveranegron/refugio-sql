<?php

namespace Tests\Feature\Play;

use App\Domain\Levels\Dataset;
use App\Models\Chapter;
use App\Models\Concept;
use App\Models\Level;
use App\Models\Species;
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
        $this->assertSame('SELECT nombre FROM dragones WHERE apodo IS NULL;', $level->solution);
        $this->assertSame(['visible', 'a', 'b'], array_keys($level->expected));
        $this->assertSame([], $level->expected['b']['rows']);
        $this->assertCount(3, $level->expected['a']['rows']);

        // Secrets are hidden from serialization.
        foreach (['solution', 'expected', 'hints', 'watch'] as $secret) {
            $this->assertArrayNotHasKey($secret, $level->toArray());
        }

        $dataset = Dataset::query()->where('slug', 'refugio')->firstOrFail();
        $this->assertArrayNotHasKey('hidden_setups', $dataset->toArray());
        $this->assertSame(['especies', 'dragones'], array_column($dataset->tables, 'name'));
        $this->assertStringContainsString('CREATE TABLE dragones', $dataset->hidden_setups['a']);
    }

    public function test_sync_computes_reveals_lookup_species_and_concepts(): void
    {
        $this->artisan('levels:sync', ['--path' => $this->fixturePath()])
            ->expectsOutputToContain('La especie «geodo» no la descubre ningún nivel')
            ->expectsOutputToContain('5 especies y 4 conceptos')
            ->assertSuccessful();

        $reveals = Level::query()->pluck('reveals', 'slug')->all();
        $this->assertSame(['brasilla', 'marejo', 'musgario', 'nimbo'], $reveals['c01-n01-primer-vistazo']);
        $this->assertSame(['brasilla', 'marejo', 'musgario'], $reveals['c01-n02-sin-apodo']);
        $this->assertSame(['musgario'], $reveals['c01-n03-cuantas-en-el-bosque']);

        $dataset = Dataset::query()->where('slug', 'refugio')->firstOrFail();
        $this->assertCount(6, $dataset->lookup);
        $this->assertSame(['id' => 2, 'nombre' => 'Tizón', 'especie' => 'brasilla'], $dataset->lookup[1]);
        $this->assertNotContains('Liquen', array_column($dataset->lookup, 'nombre'), 'the lookup is visible data only');

        // Bestiary order comes from species.json; the dataset supplies name, element, diet and image.
        $this->assertSame(['brasilla', 'marejo', 'musgario', 'nimbo', 'geodo'], Species::query()->orderBy('position')->pluck('slug')->all());
        $geodo = Species::query()->where('slug', 'geodo')->firstOrFail();
        $this->assertSame(['Geodo', 'roca', 'minerales', '/dragones/geodo.svg'], [$geodo->name, $geodo->element, $geodo->diet, $geodo->image]);

        $this->assertSame(['select', 'is-null', 'where', 'order-by'], Concept::query()->orderBy('position')->pluck('key')->all());
        $this->assertNull(Concept::query()->where('key', 'order-by')->value('introduced_by'));
    }

    public function test_a_level_can_choose_what_it_reveals(): void
    {
        $this->editFixtureLevel('01-criadero/levels/01-primer-vistazo.json', ['reveals' => ['nimbo', 'brasilla', 'geodo']]);

        $this->artisan('levels:sync', ['--path' => $this->tempContent])
            ->expectsOutputToContain('reveals incluye especies que su solución no muestra: geodo')
            ->assertSuccessful();

        // Bestiary order, whatever the order in the file.
        $this->assertSame(['brasilla', 'nimbo', 'geodo'], Level::query()->where('slug', 'c01-n01-primer-vistazo')->value('reveals'));

        $this->editFixtureLevel('01-criadero/levels/01-primer-vistazo.json', ['reveals' => ['dragon-x']]);

        $this->artisan('levels:sync', ['--path' => $this->tempContent])
            ->expectsOutputToContain('reveals contiene especies desconocidas: dragon-x')
            ->assertFailed();
    }

    public function test_sync_works_without_concepts_and_species_files(): void
    {
        $this->copyFixtures();
        File::delete(["{$this->tempContent}/concepts.json", "{$this->tempContent}/species.json"]);

        $this->artisan('levels:sync', ['--path' => $this->tempContent])
            ->expectsOutputToContain('No hay concepts.json')
            ->expectsOutputToContain('No hay species.json')
            ->assertSuccessful();

        // Species still come from the dataset table, without facts.
        $this->assertSame(['musgario', 'nimbo', 'brasilla', 'marejo', 'geodo'], Species::query()->orderBy('position')->pluck('slug')->all());
        $this->assertSame('', Species::query()->where('slug', 'nimbo')->value('fact'));
        $this->assertSame(0, Concept::query()->count());
    }

    public function test_sync_does_not_depend_on_the_dragon_table(): void
    {
        $this->copyFixtures();
        // A dataset without `dragones`: levels still sync, they just reveal nothing.
        foreach (['schema.sql', 'seed.sql', 'hidden/a.sql', 'hidden/b.sql'] as $file) {
            $path = "{$this->tempContent}/datasets/refugio/{$file}";
            file_put_contents($path, str_replace('dragones', 'bichos', (string) file_get_contents($path)));
        }
        foreach (glob("{$this->tempContent}/chapters/*/levels/*.json") ?: [] as $path) {
            file_put_contents($path, str_replace('dragones', 'bichos', (string) file_get_contents($path)));
        }

        $this->artisan('levels:sync', ['--path' => $this->tempContent])->assertSuccessful();

        $this->assertSame(4, Level::query()->count());
        foreach (Level::query()->get() as $level) {
            $this->assertSame([], $level->reveals);
        }
        $this->assertSame([], Dataset::query()->firstOrFail()->lookup);
    }

    public function test_sync_rejects_unknown_zones_and_concepts_taught_by_missing_levels(): void
    {
        $this->copyFixtures();
        file_put_contents(
            "{$this->tempContent}/chapters/02-nidos/chapter.json",
            json_encode(['slug' => 'c02-nidos', 'position' => 2, 'title' => 'Los nidos', 'zone' => 'laguna']),
        );
        $concepts = json_decode((string) file_get_contents("{$this->tempContent}/concepts.json"), true);
        $concepts[0]['introducedBy'] = 'c09-n09-no-existe';
        file_put_contents("{$this->tempContent}/concepts.json", json_encode($concepts));

        $this->artisan('levels:sync', ['--path' => $this->tempContent])
            ->expectsOutputToContain('zone debe ser criadero, nidos, niebla')
            ->assertFailed();

        file_put_contents(
            "{$this->tempContent}/chapters/02-nidos/chapter.json",
            json_encode(['slug' => 'c02-nidos', 'position' => 2, 'title' => 'Los nidos', 'zone' => 'nidos']),
        );

        $this->artisan('levels:sync', ['--path' => $this->tempContent])
            ->expectsOutputToContain('se presenta en un nivel que no existe')
            ->assertFailed();

        $this->assertSame(0, Level::query()->count());
        $this->assertSame(0, Concept::query()->count());
    }

    public function test_sync_is_idempotent(): void
    {
        $this->artisan('levels:sync', ['--path' => $this->fixturePath()])->assertSuccessful();
        $this->artisan('levels:sync', ['--path' => $this->fixturePath()])->assertSuccessful();

        $this->assertSame(4, Level::query()->count());
    }

    public function test_sync_fails_and_writes_nothing_when_a_solution_is_broken(): void
    {
        $this->editFixtureLevel('01-criadero/levels/02-sin-apodo.json', ['solution' => 'SELECT nombre FROM dragones WHERE apodo IS NULL AND 1 = 0']);

        $this->artisan('levels:sync', ['--path' => $this->tempContent])
            ->expectsOutputToContain('0 filas')
            ->assertFailed();

        $this->assertSame(0, Level::query()->count());
    }

    public function test_sync_reports_invalid_json_fields(): void
    {
        $this->editFixtureLevel('01-criadero/levels/01-primer-vistazo.json', ['type' => 'quiz', 'watch' => ['made_up']]);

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
        $this->editFixtureLevel('01-criadero/levels/02-sin-apodo.json', ['tests' => [
            'accept' => [],
            'reject' => [['sql' => 'SELECT nombre FROM dragones WHERE apodo IS NULL', 'expect' => 'missing_rows']],
        ]]);

        $this->artisan('levels:verify', ['--path' => $this->tempContent])
            ->expectsOutputToContain('se aceptó')
            ->assertFailed();
    }

    /** Copies the fixtures to a temp folder and overrides fields of one level file. */
    private function editFixtureLevel(string $file, array $overrides): void
    {
        $this->copyFixtures();

        $path = "{$this->tempContent}/chapters/{$file}";
        $data = json_decode((string) file_get_contents($path), true);
        file_put_contents($path, json_encode([...$data, ...$overrides]));
    }

    /** Copies the fixtures to a temp folder ($this->tempContent), removed after the test. */
    private function copyFixtures(): void
    {
        if ($this->tempContent !== null) {
            File::deleteDirectory($this->tempContent);
        }

        $this->tempContent = sys_get_temp_dir().DIRECTORY_SEPARATOR.'refugio-content-'.uniqid();
        File::copyDirectory($this->fixturePath(), $this->tempContent);
    }
}
