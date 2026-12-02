// What the characters notice: where the pointer is (their eyes follow it) and
// whether the player is still around (they doze off after a while without any
// interaction). One set of window listeners shared by every sprite, installed
// only while somebody listens.

export type GazeWatcher = {
    /** Read layout (bounding boxes) for this frame. */
    measure: () => void;
    /** Write: aim at the pointer (client coordinates). */
    aim: (clientX: number, clientY: number) => void;
};

const watchers = new Set<GazeWatcher>();
const wakers = new Set<() => void>();

let pointerX = 0;
let pointerY = 0;
let hasPointer = false;
let frame = 0;
let lastActivity = typeof performance !== 'undefined' ? performance.now() : 0;
let lastWakeCall = 0;
let listening = false;

function now(): number {
    return performance.now();
}

function flush(): void {
    frame = 0;

    if (!hasPointer) {
        return;
    }

    // All reads first, then all writes: no layout thrashing.
    watchers.forEach((watcher) => watcher.measure());
    watchers.forEach((watcher) => watcher.aim(pointerX, pointerY));
}

function schedule(): void {
    if (!frame && watchers.size > 0) {
        frame = window.requestAnimationFrame(flush);
    }
}

function markActive(): void {
    const t = now();
    lastActivity = t;

    // Waking is cheap but there is no need to do it on every pointer event.
    if (t - lastWakeCall > 250) {
        lastWakeCall = t;
        wakers.forEach((wake) => wake());
    }
}

function onPointerMove(event: PointerEvent): void {
    pointerX = event.clientX;
    pointerY = event.clientY;
    hasPointer = true;
    markActive();
    schedule();
}

function onActive(): void {
    markActive();
}

function listen(): void {
    if (listening || typeof window === 'undefined') {
        return;
    }

    listening = true;
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerMove, { passive: true });
    window.addEventListener('keydown', onActive, { passive: true });
    window.addEventListener('wheel', onActive, { passive: true });
    window.addEventListener('scroll', onActive, { passive: true });
}

function unlisten(): void {
    if (!listening || watchers.size > 0 || wakers.size > 0) {
        return;
    }

    listening = false;
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerdown', onPointerMove);
    window.removeEventListener('keydown', onActive);
    window.removeEventListener('wheel', onActive);
    window.removeEventListener('scroll', onActive);

    if (frame) {
        window.cancelAnimationFrame(frame);
        frame = 0;
    }
}

/** Follow the pointer; returns the unsubscribe function. */
export function watchPointer(watcher: GazeWatcher): () => void {
    watchers.add(watcher);
    listen();
    schedule();

    return () => {
        watchers.delete(watcher);
        unlisten();
    };
}

/** Called (throttled) on any player activity; returns the unsubscribe function. */
export function onPlayerActivity(wake: () => void): () => void {
    wakers.add(wake);
    listen();

    return () => {
        wakers.delete(wake);
        unlisten();
    };
}

/** Milliseconds since the player last moved, clicked, typed or scrolled. */
export function idleMs(): number {
    return now() - lastActivity;
}
