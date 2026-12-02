import { gsap } from 'gsap';
import type { CharacterDriver, CharacterState } from '../types';
import { accentMotion, WHOLE_ACCENT } from './accentMotion';
import { idleMs, onPlayerActivity, watchPointer } from './attention';
import type { DragonElement } from './catalog';
import { buildRig } from './rig';
import type { Mouth, Rig } from './rig';
import { loadDecorativeSvg } from './svgLoader';

export type CharacterTrigger = Parameters<CharacterDriver['fire']>[0];

/**
 * Moments the host may dress up with sound or particles:
 * 'land' feet touch the ground after a jump · 'giggle' clicked · 'sneeze' the
 * elemental sneeze bursts out of the mouth · 'yawn' · 'sleep' / 'wake'.
 */
export type DriverCue =
    | 'land'
    | 'giggle'
    | 'sneeze'
    | 'yawn'
    | 'sleep'
    | 'wake';

type Anim = gsap.core.Animation;
type Fidget = 'look' | 'yawn' | 'sneeze' | 'scratch';

const BOTTOM = '50% 100%';
const CENTER = '50% 50%';
const NEUTRAL_POSE = { x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1 };

/** Seconds between idle fidgets. */
const FIDGET_EVERY: [number, number] = [6, 14];
/** Without any player activity for this long, idle characters doze off. */
const SLEEP_AFTER_MS = 40_000;
/** Eyes in the art (viewBox 256): centre between both eyes. */
const EYES_X = 124 / 256;
const EYES_Y = 100 / 256;
/** Pointer tracking moves the pupils at most this many screen px… */
const GAZE_MAX_PX = 2;
/** …and never more than this many SVG units (the pupil must stay in the eye). */
const GAZE_MAX_UNITS = 4;

const FIDGETS: [Fidget, number][] = [
    ['look', 3],
    ['scratch', 2],
    ['yawn', 2],
    ['sneeze', 1.4],
];

const STATE_MOUTH: Record<CharacterState, Mouth> = {
    idle: 'neutral',
    thinking: 'neutral',
    talking: 'neutral',
    happy: 'happy',
    confused: 'sad',
    surprised: 'happy',
};

/** How fast tail and idle wings move in each state (1 = calm). */
const STATE_ENERGY: Record<CharacterState, number> = {
    idle: 1,
    thinking: 0.7,
    talking: 1.3,
    happy: 2.4,
    confused: 0.5,
    surprised: 1.8,
};

/** States in which the eyes follow the pointer. */
const GAZE_STATES: ReadonlySet<CharacterState> = new Set([
    'idle',
    'talking',
    'happy',
]);

function weightedPick<T>(list: [T, number][]): T {
    const total = list.reduce((sum, [, w]) => sum + w, 0);
    let roll = Math.random() * total;

    for (const [item, weight] of list) {
        roll -= weight;

        if (roll <= 0) {
            return item;
        }
    }

    return list[0][0];
}

/**
 * CharacterDriver that inlines a layered dragon SVG and animates it with GSAP:
 * breathing, wing beats with a power stroke, a tail with follow-through, eyes
 * that follow the pointer, (double) blinks, idle fidgets (look around, yawn,
 * scratch, elemental sneeze), dozing off when the player is away, a giggle
 * when clicked, an element accent and one-shot reactions.
 * One gsap.context per instance, so destroy() reverts it all.
 */
export class SvgGsapDriver implements CharacterDriver {
    private host: HTMLElement | null = null;
    private rig: Rig | null = null;
    private ctx: gsap.Context | null = null;
    private state: CharacterState = 'idle';
    private reduced = false;
    private paused = false;
    private flying = false;
    private bursting = false;
    private destroyed = false;
    private mirrored = false;
    private asleep = false;
    private mouth: Mouth = 'neutral';
    private cueHandler: ((cue: DriverCue) => void) | null = null;

    private ambient: Anim[] = [];
    private wings: Anim[] = [];
    private tail: Anim | null = null;
    private tailTip: Anim | null = null;
    private stateAnim: Anim | null = null;
    private reaction: Anim | null = null;
    private blinkCall: Anim | null = null;
    private blinkAnim: Anim | null = null;
    private talkCall: Anim | null = null;
    private burstCall: Anim | null = null;
    private fidgetCall: Anim | null = null;
    private fidget: Anim | null = null;
    private sleepAnim: Anim | null = null;

    private gazeTo: Array<{ x: gsap.QuickToFunc; y: gsap.QuickToFunc }> = [];
    private gazeRect: DOMRect | null = null;
    private stopGaze: (() => void) | null = null;
    private stopWaking: (() => void) | null = null;
    private shadowOpacity = 1;

    constructor(
        private readonly src: string,
        private readonly element: DragonElement | null = null,
    ) {}

    async mount(el: HTMLElement): Promise<void> {
        const svg = await loadDecorativeSvg(this.src);

        if (this.destroyed) {
            return;
        }

        el.replaceChildren(svg);
        this.host = el;
        this.rig = buildRig(
            svg,
            this.element !== null && WHOLE_ACCENT.has(this.element),
        );
        this.ctx = gsap.context(() => {}, svg);

        this.add(() => {
            const rig = this.rig!;
            gsap.set(rig.pose, { transformOrigin: BOTTOM });
            gsap.set(rig.pupils, { transformOrigin: CENTER });
            gsap.set(rig.mouths.happy, { transformOrigin: CENTER });

            if (rig.tailFollow) {
                gsap.set(rig.tailFollow, { transformOrigin: '0% 100%' });
            }

            if (rig.tailTip && rig.tailTipFollow) {
                gsap.set([rig.tailTip, rig.tailTipFollow], {
                    transformOrigin: '40% 95%',
                });
            }

            if (rig.shadow) {
                gsap.set(rig.shadow, { transformOrigin: CENTER });
                this.shadowOpacity =
                    Number.parseFloat(
                        rig.shadow.getAttribute('opacity') ?? '',
                    ) || 1;
            }

            this.gazeTo = rig.gaze.map((g) => ({
                x: gsap.quickTo(g, 'x', { duration: 0.45, ease: 'power3.out' }),
                y: gsap.quickTo(g, 'y', { duration: 0.45, ease: 'power3.out' }),
            }));
        });

        this.stopWaking = onPlayerActivity(() => {
            if (this.asleep) {
                this.wake();
            }
        });

        this.startAmbient();
        this.applyState(this.state, true);

        if (this.paused) {
            this.forEachAnim((anim) => anim.pause());
        }
    }

