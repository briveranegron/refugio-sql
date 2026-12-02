<?php

namespace App\Domain\Progress;

/**
 * The keeper's rank, by XP: Semilla (0) → Brote (60) → Farolillo (170) → Luz del Valle (400).
 * The top rank comes in the last chapter (17 levels give at most 510 XP), not halfway through.
 */
final class Rank
{
    /** @var list<array{key: string, title: string, from: int}> ascending by XP */
    public const RANKS = [
        ['key' => 'semilla', 'title' => 'Semilla', 'from' => 0],
        ['key' => 'brote', 'title' => 'Brote', 'from' => 60],
        ['key' => 'farolillo', 'title' => 'Farolillo', 'from' => 170],
        ['key' => 'luz', 'title' => 'Luz del Valle', 'from' => 400],
    ];

    /** @return array{key: string, title: string, nextAt: int|null} nextAt: XP of the next rank, null at the top */
    public static function forXp(int $xp): array
    {
        $current = self::RANKS[0];
        $nextAt = null;

        foreach (self::RANKS as $rank) {
            if ($xp >= $rank['from']) {
                $current = $rank;
                $nextAt = null;
            } else {
                $nextAt = $rank['from'];
                break;
            }
        }

        return ['key' => $current['key'], 'title' => $current['title'], 'nextAt' => $nextAt];
    }
}
