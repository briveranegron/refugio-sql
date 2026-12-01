<?php

namespace App\Domain\Sql\Sandbox;

use Closure;
use Illuminate\Contracts\Cache\Lock;
use Illuminate\Support\Facades\Cache;

/**
 * Bounds how many sandbox processes run at once: one per player and a few for the whole server.
 * Locks live in the cache store, so they are shared by every PHP worker.
 */
class SandboxGate
{
    /** Longer than the worst case of one evaluation (timeout + visible-only rerun + process start). */
    private const LOCK_SECONDS = 10;

    public function __construct(private readonly int $slots = 4) {}

    /**
     * @template TResult
     *
     * @param  Closure(): TResult  $work
     * @return TResult
     *
     * @throws SandboxBusyException
     */
    public function forPlayer(int|string $playerKey, Closure $work): mixed
    {
        $playerLock = Cache::lock("refugio:sandbox:player:{$playerKey}", self::LOCK_SECONDS);

        if (! $playerLock->get()) {
            throw SandboxBusyException::player();
        }

        try {
            $slot = $this->acquireSlot() ?? throw SandboxBusyException::server();

            try {
                return $work();
            } finally {
                $slot->release();
            }
        } finally {
            $playerLock->release();
        }
    }

    private function acquireSlot(): ?Lock
    {
        foreach (range(1, max(1, $this->slots)) as $index) {
            $lock = Cache::lock("refugio:sandbox:slot:{$index}", self::LOCK_SECONDS);

            if ($lock->get()) {
                return $lock;
            }
        }

        return null;
    }
}
