import { play } from '../audio/sfx';
import type { SfxName } from '../audio/sfx';

export type { SfxName };

/** Plays an effect; sound is decoration, so a failure never breaks the scene. */
export function sfx(name: SfxName): void {
    try {
        play(name);
    } catch {
        // Audio blocked or unavailable.
    }
}