    /** Called with the moments worth a sound or particles (see DriverCue). */
    onCue(handler: ((cue: DriverCue) => void) | null): void {
        this.cueHandler = handler;
    }

    setState(state: CharacterState): void {
        const isLoop =
            state === 'idle' || state === 'thinking' || state === 'talking';

        if (state === this.state && isLoop) {
            return;
        }

        this.state = state;

        if (this.rig && !this.paused) {
            this.applyState(state);
        }
    }

    getState(): CharacterState {
        return this.state;
    }

    fire(trigger: CharacterTrigger): void {
        if (!this.rig || this.paused) {
            return;
        }

        this.wake(true);
        this.stopFidget();
        this.stopStateAnim();
        this.reaction?.kill();
        this.relaxTail();

        const timeline = this.add(() =>
            this.reduced
                ? this.fadeReaction(trigger)
                : this.reactionFor(trigger),
        );
        timeline.eventCallback('onComplete', () => {
            this.reaction = null;
            this.applyState(this.state);
        });
        this.reaction = timeline;
    }

    /** Clicked: a giggle with a happy face and a little hop. */
    giggle(): void {
        if (!this.rig || this.paused) {
            return;
        }

        this.wake(true);
        this.stopFidget();
        this.stopStateAnim();
        this.reaction?.kill();
        this.relaxTail();
        this.emit('giggle');

        const timeline = this.add(() =>
            this.reduced ? this.fadeReaction('poke') : this.giggleTimeline(),
        );
        timeline.eventCallback('onComplete', () => {
            this.reaction = null;
            this.applyState(this.state);
        });
        this.reaction = timeline;
    }

    /** Fast wing beats while travelling through the air. */
    setFlying(flying: boolean): void {
        if (flying === this.flying) {
            return;
        }

        this.flying = flying;

        if (flying) {
            this.wake(true);
            this.stopFidget();
        }

        if (this.rig && !this.reduced) {
            this.startWings();
        }
    }

    /** The art looks left; a mirrored host looks right (eyes must know). */
    setMirrored(mirrored: boolean): void {
        this.mirrored = mirrored;
    }

    /**
     * Height (px) of the sprite above its ground while it flies or hops: the
     * shadow stays on the ground, shrinks and fades as it rises.
     */
    setAltitude(px: number, sizePx: number): void {
        const shadow = this.rig?.shadow;

        if (!shadow || this.reduced) {
            return;
        }

        const lift = Math.max(0, px);
        const k = gsap.utils.clamp(
            0.3,
            1,
            1 - lift / (Math.max(1, sizePx) * 1.8),
        );
        gsap.set(shadow, {
            y: (lift * 256) / Math.max(1, sizePx),
            scale: k,
            opacity: this.shadowOpacity * gsap.utils.clamp(0.25, 1, k),
        });
    }

    /** Squash on touching the ground after a fall or a flight. */
    land(): void {
        if (!this.rig || this.reduced || this.paused) {
            return;
        }

        this.stopFidget();
        this.setAltitude(0, 1);
        this.reaction?.kill();
        this.reaction = null;
        this.relaxTail();

        const { pose, shadow } = this.rig;
        const tl = this.add(() => {
            const timeline = gsap
                .timeline()
                .to(pose, {
                    scaleX: 1.16,
                    scaleY: 0.84,
                    y: 0,
                    duration: 0.08,
                    ease: 'power1.out',
                })
                .to(pose, {
                    scaleX: 1,
                    scaleY: 1,
                    duration: 0.55,
                    ease: 'elastic.out(1, 0.4)',
                });

            this.followTail(timeline, 0, [
                [10, 0.1, 'power2.out'],
                [-5, 0.22, 'sine.inOut'],
                [0, 0.5, 'elastic.out(1, 0.4)'],
            ]);

            if (shadow) {
                timeline.fromTo(
                    shadow,
                    { scale: 0.7 },
                    { scale: 1, duration: 0.3, ease: 'power2.out' },
                    0,
                );
            }

            return timeline;
        });
        this.emit('land');
        this.reaction = tl;
        tl.eventCallback('onComplete', () => {
            this.reaction = null;
        });
    }

    /** Glance towards a direction (-1..1 on each axis); 0, 0 looks ahead. */
    look(x: number, y = 0): void {
        if (!this.rig || this.reduced || this.asleep) {
            return;
        }

        const pupils = this.rig.pupils;
        this.add(() =>
            gsap.to(pupils, {
                x: gsap.utils.clamp(-1, 1, x) * 4,
                y: gsap.utils.clamp(-1, 1, y) * 3,
                duration: 0.2,
                overwrite: 'auto',
            }),
        );
    }

