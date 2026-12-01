// Player ranks (REDISENO.md §6). The server sends `player.rank`; these
// thresholds let the UI draw progress inside the current rank and fall back
// gracefully when an older payload has no rank yet.

import type { PlayerSummary } from '../types';

export type RankKey = 'semilla' | 'brote' | 'farolillo' | 'luz';

export type RankInfo = {
    key: RankKey;
    title: string;
    nextAt: number | null;
};

export const RANKS: readonly { key: RankKey; title: string; from: number }[] = [
    { key: 'semilla', title: 'Semilla', from: 0 },
    { key: 'brote', title: 'Brote', from: 60 },
    { key: 'farolillo', title: 'Farolillo', from: 150 },
    { key: 'luz', title: 'Luz del Valle', from: 300 },
];

/** Player summary as the v2 backend sends it (extra fields optional here). */
export type PlayerSummaryV2 = PlayerSummary & {
    rank?: RankInfo;
    discovered?: number;
    totalSpecies?: number;
};

export function rankForXp(xp: number): RankInfo {
    let index = 0;

    RANKS.forEach((rank, i) => {
        if (xp >= rank.from) {
            index = i;
        }
    });

    const next = RANKS[index + 1];

    return {
        key: RANKS[index].key,
        title: RANKS[index].title,
        nextAt: next ? next.from : null,
    };
}

export function rankOf(player: PlayerSummaryV2): RankInfo {
    return player.rank ?? rankForXp(player.xp);
}

/** XP where a rank starts. */
export function rankStart(key: RankKey): number {
    return RANKS.find((rank) => rank.key === key)?.from ?? 0;
}

/** 0..1 progress from the current rank towards the next one. */
export function rankProgress(xp: number, rank: RankInfo): number {
    if (rank.nextAt === null) {
        return 1;
    }

    const start = rankStart(rank.key);
    const span = Math.max(1, rank.nextAt - start);

    return Math.min(1, Math.max(0, (xp - start) / span));
}
