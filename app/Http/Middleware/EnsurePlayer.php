<?php

namespace App\Http\Middleware;

use App\Models\Player;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Cookie;
use Symfony\Component\HttpFoundation\Response;

/**
 * Makes sure every play request has a Player.
 *
 * - Signed-in user: their player; if they have none yet, the guest player from the cookie is
 *   claimed (keeping its progress), otherwise a new one is created.
 * - Guest: the player of the refugio_guest cookie. A visitor without one gets a fresh UUID cookie
 *   and an unsaved player; the row is only stored on the first write (a submission or a hint), so
 *   crawlers and one-off visits leave nothing behind.
 */
class EnsurePlayer
{
    public const COOKIE = 'refugio_guest';

    public const ATTRIBUTE = 'player';

    private const COOKIE_MINUTES = 60 * 24 * 365;

    public function handle(Request $request, Closure $next): Response
    {
        $guestToken = $this->validToken($request->cookie(self::COOKIE));
        $user = $request->user();
        $newToken = null;

        if ($user !== null) {
            $player = $this->playerForUser((int) $user->getAuthIdentifier(), $guestToken);
        } else {
            $token = $guestToken ?? $newToken = (string) Str::uuid();
            $player = $this->guestPlayer($token, persist: ! $request->isMethodSafe());
        }

        $request->attributes->set(self::ATTRIBUTE, $player);

        $response = $next($request);

        if ($newToken !== null) {
            $response->headers->setCookie(Cookie::create(
                name: self::COOKIE,
                value: $newToken,
                expire: now()->addMinutes(self::COOKIE_MINUTES),
                secure: $request->isSecure(),
                httpOnly: true,
                sameSite: Cookie::SAMESITE_LAX,
            ));
        }

        return $response;
    }

    public static function player(Request $request): Player
    {
        $player = $request->attributes->get(self::ATTRIBUTE);

        if (! $player instanceof Player) {
            throw new \LogicException('EnsurePlayer middleware is missing on this route.');
        }

        return $player;
    }

    /**
     * Who to count a rate limit against: the signed-in user, else the guest cookie. Requests without
     * a guest cookie (each one would get a new player) share one key per IP.
     */
    public static function rateLimitKey(Request $request): string
    {
        $user = $request->user();

        if ($user !== null) {
            return 'user:'.$user->getAuthIdentifier();
        }

        $token = $request->cookie(self::COOKIE);

        return is_string($token) && Str::isUuid($token) ? "guest:{$token}" : 'anonymous:'.$request->ip();
    }

    private function playerForUser(int $userId, ?string $guestToken): Player
    {
        $player = Player::query()->where('user_id', $userId)->first();

        if ($player !== null) {
            return $player;
        }

        $guest = $guestToken !== null
            ? Player::query()->where('guest_token', $guestToken)->whereNull('user_id')->first()
            : null;

        if ($guest !== null) {
            $guest->forceFill(['user_id' => $userId, 'guest_token' => null])->save();

            return $guest;
        }

        return Player::query()->create(['user_id' => $userId]);
    }

    private function guestPlayer(string $token, bool $persist): Player
    {
        $player = Player::query()->where('guest_token', $token)->whereNull('user_id')->first();

        if ($player !== null) {
            return $player;
        }

        return $persist
            ? Player::query()->createOrFirst(['guest_token' => $token])
            : new Player(['guest_token' => $token]);
    }

    private function validToken(mixed $value): ?string
    {
        return is_string($value) && Str::isUuid($value) ? $value : null;
    }
}