    setReducedMotion(reduced: boolean): void {
        if (reduced === this.reduced) {
            return;
        }

        this.reduced = reduced;

        if (!this.rig) {
            return;
        }

        this.reaction?.kill();
        this.reaction = null;
        this.stopAmbient();
        this.add(() => gsap.set(this.rig!.pose, NEUTRAL_POSE));
        this.startAmbient();
        this.applyState(this.state, true);
    }

    /** Freezes every animation (scene off-screen); resumes where it was. */
    setPaused(paused: boolean): void {
        if (paused === this.paused) {
            return;
        }

        this.paused = paused;

        if (!this.rig) {
            return;
        }

        if (paused) {
            this.forEachAnim((anim) => anim.pause());
        } else {
            this.forEachAnim((anim) => anim.resume());

            if (!this.asleep) {
                this.applyState(this.state);
            }
        }
    }

    destroy(): void {
        this.destroyed = true;
        this.stopGaze?.();
        this.stopGaze = null;
        this.stopWaking?.();
        this.stopWaking = null;
        this.cueHandler = null;
        this.blinkCall?.kill();
        this.blinkAnim?.kill();
        this.talkCall?.kill();
        this.burstCall?.kill();
        this.fidgetCall?.kill();
        this.fidget?.kill();
        this.sleepAnim?.kill();
        this.ctx?.revert();
        this.ctx = null;
        this.host?.replaceChildren();
        this.host = null;
        this.rig = null;
    }

    // ---------- internals ----------

    /** Runs GSAP calls inside this instance's context so revert() cleans them up. */
    private add<T>(fn: () => T): T {
        return this.ctx ? this.ctx.add(fn) : fn();
    }

    private emit(cue: DriverCue): void {
        try {
            this.cueHandler?.(cue);
        } catch {
            // Effects are decoration: never break the animation.
        }
    }

    private forEachAnim(fn: (anim: Anim) => void): void {
        [
            ...this.ambient,
            ...this.wings,
            this.tail,
            this.tailTip,
            this.stateAnim,
            this.reaction,
            this.blinkCall,
            this.blinkAnim,
            this.talkCall,
            this.burstCall,
            this.fidgetCall,
            this.fidget,
            this.sleepAnim,
        ].forEach((anim) => anim && fn(anim));
    }

    private setMouth(mouth: Mouth, duration = 0, small = false): void {
        const rig = this.rig!;
        this.mouth = mouth;

        (Object.keys(rig.mouths) as Mouth[]).forEach((key) => {
            gsap.to(rig.mouths[key], {
                opacity: key === mouth ? 1 : 0,
                duration,
                overwrite: 'auto',
            });
        });
        gsap.set(rig.mouths.happy, { scale: small ? 0.6 : 1 });
    }

    /** Eyes closed (lids on) or open. */
    private setEyesClosed(closed: boolean): void {
        const rig = this.rig!;
        gsap.set([...rig.eyes, ...rig.pupils], { opacity: closed ? 0 : 1 });
        gsap.set(rig.lids, { opacity: closed ? 1 : 0 });
    }

    private startAmbient(): void {
        if (this.reduced) {
            return;
        }

        const rig = this.rig!;

        this.ambient = this.add(() => [
            gsap.to(rig.body, {
                scaleY: 1.025,
                scaleX: 0.99,
                transformOrigin: BOTTOM,
                duration: 1.75,
                ease: 'sine.inOut',
                yoyo: true,
                repeat: -1,
            }),
            ...accentMotion(this.element, rig.accentParts),
        ]);

        if (rig.tail) {
            const tail = rig.tail;
            this.tail = this.add(() =>
                gsap.fromTo(
                    tail,
                    { rotation: -4 },
                    {
                        rotation: 6,
                        transformOrigin: '0% 100%',
                        duration: 1.3,
                        ease: 'sine.inOut',
                        yoyo: true,
                        repeat: -1,
                    },
                ),
            );
        }

        if (rig.tailTip) {
            // The tip swings a quarter-beat later than the tail: a whip, not a stick.
            const tip = rig.tailTip;
            this.tailTip = this.add(() =>
                gsap.fromTo(
                    tip,
                    { rotation: -5 },
                    {
                        rotation: 7,
                        duration: 1.3,
                        ease: 'sine.inOut',
                        yoyo: true,
                        repeat: -1,
                        delay: 0.33,
                    },
                ),
            );
        }

        this.startWings();
        this.scheduleBlink();
        this.scheduleFidget();

        if (!this.stopGaze) {
            this.stopGaze = watchPointer({
                measure: () => this.measureGaze(),
                aim: (x, y) => this.aimGaze(x, y),
            });
        }
    }

    private stopAmbient(): void {
        this.blinkCall?.kill();
        this.blinkCall = null;
        this.blinkAnim?.progress(1).kill();
        this.blinkAnim = null;
        this.burstCall?.kill();
        this.burstCall = null;
        this.fidgetCall?.kill();
        this.fidgetCall = null;
        this.stopFidget();
        this.wake(true);
        this.bursting = false;
        this.ambient.forEach((anim) => anim.revert());
        this.ambient = [];
        this.wings.forEach((anim) => anim.revert());
        this.wings = [];
        this.tail?.revert();
        this.tail = null;
        this.tailTip?.revert();
        this.tailTip = null;
        this.stopGaze?.();
        this.stopGaze = null;
        this.gazeTo.forEach((to) => {
            to.x(0);
            to.y(0);
        });
    }

