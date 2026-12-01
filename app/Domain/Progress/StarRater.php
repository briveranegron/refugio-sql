<?php

namespace App\Domain\Progress;

use App\Domain\Levels\LevelType;

/**
 * Stars for a correct attempt (contract):
 *   1 for solving, +1 without hints, +1 with at most 2 failed attempts
 *   (in predict levels the last star is for a correct row-count prediction instead; $predicted is
 *   the prediction fixed by the player's first submission, never the one of the current attempt).
 */
class StarRater
{
    public const MAX_STARS = 3;

    private const MAX_FAILED_ATTEMPTS = 2;

    public function rate(
        LevelType $type,
        int $hintsUsed,
        int $failedAttempts,
        ?int $predicted = null,
        int $expectedRowCount = 0,
    ): int {
        $stars = 1;

        if ($hintsUsed === 0) {
            $stars++;
        }

        $bonus = $type === LevelType::Predict
            ? $predicted !== null && $predicted === $expectedRowCount
            : $failedAttempts <= self::MAX_FAILED_ATTEMPTS;

        return $bonus ? $stars + 1 : $stars;
    }
}
