<?php

namespace Tests\Feature\Play\Concerns;

use App\Http\Middleware\EnsurePlayer;
use App\Http\Middleware\HandleInertiaRequests;
use App\Models\Player;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Testing\Fluent\AssertableJson;
use Illuminate\Testing\TestResponse;

/**
 * Syncs the mini content set in tests/Fixtures/content and helps acting as a guest player.
 */
trait PlaysFixtureLevels
{
    /** Correct answers for every fixture level, in play order. */
    protected const SOLUTIONS = [
        'c01-n01-primer-vistazo' => 'SELECT nombre FROM dragones',
        'c01-n02-sin-apodo' => 'SELECT nombre FROM dragones WHERE apodo IS NULL',
        'c01-n03-cuantas-en-el-bosque' => "SELECT nombre FROM dragones WHERE nido = 'bosque'",
        'c02-n01-de-mayor-a-menor' => 'SELECT nombre, peso_kg FROM dragones ORDER BY peso_kg DESC',
    ];

    protected function fixturePath(): string
    {
        return base_path('tests/Fixtures/content');
    }

    protected function syncFixtureLevels(): void
    {
        config(['refugio.content_path' => $this->fixturePath()]);
        $this->withoutVite(); // pages may not be in the built manifest yet

        $this->artisan('levels:sync')->assertSuccessful();
    }

    protected function actAsGuest(): Player
    {
        $player = Player::query()->create(['guest_token' => (string) Str::uuid()]);
        // withCredentials(): JSON requests only carry cookies when asked to.
        $this->withCredentials()->withCookie(EnsurePlayer::COOKIE, (string) $player->guest_token);

        return $player;
    }

    /**
     * GET as an Inertia visit: the page object comes back as JSON, so the test does not depend on
     * the Vite build (other agents rebuild it in parallel).
     */
    protected function inertiaGet(string $uri): TestResponse
    {
        $version = (string) app(HandleInertiaRequests::class)->version(Request::create('/'));

        return $this->get($uri, ['X-Inertia' => 'true', 'X-Inertia-Version' => $version]);
    }

    /** Asserts an Inertia JSON visit rendered $component and returns its props for fluent assertions. */
    protected function assertPage(TestResponse $response, string $component): AssertableJson
    {
        $response->assertOk()->assertHeader('X-Inertia', 'true')->assertJsonPath('component', $component);

        return AssertableJson::fromArray($response->json('props'));
    }

    protected function solve(string $slug): void
    {
        $this->postJson(route('play.submit', $slug), ['sql' => self::SOLUTIONS[$slug]])
            ->assertOk()
            ->assertJsonPath('correct', true);
    }

    /**
     * Fails if any secret key or hidden value appears anywhere in the data.
     *
     * @param  array<mixed>  $data
     * @param  list<string>  $secrets  extra strings that must not appear (e.g. a solution)
     */
    protected function assertNoSecrets(array $data, array $secrets = []): void
    {
        $json = (string) json_encode($data, JSON_UNESCAPED_UNICODE);

        foreach (['solution', 'expected', 'hidden', 'hidden_setups', 'tests', 'watch', 'reject', 'accept', 'reveals'] as $key) {
            $key = "\"{$key}\":";
            $this->assertStringNotContainsString($key, $json, "Props leak the key {$key}");
        }

        foreach ($secrets as $secret) {
            $this->assertStringNotContainsString($secret, $json, 'Props leak a secret');
        }

        // Creatures that exist only in the hidden datasets.
        foreach (['Liquen', 'Raíz', 'Ascua', 'Trueno'] as $hiddenName) {
            $this->assertStringNotContainsString($hiddenName, $json, 'Props leak hidden data');
        }
    }
}
