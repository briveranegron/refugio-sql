// Runs one cancellable, pausable GSAP "task" at a time (a step animation or a
// pause between steps). Every animation of a task lives in its own
// gsap.context, so cancelling or finishing a task reverts all inline styles and
// the stage falls back to whatever the committed Snapshot renders.

import gsap from 'gsap';
import { onBeforeUnmount, ref, watch } from 'vue';
import type { Ref } from 'vue';

export class Cancelled extends Error {
    constructor() {
        super('visualizer step cancelled');
    }
}

export const isCancelled = (error: unknown): boolean =>
    error instanceof Cancelled;

export type TaskHandle = {
    /** Throws Cancelled if this task is no longer the current one. */
    guard(): void;
    play(build: (tl: gsap.core.Timeline) => void): Promise<void>;
};

export function useStepRunner(speed: Ref<number>) {
    const frozen = ref(false);
    let taskId = 0;
    let context: gsap.Context | null = null;
    let active: gsap.core.Timeline | null = null;
    let rejectActive: ((error: Cancelled) => void) | null = null;

    function cancel(): void {
        taskId++;
        active?.kill();
        active = null;
        rejectActive?.(new Cancelled());
        rejectActive = null;
        context?.revert();
        context = null;
        frozen.value = false;
    }

    /** Starts a new task scoped to `scope`, cancelling the previous one. */
    function begin(scope: HTMLElement): TaskHandle {
        cancel();
        const id = taskId;
        const ctx = gsap.context(() => {}, scope);
        context = ctx;

        const guard = (): void => {
            if (id !== taskId) {
                throw new Cancelled();
            }
        };

        const play = (
            build: (tl: gsap.core.Timeline) => void,
        ): Promise<void> => {
            guard();

            return new Promise<void>((resolve, reject) => {
                const tl = ctx.add(() => {
                    const timeline = gsap.timeline({ paused: true });
                    build(timeline);

                    return timeline;
                });

                if (tl.duration() === 0) {
                    tl.progress(1);
                    resolve();

                    return;
                }

                tl.eventCallback('onComplete', () => {
                    active = null;
                    rejectActive = null;
                    resolve();
                });
                active = tl;
                rejectActive = reject;
                tl.timeScale(speed.value);

                if (!frozen.value) {
                    tl.play();
                }
            });
        };

        return { guard, play };
    }

    /** Ends the current task normally: inline animation styles are reverted. */
    function end(handle: TaskHandle): void {
        try {
            handle.guard();
        } catch {
            return;
        }

        context?.revert();
        context = null;
        active = null;
        rejectActive = null;
    }

    function freeze(): void {
        frozen.value = true;
        active?.pause();
    }

    function unfreeze(): void {
        frozen.value = false;
        active?.resume();
    }

    watch(speed, (value) => active?.timeScale(value));
    onBeforeUnmount(cancel);

    return { begin, end, cancel, freeze, unfreeze, frozen };
}
