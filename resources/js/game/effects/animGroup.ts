import type { gsap } from 'gsap';

type Anim = gsap.core.Animation;

/**
 * Keeps the live GSAP animations of one component so they can be paused
 * together (scene off-screen) and killed on unmount. Finished animations
 * leave their parent timeline and are swept away.
 */
export class AnimGroup {
    private readonly live = new Set<Anim>();
    private paused = false;

    track<T extends Anim>(anim: T): T {
        this.sweep();
        this.live.add(anim);

        if (this.paused) {
            anim.pause();
        }

        return anim;
    }

    get isPaused(): boolean {
        return this.paused;
    }

    setPaused(paused: boolean): void {
        if (paused === this.paused) {
            return;
        }

        this.paused = paused;
        this.sweep();
        this.live.forEach((anim) => (paused ? anim.pause() : anim.resume()));
    }

    /** Kills and restores the animated properties to their starting values. */
    revert(): void {
        this.live.forEach((anim) => anim.revert());
        this.live.clear();
    }

    kill(): void {
        this.live.forEach((anim) => anim.kill());
        this.live.clear();
    }

    private sweep(): void {
        for (const anim of this.live) {
            if (!anim.parent) {
                this.live.delete(anim);
            }
        }
    }
}
