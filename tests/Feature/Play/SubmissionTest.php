<?php

namespace Tests\Feature\Play;

use App\Domain\Sql\Sandbox\SandboxRunner;
use App\Models\Attempt;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Tests\Feature\Play\Concerns\PlaysFixtureLevels;
use Tests\TestCase;

class SubmissionTest extends TestCase
{
    use PlaysFixtureLevels, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->syncFixtureLevels();
    }

    public function test_correct_first_try_earns_three_stars(): void
    {
        $player = $this->actAsGuest();

        $this->postJson(route('play.submit', 'c01-n01-primer-vistazo'), ['sql' => 'SELECT nombre FROM criaturas'])
            ->assertOk()
            ->assertExactJson([
                'correct' => true,
                'mismatch' => null,
                'message' => '¡Correcto!',
                'error' => null,
                'misconception' => null,
                'diff' => null,
                'stars' => 3,
                'xpGained' => 30,
                'player' => ['xp' => 30, 'solved' => 1, 'totalLevels' => 4, 'isGuest' => true],
                'success' => [['speaker' => 'lumo', 'mood' => 'happy', 'text' => '¡Ya conoces a todo el mundo!']],
                'next' => 'c01-n02-sin-apodo',
            ]);

        $this->assertSame(30, $player->refresh()->xp);
        $this->assertDatabaseHas('attempts', ['player_id' => $player->id, 'correct' => true]);
    }

    public function test_wrong_answer_explains_the_mismatch_without_leaking_hidden_data(): void
    {
        $this->actAsGuest();
        $this->solve('c01-n01-primer-vistazo');

        $response = $this->postJson(route('play.submit', 'c01-n02-sin-apodo'), [
            'sql' => 'SELECT nombre FROM criaturas WHERE apodo = NULL',
        ])->assertOk();

        $response->assertJsonPath('correct', false)
            ->assertJsonPath('mismatch', 'missing_rows')
            ->assertJsonPath('misconception.code', 'eq_null')
            ->assertJsonPath('diff.expectedColumns', ['nombre'])
            ->assertJsonPath('diff.columns', ['nombre'])
            ->assertJsonPath('diff.extra', [])
            ->assertJsonPath('diff.missing', [])
            ->assertJsonPath('diff.missingCount', 3)
            ->assertJsonPath('diff.extraCount', 0)
            ->assertJsonPath('stars', 0)
            ->assertJsonPath('xpGained', 0)
            ->assertJsonPath('success', [])
            ->assertJsonPath('next', null);

        $this->assertNoSecrets($response->json(), ['WHERE apodo IS NULL', 'Tizón', 'Helecho']);
        $this->assertSame('missing_rows', Attempt::query()->latest('id')->value('mismatch'));
        $this->assertSame('eq_null', Attempt::query()->latest('id')->value('misconception'));
    }

    public function test_hardcoded_answer_fails_with_hidden_data_and_no_diff(): void
    {
        $this->actAsGuest();
        $this->solve('c01-n01-primer-vistazo');

        $response = $this->postJson(route('play.submit', 'c01-n02-sin-apodo'), [
            'sql' => 'SELECT nombre FROM criaturas WHERE id IN (2, 4, 5)',
        ]);

        $response->assertOk()
            ->assertJsonPath('correct', false)
            ->assertJsonPath('mismatch', 'hidden_data')
            ->assertJsonPath('diff', null);

        $this->assertNoSecrets($response->json());
    }

    public function test_syntax_error_is_explained_in_spanish(): void
    {
        $this->actAsGuest();

        $this->postJson(route('play.submit', 'c01-n01-primer-vistazo'), ['sql' => 'SELECT nmbre FROM criaturas'])
            ->assertOk()
            ->assertJsonPath('mismatch', 'syntax')
            ->assertJsonPath('error', 'La columna `nmbre` no existe. ¿Quisiste decir `nombre`?');
    }

    public function test_empty_and_dangerous_queries_are_handled_gracefully(): void
    {
        $this->actAsGuest();
        $url = route('play.submit', 'c01-n01-primer-vistazo');

        $this->postJson($url, ['sql' => ''])->assertOk()->assertJsonPath('mismatch', 'syntax');
        $this->postJson($url, ['sql' => 'DROP TABLE criaturas'])->assertOk()->assertJsonPath('mismatch', 'not_read_only');
        $this->postJson($url, ['sql' => 'SELECT 1; SELECT 2'])->assertOk()->assertJsonPath('mismatch', 'multi_statement');
    }

    public function test_failed_attempts_and_hints_cost_stars_and_only_improvements_give_xp(): void
    {
        $player = $this->actAsGuest();
        $url = route('play.submit', 'c01-n01-primer-vistazo');

        foreach (range(1, 3) as $ignored) {
            $this->postJson($url, ['sql' => 'SELECT id FROM criaturas'])->assertJsonPath('correct', false);
        }
        $this->postJson(route('play.hint', 'c01-n01-primer-vistazo'))->assertOk();

        $this->postJson($url, ['sql' => self::SOLUTIONS['c01-n01-primer-vistazo']])
            ->assertJsonPath('correct', true)
            ->assertJsonPath('stars', 1)
            ->assertJsonPath('xpGained', 10);

        // Solving again cannot improve: hints were used and failures stay counted.
        $this->postJson($url, ['sql' => self::SOLUTIONS['c01-n01-primer-vistazo']])
            ->assertJsonPath('stars', 1)
            ->assertJsonPath('xpGained', 0);

        $this->assertSame(10, $player->refresh()->xp);
    }

    public function test_predict_levels_reward_a_correct_prediction(): void
    {
        $this->actAsGuest();
        $this->solve('c01-n01-primer-vistazo');
        $this->solve('c01-n02-sin-apodo');
        $url = route('play.submit', 'c01-n03-cuantas-en-el-bosque');
        $sql = self::SOLUTIONS['c01-n03-cuantas-en-el-bosque'];

        $this->postJson($url, ['sql' => $sql, 'predicted' => 2])->assertJsonPath('stars', 3)->assertJsonPath('xpGained', 30);
    }

    public function test_the_first_prediction_is_fixed_and_cannot_be_brute_forced(): void
    {
        $this->actAsGuest();
        $this->solve('c01-n01-primer-vistazo');
        $this->solve('c01-n02-sin-apodo');
        $url = route('play.submit', 'c01-n03-cuantas-en-el-bosque');
        $sql = self::SOLUTIONS['c01-n03-cuantas-en-el-bosque'];

        $this->postJson($url, ['sql' => $sql, 'predicted' => 5])->assertJsonPath('stars', 2);
        $this->postJson($url, ['sql' => $sql, 'predicted' => 2])->assertJsonPath('stars', 2)->assertJsonPath('xpGained', 0);

        $this->assertPage($this->inertiaGet(route('play.level', 'c01-n03-cuantas-en-el-bosque')), 'play/Level')
            ->where('progress.predicted', 5);
    }

    public function test_predict_levels_hide_the_diff_until_a_prediction_is_fixed(): void
    {
        $this->actAsGuest();
        $this->solve('c01-n01-primer-vistazo');
        $this->solve('c01-n02-sin-apodo');
        $url = route('play.submit', 'c01-n03-cuantas-en-el-bosque');
        $wrong = 'SELECT nombre FROM criaturas WHERE 0';

        $this->postJson($url, ['sql' => $wrong])->assertJsonPath('mismatch', 'missing_rows')->assertJsonPath('diff', null);
        $this->postJson($url, ['sql' => $wrong, 'predicted' => 1])->assertJsonPath('diff.missingCount', 2);
    }

    public function test_a_sandbox_crash_is_a_normal_failed_attempt_without_details(): void
    {
        $this->actAsGuest();
        $this->app->instance(SandboxRunner::class, new SandboxRunner(base_path('tests/Fixtures/sandbox-crash.php')));

        $response = $this->postJson(route('play.submit', 'c01-n01-primer-vistazo'), ['sql' => 'SELECT nombre FROM criaturas'])
            ->assertOk()
            ->assertJsonPath('correct', false)
            ->assertJsonPath('mismatch', 'too_large')
            ->assertJsonPath('error', null);

        $this->assertStringNotContainsString('sandbox-crash', (string) $response->getContent());
        $this->assertSame(1, Attempt::query()->count());
    }

    public function test_a_second_submission_while_one_is_running_is_rejected(): void
    {
        $player = $this->actAsGuest();
        $lock = Cache::lock("refugio:sandbox:player:{$player->id}", 10);
        $lock->get();

        try {
            $this->postJson(route('play.submit', 'c01-n01-primer-vistazo'), ['sql' => 'SELECT nombre FROM criaturas'])
                ->assertStatus(409);
        } finally {
            $lock->release();
        }
    }

    public function test_locked_levels_reject_submissions(): void
    {
        $this->actAsGuest();

        $this->postJson(route('play.submit', 'c02-n01-de-mayor-a-menor'), ['sql' => 'SELECT 1'])->assertForbidden();
        $this->postJson(route('play.hint', 'c02-n01-de-mayor-a-menor'))->assertForbidden();
    }

    public function test_the_submission_limit_is_per_player_not_per_ip(): void
    {
        $this->actAsGuest();
        $url = route('play.submit', 'c01-n01-primer-vistazo');

        foreach (range(1, 20) as $ignored) {
            $this->postJson($url, ['sql' => ['not', 'a', 'string']])->assertUnprocessable();
        }

        // Same IP, another player: a whole classroom behind one NAT can keep playing.
        $this->actAsGuest();
        $this->postJson($url, ['sql' => 'SELECT nombre FROM criaturas'])->assertOk();
    }

    public function test_submissions_are_throttled_to_20_per_minute(): void
    {
        $this->actAsGuest();
        $url = route('play.submit', 'c01-n01-primer-vistazo');

        // Invalid payloads are cheap (no sandbox run) but still count for the limiter.
        foreach (range(1, 20) as $ignored) {
            $this->postJson($url, ['sql' => ['not', 'a', 'string']])->assertUnprocessable();
        }

        $this->postJson($url, ['sql' => 'SELECT nombre FROM criaturas'])->assertTooManyRequests();
    }

    public function test_hints_unlock_in_order_and_stop_at_the_last_one(): void
    {
        $this->actAsGuest();
        $url = route('play.hint', 'c01-n01-primer-vistazo');

        $this->postJson($url)->assertOk()->assertExactJson([
            'hint' => 'Empieza con SELECT.', 'index' => 0, 'hintsUsed' => 1, 'hintsTotal' => 3,
        ]);
        $this->postJson($url)->assertJsonPath('index', 1)->assertJsonPath('hint', 'La tabla es criaturas.');
        $this->postJson($url)->assertJsonPath('index', 2)->assertJsonPath('hintsUsed', 3);
        $this->postJson($url)->assertJsonPath('index', 2)->assertJsonPath('hintsUsed', 3);
    }
}