    /**
     * Idle flutter or flight beats. A beat is a quick power stroke down and a
     * slower recovery up (asymmetric ease). The moth (guide) folds its wings;
     * dragons swing them from the shoulder.
     */
    private startWings(): void {
        const { wingL, wingR } = this.rig!;
        this.wings.forEach((anim) => anim.revert());
        this.wings = [];

        if (this.reduced) {
            return;
        }

        const moth = this.element === 'guia';
        const fast = this.flying || this.bursting;
        // One full beat (down + up), as two yoyo halves before.
        const beat = fast ? 0.22 : 2.2;
        const down = fast ? 0.38 : 0.45;
        const [downEase, upEase] = fast
            ? ['power2.in', 'power1.out']
            : ['sine.inOut', 'sine.inOut'];
        const pairs: [Element | null, 1 | -1][] = [
            [wingL, 1],
            [wingR, -1],
        ];

        this.wings = this.add(() =>
            pairs.flatMap(([wing, side]) => {
                if (!wing) {
                    return [];
                }

                const origin = moth
                    ? side === 1
                        ? '100% 60%'
                        : '0% 60%'
                    : side === 1
                      ? '100% 100%'
                      : '0% 100%';
                gsap.set(wing, { transformOrigin: origin });

                const raised = moth
                    ? { scaleX: 1, rotation: 0 }
                    : {
                          rotation: (fast ? 24 : 6) * side,
                          scaleX: fast ? 0.86 : 0.97,
                      };
                const lowered = moth
                    ? { scaleX: fast ? 0.55 : 0.88, rotation: 0 }
                    : { rotation: (fast ? -14 : -3) * side, scaleX: 1 };

                return [
                    gsap
                        .timeline({ repeat: -1 })
                        .fromTo(wing, raised, {
                            ...lowered,
                            duration: beat * down,
                            ease: downEase,
                        })
                        .to(wing, {
                            ...raised,
                            duration: beat * (1 - down),
                            ease: upEase,
                        }),
                ];
            }),
        );

        if (this.paused) {
            this.wings.forEach((anim) => anim.pause());
        }

        this.setEnergy(STATE_ENERGY[this.state]);
    }

    /** Speeds idle wings and tail up or down without restarting them. */
    private setEnergy(energy: number): void {
        const scale = this.flying || this.bursting ? 1 : energy;
        this.wings.forEach((anim) => anim.timeScale(scale));
        this.tail?.timeScale(energy);
        this.tailTip?.timeScale(energy);
    }

    /** A short burst of flight beats (jumps, startles). */
    private flapBurst(seconds: number): void {
        if (this.flying || this.reduced) {
            return;
        }

        this.burstCall?.kill();
        this.bursting = true;
        this.startWings();
        this.burstCall = gsap.delayedCall(seconds, () => {
            this.burstCall = null;
            this.bursting = false;

            if (this.rig) {
                this.startWings();
            }
        });
    }

    /**
     * Follow-through: the tail (and one link later, its tip) swings behind
     * the body. `keys` are [rotation, duration, ease] steps starting at `at`.
     */
    private followTail(
        tl: gsap.core.Timeline,
        at: number,
        keys: [number, number, string][],
    ): void {
        const { tailFollow, tailTipFollow } = this.rig!;
        const links: [Element | null, number, number][] = [
            [tailFollow, 0, 1],
            [tailTipFollow, 0.07, 1.4],
        ];

        links.forEach(([el, lag, amount]) => {
            if (!el) {
                return;
            }

            let time = at + lag;
            keys.forEach(([rotation, duration, ease]) => {
                tl.to(
                    el,
                    { rotation: rotation * amount, duration, ease },
                    time,
                );
                time += duration;
            });
        });
    }

    /** An interrupted follow-through must not leave the tail bent. */
    private relaxTail(): void {
        const { tailFollow, tailTipFollow } = this.rig!;
        const links = [tailFollow, tailTipFollow].filter(
            (el): el is SVGGElement => el !== null,
        );

        if (links.length === 0) {
            return;
        }

        gsap.killTweensOf(links);

        if (this.reduced) {
            gsap.set(links, { rotation: 0 });
        } else {
            gsap.to(links, { rotation: 0, duration: 0.35, ease: 'sine.out' });
        }
    }

    // ---------- eyes ----------

    private gazeAllowed(): boolean {
        return (
            !this.reduced &&
            !this.paused &&
            !this.asleep &&
            !this.fidget &&
            GAZE_STATES.has(this.state)
        );
    }

    private measureGaze(): void {
        this.gazeRect =
            this.rig && this.gazeAllowed()
                ? this.rig.svg.getBoundingClientRect()
                : null;
    }

    private aimGaze(clientX: number, clientY: number): void {
        const rect = this.gazeRect;

        if (!rect || rect.width < 8 || this.gazeTo.length === 0) {
            return;
        }

        const eyeX =
            rect.left + rect.width * (this.mirrored ? 1 - EYES_X : EYES_X);
        const eyeY = rect.top + rect.height * EYES_Y;
        const dx = clientX - eyeX;
        const dy = clientY - eyeY;
        const distance = Math.hypot(dx, dy);

        if (distance < 0.5) {
            return;
        }

        // Saturates a little beyond the sprite: far pointers get the full glance.
        const reach = Math.min(1, distance / (rect.width * 1.2));
        const maxUnits = Math.min(
            GAZE_MAX_UNITS,
            (GAZE_MAX_PX * 256) / rect.width,
        );
        const ux = (dx / distance) * reach * maxUnits;
        const uy = (dy / distance) * reach * maxUnits * 0.8;
        const localX = this.mirrored ? -ux : ux;

        this.gazeTo.forEach((to) => {
            to.x(localX);
            to.y(uy);
        });
    }

    private centerGaze(): void {
        this.gazeTo.forEach((to) => {
            to.x(0);
            to.y(0);
        });
    }

