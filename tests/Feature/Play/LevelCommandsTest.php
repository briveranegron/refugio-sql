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

    public function test_sync_computes_the_focus_tables_from_the_tables_the_solution_reads(): void
    {
        $this->editFixtureLevel('01-criadero/levels/01-primer-vistazo.json', [
            'solution' => 'SELECT d.nombre, e.elemento FROM dragones AS d JOIN especies AS e ON e.especie = d.especie;',
        ]);

        $this->artisan('levels:sync', ['--path' => $this->tempContent])->assertSuccessful();

        $this->assertSame(['especies', 'dragones'], Level::query()->where('slug', 'c01-n01-primer-vistazo')->firstOrFail()->content['focusTables']);
        $this->assertSame(['dragones'], Level::query()->where('slug', 'c01-n02-sin-apodo')->firstOrFail()->content['focusTables']);

        $this->actAsGuest();
        $this->withoutVite();

        $this->assertPage($this->inertiaGet(route('play.level', 'c01-n01-primer-vistazo')), 'play/Level')
            ->where('dataset.focusTables', ['especies', 'dragones']);
    }

    public function test_a_level_can_list_its_focus_tables_and_unknown_ones_fail(): void
    {
        $this->editFixtureLevel('01-criadero/levels/01-primer-vistazo.json', ['tables' => ['especies']]);

        $this->artisan('levels:sync', ['--path' => $this->tempContent])->assertSuccessful();
        $this->assertSame(['especies'], Level::query()->where('slug', 'c01-n01-primer-vistazo')->firstOrFail()->content['focusTables']);

        $this->editFixtureLevel('01-criadero/levels/01-primer-vistazo.json', ['tables' => ['criaturas']]);

        $this->artisan('levels:sync', ['--path' => $this->tempContent])
            ->expectsOutputToContain('tables nombra tablas que no existen: criaturas')
            ->assertFailed();
    }

    public function test_sync_stores_intro_lesson_and_new_columns_and_the_level_page_shows_them(): void
    {
        $this->editFixtureLevel('01-criadero/levels/01-primer-vistazo.json', [
            'intro' => 'Amanece, y hoy toca pesar a todas las crías.',
            'lesson' => ['title' => 'Cuentas', 'text' => 'Multiplica con `*`.', 'example' => 'SELECT nombre, edad_meses / 12.0 AS edad_anios FROM dragones;'],
            'newColumns' => [['name' => 'peso_g', 'from' => 'peso_kg × 1000', 'how' => 'AS']],
            'solution' => 'SELECT nombre, peso_kg * 1000 AS peso_g FROM dragones;',
        ]);

        $this->artisan('levels:sync', ['--path' => $this->tempContent])->assertSuccessful();

        $content = Level::query()->where('slug', 'c01-n01-primer-vistazo')->firstOrFail()->content;
        $this->assertSame('Amanece, y hoy toca pesar a todas las crías.', $content['intro']);
        $this->assertSame('Cuentas', $content['lesson']['title']);
        $this->assertSame([['name' => 'peso_g', 'from' => 'peso_kg × 1000', 'how' => 'AS']], $content['newColumns']);

        $this->actAsGuest();
        $this->withoutVite();

        $this->assertPage($this->inertiaGet(route('play.level', 'c01-n01-primer-vistazo')), 'play/Level')
            ->where('level.intro', 'Amanece, y hoy toca pesar a todas las crías.')
            ->where('level.lesson', ['title' => 'Cuentas', 'text' => 'Multiplica con `*`.', 'example' => 'SELECT nombre, edad_meses / 12.0 AS edad_anios FROM dragones;'])
            ->where('level.newColumns', [['name' => 'peso_g', 'from' => 'peso_kg × 1000', 'how' => 'AS']]);
    }

    public function test_sync_validates_intro_lesson_and_new_columns(): void
    {
        $this->editFixtureLevel('01-criadero/levels/01-primer-vistazo.json', [
            'intro' => 'Una línea de diario que es demasiado larga porque tiene más de doce palabras en total.',
            'lesson' => ['title' => 'Sin ejemplo', 'text' => 'Falta el ejemplo.'],
            'newColumns' => [['name' => 'Peso G', 'from' => 'peso_kg × 1000', 'how' => 'AS'], ['name' => 'x']],
        ]);

        $this->artisan('levels:sync', ['--path' => $this->tempContent])
            ->expectsOutputToContain('intro debe tener como mucho 12 palabras')
            ->expectsOutputToContain('lesson.example debe ser un texto no vacío')
            ->expectsOutputToContain('newColumns[0].name debe ser un nombre de columna')
            ->expectsOutputToContain('newColumns[1] necesita name, from y how')
            ->assertFailed();

        $this->assertSame(0, Level::query()->count());
    }

    public function test_sync_rejects_new_columns_the_solution_does_not_return_and_examples_that_give_the_answer(): void
    {
        $this->editFixtureLevel('01-criadero/levels/01-primer-vistazo.json', [
            'lesson' => ['title' => 'Ojo', 'text' => 'Así se resuelve.', 'example' => 'select  nombre from dragones'],
            'newColumns' => [['name' => 'peso_g', 'from' => 'peso_kg × 1000', 'how' => 'AS']],
        ]);

        $this->artisan('levels:sync', ['--path' => $this->tempContent])
            ->expectsOutputToContain('lesson.example es la respuesta del nivel')
            ->expectsOutputToContain('la solución no devuelve esa columna')
            ->assertFailed();
    }

    public function test_verify_fails_when_the_lesson_example_does_not_run(): void
    {
        $this->editFixtureLevel('01-criadero/levels/01-primer-vistazo.json', [
            'lesson' => ['title' => 'Roto', 'text' => 'Un ejemplo con errata.', 'example' => 'SELECT nombre FROM dragonez;'],
        ]);

        $this->artisan('levels:verify', ['--path' => $this->tempContent])
            ->expectsOutputToContain('lesson.example: falla en el dataset visible')
            ->assertFailed();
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
