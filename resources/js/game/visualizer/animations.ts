// GSAP choreography for each visualizer step. The stage (ExecutionVisualizer)
// provides a StageHost; these functions only move DOM that Vue already rendered
// and ask the host to commit the next Snapshot when the layout must change.
// Only transform and opacity are animated.

import gsap from 'gsap';
import { Flip } from 'gsap/Flip';
import type { Frame, Snapshot, WhereDetail } from './frames';
import type { Verdict } from './trace';

gsap.registerPlugin(Flip);

export interface StageHost {
    readonly reduced: boolean;
    /** Rendered row elements, in display order. */
    rows(): HTMLElement[];
    /** Header cells and row cells. */
    cells(): HTMLElement[];
    rowsContainer(): HTMLElement;
    scanner(): HTMLElement;
    cutLine(): HTMLElement;
    /** ORDER BY direction arrows (one per sort term). */
    orderArrows(): HTMLElement[];
    /** Render a snapshot and wait for the DOM. Throws if the run was cancelled. */
    commit(snapshot: Snapshot): Promise<void>;
    /** Show a WHERE verdict on a row while the scanner passes. */
    mark(rid: number, verdict: Verdict): void;
    /** Build a paused timeline inside the stage's gsap context and play it to the end. */
    play(build: (tl: gsap.core.Timeline) => void): Promise<void>;
}

const ridOf = (el: HTMLElement): number => Number(el.dataset.rid);

const fadeIn = (els: Element[]): gsap.core.Tween =>
    gsap.fromTo(els, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.25 });

/** Moves the stage to `snapshot` with a short Flip (or a fade with reduced motion). */
export async function transitionTo(
    host: StageHost,
    snapshot: Snapshot,
): Promise<void> {
    const state = Flip.getState(host.rows());
    await host.commit(snapshot);

    await host.play((tl) => {
        if (host.reduced) {
            tl.fromTo(
                host.rowsContainer(),
                { autoAlpha: 0.4 },
                { autoAlpha: 1, duration: 0.2 },
            );

            return;
        }

        tl.add(
            Flip.from(state, {
                targets: host.rows(),
                duration: 0.35,
                ease: 'power2.out',
                onEnter: fadeIn,
            }),
        );
    });
}

export async function animateFrame(
    host: StageHost,
    frame: Frame,
): Promise<void> {
    switch (frame.detail.kind) {
        case 'from':
            return animateFrom(host, frame);
        case 'where':
            return animateWhere(host, frame, frame.detail);
        case 'select':
            return animateSelect(
                host,
                frame,
                frame.detail.removedKeys,
                frame.detail.projected,
                frame.detail.duplicates,
            );
        case 'order':
            return animateOrder(host, frame);
        case 'limit':
            return animateLimit(host, frame, frame.detail.end);
    }
}

// ---- FROM: rows arrive one after another ----------------------------------

async function animateFrom(host: StageHost, frame: Frame): Promise<void> {
    await host.commit(frame.after);
    const rows = host.rows();

    if (rows.length === 0) {
        return;
    }

    await host.play((tl) => {
        tl.from(rows, {
            autoAlpha: 0,
            y: host.reduced ? 0 : 18,
            duration: host.reduced ? 0.2 : 0.35,
            stagger: host.reduced ? 0 : 0.05,
            ease: 'power2.out',
        });
    });
}

// ---- WHERE: the sieve ------------------------------------------------------

async function animateWhere(
    host: StageHost,
    frame: Frame,
    detail: WhereDetail,
): Promise<void> {
    const rows = host.rows();

    await host.play((tl) => {
        const scanner = host.scanner();

        if (host.reduced) {
            tl.call(() => {
                rows.forEach((el) =>
                    host.mark(ridOf(el), detail.verdicts[ridOf(el)]),
                );
            });
            tl.to({}, { duration: 1.2 });

            return;
        }

        const first = rows[0];

        if (first) {
            tl.set(scanner, {
                autoAlpha: 1,
                y: first.offsetTop,
                height: first.offsetHeight,
            });
        }

        for (const el of rows) {
            const rid = ridOf(el);
            const badge = el.querySelector('.viz-badge');
            tl.to(scanner, {
                y: el.offsetTop,
                duration: 0.18,
                ease: 'power1.inOut',
            });
            tl.call(() => host.mark(rid, detail.verdicts[rid]));

            if (badge) {
                tl.fromTo(
                    badge,
                    { scale: 0.3 },
                    { scale: 1, duration: 0.25, ease: 'back.out(3)' },
                );
            }
        }

        tl.to(scanner, { autoAlpha: 0, duration: 0.2 });
        tl.to({}, { duration: detail.counts.unknown > 0 ? 1.4 : 0.6 });
    });

    const leaving = rows.filter((el) => detail.verdicts[ridOf(el)] !== 'pass');
    const staying = rows.filter((el) => detail.verdicts[ridOf(el)] === 'pass');

    if (leaving.length > 0) {
        await host.play((tl) => {
            tl.to(leaving, {
                autoAlpha: 0,
                y: host.reduced ? 0 : 42,
                rotation: host.reduced
                    ? 0
                    : (i: number) => (i % 2 === 0 ? -4 : 4),
                duration: host.reduced ? 0.2 : 0.5,
                stagger: host.reduced ? 0 : 0.04,
                ease: 'power2.in',
            });
        });
    }

    const state = Flip.getState(staying);
    await host.commit(frame.after);
    await host.play((tl) => {
        if (host.reduced) {
            tl.from(host.rows(), { autoAlpha: 0.5, duration: 0.2 });

            return;
        }

        tl.add(
            Flip.from(state, {
                targets: host.rows(),
                duration: 0.5,
                ease: 'power2.inOut',
                onEnter: fadeIn,
            }),
        );
    });
}