    private scheduleBlink(): void {
        this.blinkCall?.kill();
        // Frequent, short-lived animations stay out of the context (it would keep
        // every one of them alive); they are tracked and killed by hand instead.
        this.blinkCall = gsap.delayedCall(gsap.utils.random(2, 6), () => {
            this.blink();
            this.scheduleBlink();
        });
    }

    private blink(): void {
        const rig = this.rig;

        if (!rig || this.reduced || this.asleep || this.fidget) {
            return;
        }

        const open = [...rig.eyes, ...rig.pupils];
        const tl = gsap.timeline();
        tl.set(open, { opacity: 0 })
            .set(rig.lids, { opacity: 1 })
            .set(open, { opacity: 1 }, 0.12)
            .set(rig.lids, { opacity: 0 }, 0.12);

        // Now and then a quick double blink.
        if (Math.random() < 0.25) {
            tl.set(open, { opacity: 0 }, 0.26)
                .set(rig.lids, { opacity: 1 }, 0.26)
                .set(open, { opacity: 1 }, 0.36)
                .set(rig.lids, { opacity: 0 }, 0.36);
        }

        this.blinkAnim?.progress(1).kill();
        this.blinkAnim = tl;
    }

    // ---------- idle fidgets & sleep ----------

    private scheduleFidget(): void {
        this.fidgetCall?.kill();
        this.fidgetCall = null;

        if (this.reduced || this.destroyed) {
            return;
        }

        this.fidgetCall = gsap.delayedCall(
            gsap.utils.random(FIDGET_EVERY[0], FIDGET_EVERY[1]),
            () => {
                this.fidgetCall = null;
                this.idleMoment();
                this.scheduleFidget();
            },
        );
    }

    private canFidget(): boolean {
        return (
            this.rig !== null &&
            !this.paused &&
            !this.reduced &&
            !this.flying &&
            !this.bursting &&
            !this.asleep &&
            !this.fidget &&
            !this.reaction &&
            this.state === 'idle'
        );
    }

    private idleMoment(): void {
        if (!this.canFidget()) {
            return;
        }

        if (idleMs() >= SLEEP_AFTER_MS) {
            this.fallAsleep();

            return;
        }

        this.playFidget(weightedPick(FIDGETS));
    }

    private playFidget(kind: Fidget): void {
        this.stopStateAnim();
        const timeline = this.add(() => {
            switch (kind) {
                case 'look':
                    return this.lookAround();
                case 'yawn':
                    return this.yawn();
                case 'sneeze':
                    return this.sneeze();
                default:
                    return this.scratch();
            }
        });
        timeline.eventCallback('onComplete', () => {
            this.fidget = null;
            this.resetFace();
        });
        this.fidget = timeline;
    }

    private stopFidget(): void {
        if (!this.fidget) {
            return;
        }

        this.fidget.kill();
        this.fidget = null;

        if (this.rig) {
            this.resetFace();
            gsap.set(this.rig.pose, NEUTRAL_POSE);
        }
    }

    /** Eyes open, mouth of the current state at normal size. */
    private resetFace(): void {
        const rig = this.rig;

        if (!rig || this.asleep) {
            return;
        }

        this.setEyesClosed(false);
        gsap.set(rig.mouths.happy, { scaleX: 1, scaleY: 1 });
        this.setMouth(STATE_MOUTH[this.state], 0.15);
    }

    /** Looks to one side, then the other (head tilts along). */
    private lookAround(): gsap.core.Timeline {
        const { pose, pupils } = this.rig!;
        const first = Math.random() < 0.5 ? -1 : 1;
        this.centerGaze();

        return gsap
            .timeline()
            .to(pupils, { x: 4 * first, y: -1, duration: 0.2 }, 0)
            .to(
                pose,
                { rotation: -3 * first, duration: 0.45, ease: 'sine.inOut' },
                0,
            )
            .to(pupils, { x: -4 * first, duration: 0.25 }, 1)
            .to(
                pose,
                { rotation: 3 * first, duration: 0.6, ease: 'sine.inOut' },
                1,
            )
            .to(pupils, { x: 0, y: 0, duration: 0.25 }, 2)
            .to(pose, { rotation: 0, duration: 0.5, ease: 'sine.inOut' }, 2);
    }

    /** Stretches up, opens the mouth wide with the eyes shut, then settles. */
    private yawn(): gsap.core.Timeline {
        const { pose, mouths } = this.rig!;
        this.emit('yawn');

        return gsap
            .timeline()
            .add(() => {
                this.setMouth('happy', 0.2);
                this.setEyesClosed(true);
            }, 0.15)
            .fromTo(
                mouths.happy,
                { scaleX: 0.7, scaleY: 0.7 },
                { scaleX: 0.85, scaleY: 1.45, duration: 0.7, ease: 'sine.out' },
                0.15,
            )
            .to(
                pose,
                {
                    scaleX: 0.96,
                    scaleY: 1.07,
                    rotation: -2,
                    duration: 0.8,
                    ease: 'sine.inOut',
                },
                0,
            )
            .to({}, { duration: 0.6 })
            .to(mouths.happy, { scaleX: 0.6, scaleY: 0.5, duration: 0.3 })
            .add(() => this.setMouth('neutral', 0.15))
            .to(
                pose,
                {
                    ...NEUTRAL_POSE,
                    duration: 0.5,
                    ease: 'back.out(2)',
                },
                '<',
            )
            .add(() => this.setEyesClosed(false), '-=0.2');
    }

