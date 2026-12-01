<?php

namespace Tests\Feature\Play;

use App\Http\Middleware\EnsurePlayer;
use App\Models\Player;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\Feature\Play\Concerns\PlaysFixtureLevels;
use Tests\TestCase;

class EnsurePlayerTest extends TestCase
{
    use PlaysFixtureLevels, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->syncFixtureLevels();
    }

    public function test_a_new_visitor_gets_a_guest_player_and_cookie(): void
    {
        $response = $this->inertiaGet(route('play.map'))->assertOk();

        $cookie = $response->getCookie(EnsurePlayer::COOKIE, decrypt: true, unserialize: false);
        $this->assertNotNull($cookie);
        $this->assertTrue(Str::isUuid((string) $cookie->getValue()));
        $this->assertTrue($cookie->isHttpOnly());

        // Nothing is stored until the first write.
        $this->assertSame(0, Player::query()->count());

        $this->withCredentials()->withCookie(EnsurePlayer::COOKIE, (string) $cookie->getValue());
        $this->postJson(route('play.hint', 'c01-n01-primer-vistazo'))->assertOk();

        $this->assertDatabaseHas('players', ['guest_token' => $cookie->getValue(), 'user_id' => null]);
        $this->assertSame(1, Player::query()->count());
    }

    public function test_crawlers_without_cookies_do_not_create_players(): void
    {
        foreach (range(1, 5) as $ignored) {
            $this->inertiaGet(route('play.map'))->assertOk();
            $this->call('HEAD', route('play.level', 'c01-n01-primer-vistazo'))->assertOk();
        }

        $this->assertSame(0, Player::query()->count());
    }

    public function test_idle_guests_are_pruned(): void
    {
        $idle = Player::query()->create(['guest_token' => (string) Str::uuid()]);
        $playing = $this->actAsGuest();
        $this->postJson(route('play.hint', 'c01-n01-primer-vistazo'))->assertOk();
        Player::query()->update(['updated_at' => now()->subDays(Player::IDLE_GUEST_DAYS + 1)]);

        $this->artisan('model:prune', ['--model' => [Player::class]])->assertSuccessful();

        $this->assertModelMissing($idle);
        $this->assertModelExists($playing);
    }

    public function test_a_returning_guest_keeps_the_same_player(): void
    {
        $player = $this->actAsGuest();

        $response = $this->inertiaGet(route('play.map'))->assertOk();

        $response->assertCookieMissing(EnsurePlayer::COOKIE);
        $this->assertSame(1, Player::query()->count());
        $this->assertSame($player->id, Player::query()->value('id'));
    }

    public function test_an_unknown_or_forged_cookie_gets_a_fresh_guest(): void
    {
        $this->withCookie(EnsurePlayer::COOKIE, 'not-a-uuid');

        $this->inertiaGet(route('play.map'))->assertOk()->assertCookie(EnsurePlayer::COOKIE);

        $this->assertSame(0, Player::query()->count());
    }

    public function test_signing_in_claims_the_guest_progress(): void
    {
        $guest = $this->actAsGuest();
        $this->solve('c01-n01-primer-vistazo');

        $user = User::factory()->create();
        $this->assertPage($this->actingAs($user)->inertiaGet(route('play.map')), 'play/Map')
            ->where('player.isGuest', false)
            ->where('player.solved', 1);

        $guest->refresh();
        $this->assertSame($user->id, $guest->user_id);
        $this->assertNull($guest->guest_token);
    }

    public function test_a_user_with_a_player_keeps_it(): void
    {
        $user = User::factory()->create();
        $own = Player::query()->create(['user_id' => $user->id, 'xp' => 50]);
        $this->actAsGuest();

        $this->assertPage($this->actingAs($user)->inertiaGet(route('play.map')), 'play/Map')
            ->where('player.xp', 50);

        $this->assertSame(2, Player::query()->count());
        $this->assertSame($user->id, $own->refresh()->user_id);
    }
}