// ---- SELECT: columns fold away, DISTINCT merges duplicates ---------------

async function animateSelect(
    host: StageHost,
    frame: Frame,
    removedKeys: string[],
    projected: Snapshot,
    duplicates: number[],
): Promise<void> {
    const removed = host
        .cells()
        .filter((el) => removedKeys.includes(el.dataset.col ?? ''));

    if (removed.length > 0) {
        await host.play((tl) => {
            tl.to(removed, {
                autoAlpha: 0,
                scaleX: host.reduced ? 1 : 0,
                transformOrigin: 'left center',
                duration: host.reduced ? 0.2 : 0.4,
                ease: 'power2.in',
            });
        });
    }

    const cellState = Flip.getState(host.cells());
    await host.commit(projected);
    await host.play((tl) => {
        if (host.reduced) {
            tl.from(host.cells(), { autoAlpha: 0.5, duration: 0.2 });

            return;
        }

        tl.add(
            Flip.from(cellState, {
                targets: host.cells(),
                duration: 0.5,
                ease: 'power2.inOut',
                onEnter: (els) =>
                    gsap.fromTo(
                        els,
                        {
                            autoAlpha: 0,
                            scaleX: 0,
                            transformOrigin: 'left center',
                        },
                        { autoAlpha: 1, scaleX: 1, duration: 0.35 },
                    ),
            }),
        );
    });

    if (duplicates.length === 0) {
        if (frame.after !== projected) {
            await host.commit(frame.after);
        }

        return;
    }

    const dupEls = host.rows().filter((el) => duplicates.includes(ridOf(el)));

    await host.play((tl) => {
        tl.to(dupEls, {
            autoAlpha: 0,
            scaleY: host.reduced ? 1 : 0.4,
            duration: host.reduced ? 0.2 : 0.45,
            stagger: host.reduced ? 0 : 0.05,
            ease: 'power2.in',
        });
    });

    const rowState = Flip.getState(
        host.rows().filter((el) => !duplicates.includes(ridOf(el))),
    );
    await host.commit(frame.after);
    await host.play((tl) => {
        if (host.reduced) {
            return;
        }

        tl.add(
            Flip.from(rowState, {
                targets: host.rows(),
                duration: 0.45,
                ease: 'power2.inOut',
                onEnter: fadeIn,
            }),
        );
    });
}

// ---- ORDER BY: rows swap places along a small arc -------------------------

async function animateOrder(host: StageHost, frame: Frame): Promise<void> {
    const oldIndex = new Map(frame.before.rids.map((rid, i) => [rid, i]));
    const newIndex = new Map(frame.after.rids.map((rid, i) => [rid, i]));

    const arrows = host.orderArrows();

    await host.play((tl) => {
        if (arrows.length === 0) {
            return;
        }

        tl.fromTo(
            arrows,
            { rotation: -90, autoAlpha: 0 },
            {
                rotation: (_i: number, el: HTMLElement) =>
                    el.dataset.direction === 'desc' ? 180 : 0,
                autoAlpha: 1,
                duration: host.reduced ? 0.2 : 0.6,
                ease: 'back.out(2)',
                stagger: 0.15,
            },
        );
    });

    const state = Flip.getState(host.rows());
    await host.commit(frame.after);
    await host.play((tl) => {
        if (host.reduced) {
            tl.from(host.rows(), { autoAlpha: 0.4, duration: 0.2 });

            return;
        }

        tl.add(
            Flip.from(state, {
                targets: host.rows(),
                duration: 0.9,
                ease: 'power2.inOut',
                onEnter: fadeIn,
            }),
            0,
        );

        for (const el of host.rows()) {
            const rid = ridOf(el);
            const delta = (newIndex.get(rid) ?? 0) - (oldIndex.get(rid) ?? 0);
            const inner = el.querySelector('.viz-row-inner');

            if (delta === 0 || !inner) {
                continue;
            }

            // Rows going up swing right, rows going down swing left: an arc, not a slide.
            const swing =
                Math.min(64, 14 + Math.abs(delta) * 6) * (delta < 0 ? 1 : -1);
            tl.to(
                inner,
                {
                    x: swing,
                    duration: 0.45,
                    yoyo: true,
                    repeat: 1,
                    ease: 'sine.inOut',
                },
                0,
            );
        }
    });
}

// ---- LIMIT / OFFSET: a cut line slides down -------------------------------

async function animateLimit(
    host: StageHost,
    frame: Frame,
    end: number,
): Promise<void> {
    const rows = host.rows();
    const cut = frame.after.cut;
    const outside = rows.filter(
        (_el, i) => cut !== null && (i < cut.start || i >= cut.end),
    );
    const lastKept = rows[Math.min(end, rows.length) - 1];
    const container = host.rowsContainer();
    const target = lastKept
        ? lastKept.offsetTop + lastKept.offsetHeight + 2
        : end === 0
          ? 0
          : container.offsetHeight;

    await host.play((tl) => {
        const line = host.cutLine();

        if (host.reduced) {
            tl.set(line, { y: target });
            tl.to(line, { autoAlpha: 1, duration: 0.2 });
        } else {
            tl.set(line, { y: 0, autoAlpha: 1 });
            tl.to(line, { y: target, duration: 0.8, ease: 'power2.out' });
        }

        if (outside.length > 0) {
            tl.to(outside, { opacity: 0.3, duration: 0.35 });
        }

        tl.to(line, { autoAlpha: 0, duration: 0.25 }, '+=0.3');
    });

    await host.commit(frame.after);
}