    /** Ah… ah… achoo! An elemental sneeze (the host adds the particles). */
    private sneeze(): gsap.core.Timeline {
        const { pose, pupils } = this.rig!;
        const tl = gsap
            .timeline()
            .to(pupils, { y: -2, duration: 0.2 }, 0)
            // Inhale: lean back, chest up, eyes squinting.
            .to(
                pose,
                {
                    rotation: 5,
                    scaleX: 0.97,
                    scaleY: 1.05,
                    duration: 0.5,
                    ease: 'sine.in',
                },
                0,
            )
            .add(() => this.setEyesClosed(true), 0.35)
            .to(pose, {
                rotation: 7,
                scaleY: 1.07,
                duration: 0.25,
                ease: 'sine.in',
            })
            // Achoo: snap forward (the art faces left).
            .add(() => {
                this.setMouth('happy', 0, true);
                this.emit('sneeze');
            })
            .to(pose, {
                rotation: -9,
                x: -3,
                scaleX: 1.08,
                scaleY: 0.9,
                duration: 0.08,
                ease: 'power3.out',
            })
            .to(pose, {
                ...NEUTRAL_POSE,
                duration: 0.7,
                ease: 'elastic.out(1, 0.4)',
            })
            .add(() => {
                this.setEyesClosed(false);
                this.setMouth('neutral', 0.2);
            }, '-=0.45')
            .to(pupils, { y: 0, duration: 0.2 }, '<');

        this.followTail(tl, 0.83, [
            [-12, 0.1, 'power2.out'],
            [6, 0.25, 'sine.inOut'],
            [0, 0.5, 'elastic.out(1, 0.4)'],
        ]);

        return tl;
    }

    /** A happy little shimmy with the eyes closed (scratching an itch). */
    private scratch(): gsap.core.Timeline {
        const { pose } = this.rig!;
        const tl = gsap
            .timeline()
            .add(() => {
                this.setEyesClosed(true);
                this.setMouth('happy', 0.15, true);
            }, 0)
            .to(
                pose,
                { rotation: 3, y: -1, duration: 0.15, ease: 'sine.out' },
                0,
            )
            .to(pose, {
                rotation: -3,
                duration: 0.09,
                ease: 'sine.inOut',
                yoyo: true,
                repeat: 7,
            })
            .to(pose, { ...NEUTRAL_POSE, duration: 0.35, ease: 'back.out(2)' })
            .add(() => {
                this.setEyesClosed(false);
                this.setMouth('neutral', 0.15);
            }, '-=0.2');

        this.followTail(tl, 0.15, [
            [9, 0.18, 'sine.inOut'],
            [-7, 0.18, 'sine.inOut'],
            [6, 0.18, 'sine.inOut'],
            [0, 0.5, 'elastic.out(1, 0.4)'],
        ]);

        return tl;
    }

    /** Dozes off: lids down, slow deep breathing; the host shows the "z". */
    private fallAsleep(): void {
        const rig = this.rig;

        if (!rig || this.asleep) {
            return;
        }

        this.stopStateAnim();
        this.asleep = true;
        this.centerGaze();
        this.setEyesClosed(true);
        this.setMouth('neutral', 0.3);
        this.ambient[0]?.timeScale(0.55);
        this.wings.forEach((anim) => anim.timeScale(0.4));
        this.tail?.timeScale(0.3);
        this.tailTip?.timeScale(0.3);

        this.sleepAnim = this.add(() =>
            gsap
                .timeline()
                .to(rig.pose, {
                    ...NEUTRAL_POSE,
                    y: 2,
                    rotation: 3,
                    scaleY: 0.97,
                    duration: 1.2,
                    ease: 'sine.inOut',
                })
                .to(rig.pose, {
                    y: 3.5,
                    scaleY: 0.955,
                    duration: 2,
                    ease: 'sine.inOut',
                    yoyo: true,
                    repeat: -1,
                }),
        );

        if (this.paused) {
            this.sleepAnim.pause();
        }

        this.emit('sleep');
    }

    /** Wakes up (with a small stretch unless `quiet`). */
    private wake(quiet = false): void {
        if (!this.asleep || !this.rig) {
            return;
        }

        this.asleep = false;
        this.sleepAnim?.kill();
        this.sleepAnim = null;
        this.ambient[0]?.timeScale(1);
        this.setEyesClosed(false);
        this.setEnergy(STATE_ENERGY[this.state]);
        this.emit('wake');

        if (quiet || this.reduced || this.paused) {
            gsap.set(this.rig.pose, NEUTRAL_POSE);

            return;
        }

        const { pose } = this.rig;
        this.stopStateAnim();
        this.stateAnim = this.add(() =>
            gsap
                .timeline()
                .to(pose, {
                    ...NEUTRAL_POSE,
                    y: -4,
                    scaleX: 0.95,
                    scaleY: 1.06,
                    duration: 0.18,
                    ease: 'power2.out',
                })
                .to(pose, {
                    ...NEUTRAL_POSE,
                    duration: 0.4,
                    ease: 'bounce.out',
                }),
        );
    }

    private stopStateAnim(): void {
        this.stateAnim?.kill();
        this.stateAnim = null;
        this.talkCall?.kill();
        this.talkCall = null;
    }

    private applyState(state: CharacterState, immediate = false): void {
        if (!this.rig) {
            return;
        }

        if (state !== 'idle') {
            this.wake(true);
        }

        if (this.asleep) {
            return;
        }

        this.stopFidget();
        this.stopStateAnim();
        this.reaction?.kill();
        this.reaction = null;
        this.relaxTail();
        this.setEnergy(STATE_ENERGY[state]);

        if (!GAZE_STATES.has(state)) {
            this.centerGaze();
        }

        this.stateAnim = this.add(() =>
            this.reduced
                ? this.fadeState(state, immediate)
                : this.animateState(state, immediate),
        );
    }

