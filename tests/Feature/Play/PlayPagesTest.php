<?php

namespace Tests\Feature\Play;

use App\Models\LevelProgress;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Feature\Play\Concerns\PlaysFixtureLevels;
use Tests\TestCase;

class PlayPagesTest extends TestCase
{
    use PlaysFixtureLevels, RefreshDatabase;

    private const NEW_PLAYER = [
        'xp' => 0,
        'solved' => 0,
        'totalLevels' => 4,
        'isGuest' => true,
        'rank' => ['key' => 'semilla', 'title' => 'Semilla', 'nextAt' => 60],
        'discovered' => 0,
        'totalSpecies' => 5,
    ];

    protected function setUp(): void
    {
        parent::setUp();

        $this->syncFixtureLevels();
    }

    public function test_map_lists_every_chapter_with_statuses(): void
    {
        $this->actAsGuest();

        $response = $this->inertiaGet(route('play.map'));

        $this->assertPage($response, 'play/Map')
            ->has('chapters', 2)
            ->where('chapters.0.slug', 'c01-criadero')
            ->where('chapters.0.zone', 'criadero')
            ->where('chapters.1.zone', 'nidos')
            ->has('chapters.0.levels', 3)
            ->where('chapters.0.levels.0', [
                'slug' => 'c01-n01-primer-vistazo',
                'position' => 1,
                'title' => 'Primer vistazo',
                'type' => 'write',
                'status' => 'available',
                'stars' => 0,
            ])
            ->where('chapters.0.levels.1.status', 'locked')
            ->where('chapters.1.levels.0.status', 'locked')
            ->where('player', self::NEW_PLAYER);

        $this->assertNoSecrets($response->json('props'), array_values(self::SOLUTIONS));
    }

    public function test_first_visit_creates_a_guest_with_zero_xp(): void
    {
        $response = $this->inertiaGet(route('play.map'));

        $this->assertPage($response, 'play/Map')
            ->where('player', self::NEW_PLAYER);
    }

    public function test_solving_a_level_unlocks_the_next_one(): void
    {
        $this->actAsGuest();
        $this->solve('c01-n01-primer-vistazo');

        $this->assertPage($this->inertiaGet(route('play.map')), 'play/Map')
            ->where('chapters.0.levels.0.status', 'solved')
            ->where('chapters.0.levels.0.stars', 3)
            ->where('chapters.0.levels.1.status', 'available')
            ->where('chapters.0.levels.2.status', 'locked')
            ->where('player.solved', 1)
            ->where('player.xp', 30);
    }

    public function test_level_page_has_exactly_the_level_props(): void
    {
        $this->actAsGuest();
        $this->solve('c01-n01-primer-vistazo');

        $response = $this->inertiaGet(route('play.level', 'c01-n02-sin-apodo'));

        $this->assertPage($response, 'play/Level')
            ->has('level', 18)
            ->where('level.slug', 'c01-n02-sin-apodo')
            ->where('level.type', 'write')
            ->where('level.concepts', ['is-null'])
            ->where('level.character', 'lumo')
            ->where('level.briefing.0.mood', 'worried')
            ->where('level.starterSql', '')
            ->where('level.check', ['mode' => 'result', 'orderMatters' => false])
            ->where('level.visualize', ['from', 'where', 'select'])
            ->where('level.hintsTotal', 3)
            ->where('level.predict', null)
            ->where('level.chapter', ['slug' => 'c01-criadero', 'title' => 'El criadero', 'position' => 1])
            ->where('level.position', 2)
            ->where('level.zone', 'criadero')
            ->where('level.intro', 'La niebla borró algunos apodos del libro.')
            ->where('level.lesson', [
                'title' => 'Buscar huecos',
                'text' => 'Un dato que falta es `NULL`. Para encontrarlo usa `IS NULL`.',
                'example' => 'SELECT nombre, apodo FROM dragones WHERE apodo IS NOT NULL;',
            ])
            ->where('level.newColumns', [])
            ->has('dataset', 4)
            ->where('dataset.focusTables', ['dragones'])
            ->has('dataset.lookup', 6)
            ->where('dataset.lookup.0', ['id' => 1, 'nombre' => 'Bruma', 'especie' => 'musgario'])
            ->where('dataset.lookup.5', ['id' => 6, 'nombre' => 'Rayo', 'especie' => 'nimbo'])
            ->where('dataset.tables.1.name', 'dragones')
            ->where('dataset.tables.1.columns.0', ['name' => 'id', 'type' => 'INTEGER'])
            ->where('hints', [])
            ->where('progress', ['status' => 'available', 'stars' => 0, 'hintsUsed' => 0, 'predicted' => null])
            ->where('nav', ['prev' => 'c01-n01-primer-vistazo', 'next' => 'c01-n03-cuantas-en-el-bosque'])
            ->where('player.solved', 1)
            ->missing('level.solution')
            ->missing('level.expected')
            ->missing('level.hidden')
            ->missing('level.hints')
            ->missing('level.tests')
            ->missing('dataset.hidden');

        $props = $response->json('props');
        $this->assertStringContainsString("'Bruma'", $props['dataset']['setupSql']);
        $this->assertNoSecrets($props, ['WHERE apodo IS NULL']);
    }

    public function test_a_level_without_intro_or_lesson_exposes_empty_values(): void
    {
        $this->actAsGuest();

        $this->assertPage($this->inertiaGet(route('play.level', 'c01-n01-primer-vistazo')), 'play/Level')
            ->has('level', 18)
            ->where('level.intro', null)
            ->where('level.lesson', null)
            ->where('level.newColumns', []);
    }

    public function test_predict_level_exposes_its_question(): void
    {
        $this->actAsGuest();
        $this->solve('c01-n01-primer-vistazo');
        $this->solve('c01-n02-sin-apodo');

        $this->assertPage($this->inertiaGet(route('play.level', 'c01-n03-cuantas-en-el-bosque')), 'play/Level')
            ->where('level.type', 'predict')
            ->where('level.predict', ['question' => '¿Cuántas filas crees que saldrán?']);
    }

    public function test_locked_level_redirects_to_the_map(): void
    {
        $this->actAsGuest();

        $this->inertiaGet(route('play.level', 'c02-n01-de-mayor-a-menor'))->assertRedirect(route('play.map'));
    }

    public function test_unknown_level_is_not_found(): void
    {
        $this->inertiaGet('/niveles/no-existe')->assertNotFound();
    }

    public function test_unlocked_hints_are_listed_on_the_level_page(): void
    {
        $player = $this->actAsGuest();
        $this->postJson(route('play.hint', 'c01-n01-primer-vistazo'))->assertOk();

        $this->assertPage($this->inertiaGet(route('play.level', 'c01-n01-primer-vistazo')), 'play/Level')
            ->where('hints', ['Empieza con SELECT.'])
            ->where('progress.hintsUsed', 1);

        $this->assertSame(1, LevelProgress::query()->where('player_id', $player->id)->value('hints_used'));
    }
}
