import { play, playLanding } from '../audio/sfx';
import type { PlayOptions, SfxName } from '../audio/sfx';

export type { PlayOptions, SfxName };

/** Plays an effect; sound is decoration, so a failure never breaks the scene. */
export function sfx(name: SfxName, options?: PlayOptions): void {
    try {
        play(name, options);
    } catch {
        // Audio blocked or unavailable.
    }
}

/** Landing thump ('hop' / 'hop2' alternating, rate-limited). */
export function sfxLanding(options?: PlayOptions): void {
    try {
        playLanding(options);
    } catch {
        // Audio blocked or unavailable.
    }
}

const lastByKey = new Map<string, number>();

/**
 * Plays `name` only if this `key` has been quiet for `gapMs` (shared by every
 * caller): ambient sounds (sneezes…) of many dragons never pile up.
 */
export function sfxRarely(
    key: string,
    gapMs: number,
    name: SfxName,
    options?: PlayOptions,
): void {
    const now =
        typeof performance !== 'undefined' ? performance.now() : Date.now();

    if (now - (lastByKey.get(key) ?? -Infinity) < gapMs) {
        return;
    }

    lastByKey.set(key, now);
    sfx(name, options);
}