    /** Reduced motion: no transforms, only cross-fades between mouths. */
    private fadeState(state: CharacterState, immediate: boolean): Anim | null {
        this.setMouth(STATE_MOUTH[state], immediate ? 0 : 0.25);

        if (state === 'talking') {
            this.talk(0.25, [0.35, 0.5]);
        }

        return null;
    }

    private animateState(state: CharacterState, immediate: boolean): Anim {
        const rig = this.rig!;
        const settle = immediate ? 0 : 0.35;
        const tl = gsap.timeline();

        this.setMouth(STATE_MOUTH[state], 0, state === 'surprised');

        switch (state) {
            case 'thinking':
                tl.to(rig.pupils, { x: 3, y: -4, scale: 1, duration: 0.3 }, 0)
                    .to(
                        rig.pose,
                        {
                            ...NEUTRAL_POSE,
                            rotation: -5,
                            duration: settle,
                            ease: 'power2.out',
                        },
                        0,
                    )
                    .to(rig.pose, {
                        rotation: -2,
                        y: -2,
                        duration: 1.4,
                        ease: 'sine.inOut',
                        yoyo: true,
                        repeat: -1,
                    });
                break;
            case 'talking':
                tl.to(rig.pupils, { x: 0, y: 0, scale: 1, duration: 0.2 }, 0)
                    .to(rig.pose, { ...NEUTRAL_POSE, duration: 0.2 }, 0)
                    .to(rig.pose, {
                        y: -2,
                        rotation: 1.5,
                        duration: 0.28,
                        ease: 'sine.inOut',
                        yoyo: true,
                        repeat: -1,
                    });
                this.talk(0, [0.08, 0.16]);
                break;
            case 'happy':
                tl.add(this.jump(), 0).to(
                    rig.pose,
                    {
                        rotation: 3,
                        duration: 0.9,
                        ease: 'sine.inOut',
                        yoyo: true,
                        repeat: -1,
                    },
                    '>',
                );
                break;
            case 'confused':
                tl.add(this.shrink(), 0);
                break;
            case 'surprised':
                tl.add(this.startle(), 0);
                break;
            default:
                tl.to(
                    rig.pose,
                    { ...NEUTRAL_POSE, duration: settle, ease: 'power2.out' },
                    0,
                ).to(rig.pupils, { x: 0, y: 0, scale: 1, duration: 0.25 }, 0);
        }

        if (rig.shadow && state !== 'happy' && state !== 'surprised') {
            tl.to(rig.shadow, { scale: 1, duration: 0.25 }, 0);
        }

        return tl;
    }

    /** Alternates open/closed mouth while talking. */
    private talk(fade: number, interval: [number, number]): void {
        this.talkCall?.kill();
        this.setMouth(this.mouth === 'happy' ? 'neutral' : 'happy', fade);
        this.talkCall = gsap.delayedCall(
            gsap.utils.random(interval[0], interval[1]),
            () => this.talk(fade, interval),
        );
    }

    // ---------- body timelines (full motion) ----------

    /**
     * Anticipation (crouch), take-off with stretch and wing beats, a short hang
     * at the top, squash on landing; the tail drags behind (≈ 1 s).
     */
    private jump(height = 30): gsap.core.Timeline {
        const { pose, shadow, pupils } = this.rig!;
        const tl = gsap.timeline();

        tl.to(pupils, { x: 0, y: -1, scale: 1, duration: 0.15 }, 0)
            .to(
                pose,
                {
                    rotation: 0,
                    x: 0,
                    scaleX: 1.13,
                    scaleY: 0.85,
                    y: 2,
                    duration: 0.15,
                    ease: 'power2.in',
                },
                0,
            )
            .add(() => this.flapBurst(0.6))
            .to(pose, {
                y: -height,
                scaleX: 0.92,
                scaleY: 1.1,
                duration: 0.27,
                ease: 'power2.out',
            })
            .to(
                pose,
                { scaleX: 1, scaleY: 1, duration: 0.12, ease: 'sine.out' },
                '-=0.08',
            )
            .to(pose, {
                y: 0,
                scaleX: 0.97,
                scaleY: 1.04,
                duration: 0.21,
                ease: 'power2.in',
            })
            .add(() => this.emit('land'))
            .to(pose, {
                scaleX: 1.13,
                scaleY: 0.87,
                duration: 0.07,
                ease: 'power1.out',
            })
            .to(pose, {
                scaleX: 1,
                scaleY: 1,
                duration: 0.4,
                ease: 'elastic.out(1, 0.45)',
            });

        this.followTail(tl, 0, [
            [-8, 0.15, 'power2.in'],
            [12, 0.2, 'power2.out'],
            [-10, 0.3, 'sine.inOut'],
            [6, 0.14, 'power2.in'],
            [0, 0.6, 'elastic.out(1, 0.35)'],
        ]);

        if (shadow) {
            tl.to(
                shadow,
                { scale: 0.72, duration: 0.27, ease: 'power2.out' },
                0.15,
            ).to(shadow, { scale: 1, duration: 0.21, ease: 'power2.in' }, 0.46);
        }

        return tl;
    }

