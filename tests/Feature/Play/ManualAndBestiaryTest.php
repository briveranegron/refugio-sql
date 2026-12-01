<?php

namespace Tests\Feature\Play;

use App\Models\Player;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Feature\Play\Concerns\PlaysFixtureLevels;
use Tests\TestCase;

class ManualAndBestiaryTest extends TestCase
{
    use PlaysFixtureLevels, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->syncFixtureLevels();
    }

    public function test_manual_lists_every_concept_locked_with_where_it_is_taught(): void
    {
        $this->actAsGuest();

        $response = $this->inertiaGet(route('play.manual'));

        $this->assertPage($response, 'play/Manual')
            ->has('concepts', 4)
            ->where('concepts.0', [
                'key' => 'select',
                'title' => 'SELECT … FROM',
                'formula' => 'SELECT columna FROM tabla',
                'example' => '',
                'explanation' => 'Elige qué columnas ver y de qué tabla.',
                'learned' => false,
                'learnedIn' => ['chapterTitle' => 'El criadero', 'levelTitle' => 'Primer vistazo', 'position' => 1],
            ])
            ->where('concepts.1.key', 'is-null')
            // Without introducedBy, the first level that uses the concept teaches it.
            ->where('concepts.3.key', 'order-by')
            ->where('concepts.3.learnedIn', ['chapterTitle' => 'Los nidos', 'levelTitle' => 'De mayor a menor', 'position' => 1])
            ->where('player.solved', 0)
            ->has('player.rank');

        $this->assertNoSecrets($response->json('props'), array_values(self::SOLUTIONS));
    }

    public function test_solving_a_level_teaches_its_concepts(): void
    {
        $this->actAsGuest();
        $this->solve('c01-n01-primer-vistazo');

        $this->assertPage($this->inertiaGet(route('play.manual')), 'play/Manual')
            ->where('concepts.0.learned', true)
            ->where('concepts.0.example', 'SELECT nombre, nido FROM dragones')
            ->where('concepts.1.learned', false)
            ->where('concepts.1.example', '');
    }

    public function test_bestiary_shows_every_species_undiscovered_at_first(): void
    {
        $this->actAsGuest();

        $response = $this->inertiaGet(route('play.bestiary'));

        $this->assertPage($response, 'play/Bestiary')
            ->has('species', 5)
            ->where('species.0', [
                'slug' => 'brasilla',
                'name' => 'Brasilla',
                'element' => 'fuego',
                'diet' => 'carbón dulce',
                'fact' => '',
                'image' => '/dragones/brasilla.svg',
                'discovered' => false,
            ])
            ->where('species.4.slug', 'geodo')
            ->where('player.discovered', 0)
            ->where('player.totalSpecies', 5);

        $this->assertNoSecrets($response->json('props'), array_values(self::SOLUTIONS));
    }

    public function test_solving_a_level_discovers_the_species_its_solution_returns(): void
    {
        $this->actAsGuest();
        $this->solve('c01-n01-primer-vistazo');

        $this->assertPage($this->inertiaGet(route('play.bestiary')), 'play/Bestiary')
            ->where('species.0.discovered', true)
            ->where('species.0.fact', 'Calienta su nido soplando sobre las piedras.')
            ->where('species.4.discovered', false)
            ->where('species.4.fact', '')
            ->where('player.discovered', 4);
    }

    public function test_pages_work_for_a_first_visit_without_storing_a_player(): void
    {
        $this->assertPage($this->inertiaGet(route('play.manual')), 'play/Manual')->has('concepts', 4);
        $this->assertPage($this->inertiaGet(route('play.bestiary')), 'play/Bestiary')->has('species', 5);

        $this->assertSame(0, Player::query()->count());
    }
}