    /** Giggle: eyes squeezed happy, small hop with a wiggle (≈ 0.9 s). */
    private giggleTimeline(): gsap.core.Timeline {
        const { pose, shadow } = this.rig!;
        this.setMouth('happy');
        this.flapBurst(0.4);

        const tl = gsap
            .timeline()
            .add(() => this.setEyesClosed(true), 0)
            .to(pose, {
                scaleX: 1.1,
                scaleY: 0.9,
                y: 0,
                x: 0,
                rotation: 0,
                duration: 0.08,
                ease: 'power1.in',
            })
            .to(pose, {
                y: -14,
                scaleX: 0.95,
                scaleY: 1.06,
                duration: 0.16,
                ease: 'power2.out',
            })
            .to(
                pose,
                {
                    rotation: 5,
                    duration: 0.07,
                    ease: 'sine.inOut',
                    yoyo: true,
                    repeat: 3,
                },
                '<',
            )
            .to(pose, {
                y: 0,
                rotation: 0,
                scaleX: 1,
                scaleY: 1,
                duration: 0.15,
                ease: 'power2.in',
            })
            .add(() => this.emit('land'))
            .to(pose, { scaleX: 1.08, scaleY: 0.93, duration: 0.06 })
            .to(pose, {
                scaleX: 1,
                scaleY: 1,
                duration: 0.4,
                ease: 'elastic.out(1, 0.4)',
            })
            .add(() => this.setEyesClosed(false), '-=0.25');

        this.followTail(tl, 0, [
            [-6, 0.08, 'power2.in'],
            [9, 0.16, 'power2.out'],
            [-6, 0.2, 'sine.inOut'],
            [0, 0.5, 'elastic.out(1, 0.35)'],
        ]);

        if (shadow) {
            tl.to(shadow, { scale: 0.85, duration: 0.16 }, 0.08).to(
                shadow,
                { scale: 1, duration: 0.15 },
                0.24,
            );
        }

        return tl;
    }

    /** Shrink and tilt the head: gentle, never mocking (≈ 0.5 s). */
    private shrink(): gsap.core.Timeline {
        const { pose, pupils } = this.rig!;

        const tl = gsap
            .timeline()
            .to(
                pose,
                {
                    x: 0,
                    y: 3,
                    scaleX: 0.96,
                    scaleY: 0.92,
                    rotation: 7,
                    duration: 0.4,
                    ease: 'back.out(2)',
                },
                0,
            )
            .to(pupils, { x: -2, y: 3, scale: 1, duration: 0.3 }, 0);

        // The tail droops a little.
        this.followTail(tl, 0.05, [[10, 0.5, 'sine.out']]);

        return tl;
    }

    private startle(): gsap.core.Timeline {
        const { pose, pupils, shadow } = this.rig!;
        const tl = gsap
            .timeline()
            .to(pupils, { x: 0, y: 0, scale: 0.72, duration: 0.1 }, 0)
            .add(() => this.flapBurst(0.4), 0)
            .to(
                pose,
                {
                    rotation: 0,
                    x: 0,
                    y: -12,
                    scaleX: 0.95,
                    scaleY: 1.07,
                    duration: 0.12,
                    ease: 'power2.out',
                },
                0,
            )
            .to(pose, {
                y: 0,
                scaleX: 1,
                scaleY: 1,
                duration: 0.35,
                ease: 'bounce.out',
            });

        this.followTail(tl, 0, [
            [-12, 0.12, 'power2.out'],
            [0, 0.6, 'elastic.out(1, 0.35)'],
        ]);

        if (shadow) {
            tl.to(shadow, { scale: 0.85, duration: 0.12 }, 0).to(
                shadow,
                { scale: 1, duration: 0.3 },
                0.12,
            );
        }

        return tl;
    }

    private reactionFor(trigger: CharacterTrigger): gsap.core.Timeline {
        const { pose, pupils } = this.rig!;
        const tl = gsap.timeline();

        switch (trigger) {
            case 'correct':
                this.setMouth('happy');
                this.setEnergy(STATE_ENERGY.happy);
                tl.add(this.jump()).to({}, { duration: 0.6 });
                break;
            case 'wrong':
                this.setMouth('sad');
                this.setEnergy(STATE_ENERGY.confused);
                tl.add(this.shrink()).to({}, { duration: 0.9 });
                break;
            case 'syntaxError':
                this.setMouth('happy', 0, true);
                tl.add(this.startle())
                    .add(() => this.setMouth('sad'))
                    .to(pose, {
                        x: 4,
                        duration: 0.05,
                        repeat: 5,
                        yoyo: true,
                        ease: 'none',
                    })
                    .to(pose, { x: 0, duration: 0.05 })
                    .to({}, { duration: 0.6 });
                break;
            case 'hint':
                this.setMouth('happy');
                tl.to(pupils, { x: 2, y: -4, scale: 1, duration: 0.15 }, 0)
                    .to(
                        pose,
                        {
                            y: -10,
                            rotation: -3,
                            duration: 0.16,
                            ease: 'power2.out',
                        },
                        0,
                    )
                    .to(pose, {
                        y: 0,
                        rotation: 0,
                        duration: 0.3,
                        ease: 'bounce.out',
                    })
                    .to({}, { duration: 0.5 });
                break;
            case 'poke':
                this.setMouth('happy');
                this.blink();
                tl.to(pose, {
                    scaleX: 1.12,
                    scaleY: 0.88,
                    y: 0,
                    rotation: 0,
                    duration: 0.1,
                    ease: 'power1.out',
                }).to(pose, {
                    scaleX: 1,
                    scaleY: 1,
                    duration: 0.7,
                    ease: 'elastic.out(1, 0.35)',
                });
                this.followTail(tl, 0, [
                    [8, 0.1, 'power2.out'],
                    [0, 0.6, 'elastic.out(1, 0.35)'],
                ]);
                break;
        }

        return tl;
    }

    /** Reduced motion reactions: only fades. */
    private fadeReaction(trigger: CharacterTrigger): gsap.core.Timeline {
        const mouth: Mouth =
            trigger === 'wrong' || trigger === 'syntaxError' ? 'sad' : 'happy';
        this.setMouth(mouth, 0.2);

        return gsap
            .timeline()
            .to({}, { duration: trigger === 'poke' ? 0.6 : 1.2 });
    }
}
