import { gsap } from 'gsap';
import type { CharacterDriver, CharacterState } from '../types';
import { accentMotion, WHOLE_ACCENT } from './accentMotion';
import type { DragonElement } from './catalog';
import { buildRig } from './rig';
import type { Mouth, Rig } from './rig';
import { loadDecorativeSvg } from './svgLoader';

export type CharacterTrigger = Parameters<CharacterDriver['fire']>[0];

type Anim = gsap.core.Animation;

const BOTTOM = '50% 100%';
const CENTER = '50% 50%';
const NEUTRAL_POSE = { x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1 };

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

/**
 * CharacterDriver that inlines a layered dragon SVG and animates it with GSAP:
 * breathing, wing flutter (or flight), tail wag, blinking, an element accent and
 * one-shot reactions. One gsap.context per instance, so destroy() reverts it all.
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
    private mouth: Mouth = 'neutral';

    private ambient: Anim[] = [];
    private wings: Anim[] = [];
    private tail: Anim | null = null;
    private stateAnim: Anim | null = null;
    private reaction: Anim | null = null;
    private blinkCall: Anim | null = null;
    private blinkAnim: Anim | null = null;
    private talkCall: Anim | null = null;
    private burstCall: Anim | null = null;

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

            if (rig.shadow) {
                gsap.set(rig.shadow, { transformOrigin: CENTER });
            }
        });

        this.startAmbient();
        this.applyState(this.state, true);

        if (this.paused) {
            this.forEachAnim((anim) => anim.pause());
        }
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

        this.stopStateAnim();
        this.reaction?.kill();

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

    /** Fast wing beats while travelling through the air. */
    setFlying(flying: boolean): void {
        if (flying === this.flying) {
            return;
        }

        this.flying = flying;

        if (this.rig && !this.reduced) {
            this.startWings();
        }
    }

    /** Squash on touching the ground after a fall or a flight. */
    land(): void {
        if (!this.rig || this.reduced || this.paused) {
            return;
        }

        const { pose, shadow } = this.rig;
        const tl = this.add(() => {
            const timeline = gsap
                .timeline()
                .to(pose, {
                    scaleX: 1.14,
                    scaleY: 0.86,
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
        this.reaction?.kill();
        this.reaction = tl;
        tl.eventCallback('onComplete', () => {
            this.reaction = null;
        });
    }

    /** Glance towards a direction (-1..1 on each axis); 0, 0 looks ahead. */
    look(x: number, y = 0): void {
        if (!this.rig || this.reduced) {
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
            this.applyState(this.state);
        }
    }

    destroy(): void {
        this.destroyed = true;
        this.blinkCall?.kill();
        this.blinkAnim?.kill();
        this.talkCall?.kill();
        this.burstCall?.kill();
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

    private forEachAnim(fn: (anim: Anim) => void): void {
        [
            ...this.ambient,
            ...this.wings,
            this.tail,
            this.stateAnim,
            this.reaction,
            this.blinkCall,
            this.blinkAnim,
            this.talkCall,
            this.burstCall,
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

        this.startWings();
        this.scheduleBlink();
    }

    private stopAmbient(): void {
        this.blinkCall?.kill();
        this.blinkCall = null;
        this.blinkAnim?.progress(1).kill();
        this.blinkAnim = null;
        this.burstCall?.kill();
        this.burstCall = null;
        this.bursting = false;
        this.ambient.forEach((anim) => anim.revert());
        this.ambient = [];
        this.wings.forEach((anim) => anim.revert());
        this.wings = [];
        this.tail?.revert();
        this.tail = null;
    }

    /** Idle flutter or flight beats. The moth (guide) folds; dragons swing from the shoulder. */
    private startWings(): void {
        const { wingL, wingR } = this.rig!;
        this.wings.forEach((anim) => anim.revert());
        this.wings = [];

        if (this.reduced) {
            return;
        }

        const moth = this.element === 'guia';
        const fast = this.flying || this.bursting;
        const duration = fast ? 0.11 : 1.1;
        const pairs: [Element | null, 1 | -1][] = [
            [wingL, 1],
            [wingR, -1],
        ];

        this.wings = this.add(() =>
            pairs.flatMap(([wing, side]) => {
                if (!wing) {
                    return [];
                }

                const base = {
                    duration,
                    ease: 'sine.inOut',
                    yoyo: true,
                    repeat: -1,
                };

                if (moth) {
                    return [
                        gsap.fromTo(
                            wing,
                            { scaleX: 1 },
                            {
                                ...base,
                                scaleX: fast ? 0.55 : 0.88,
                                transformOrigin:
                                    side === 1 ? '100% 60%' : '0% 60%',
                            },
                        ),
                    ];
                }

                const [down, up] = fast ? [-14, 24] : [-3, 6];

                return [
                    gsap.fromTo(
                        wing,
                        { rotation: down * side, scaleX: 1 },
                        {
                            ...base,
                            rotation: up * side,
                            scaleX: fast ? 0.86 : 0.97,
                            transformOrigin:
                                side === 1 ? '100% 100%' : '0% 100%',
                        },
                    ),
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

        if (!rig || this.reduced) {
            return;
        }

        const open = [...rig.eyes, ...rig.pupils];
        const tl = gsap.timeline();
        tl.set(open, { opacity: 0 })
            .set(rig.lids, { opacity: 1 })
            .set(open, { opacity: 1 }, 0.12)
            .set(rig.lids, { opacity: 0 }, 0.12);

        if (Math.random() < 0.2) {
            tl.set(open, { opacity: 0 }, 0.26)
                .set(rig.lids, { opacity: 1 }, 0.26)
                .set(open, { opacity: 1 }, 0.38)
                .set(rig.lids, { opacity: 0 }, 0.38);
        }

        // An idle character sometimes glances around.
        if (this.state === 'idle' && !this.reaction && Math.random() < 0.3) {
            tl.to(
                rig.pupils,
                {
                    x: gsap.utils.random(-3, 3),
                    y: gsap.utils.random(-2, 2),
                    duration: 0.18,
                },
                0.1,
            ).to(rig.pupils, { x: 0, y: 0, duration: 0.25 }, '+=0.9');
        }

        this.blinkAnim?.progress(1).kill();
        this.blinkAnim = tl;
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

        this.stopStateAnim();
        this.reaction?.kill();
        this.reaction = null;
        this.setEnergy(STATE_ENERGY[state]);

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

    /** Anticipation, jump with wing beats, squash on landing (≈ 0.9 s). */
    private jump(height = 30): gsap.core.Timeline {
        const { pose, shadow, pupils } = this.rig!;
        const tl = gsap.timeline();

        tl.to(pupils, { x: 0, y: -1, scale: 1, duration: 0.15 }, 0)
            .to(
                pose,
                {
                    rotation: 0,
                    x: 0,
                    scaleX: 1.1,
                    scaleY: 0.88,
                    y: 0,
                    duration: 0.12,
                    ease: 'power1.in',
                },
                0,
            )
            .add(() => this.flapBurst(0.6))
            .to(pose, {
                y: -height,
                scaleX: 0.94,
                scaleY: 1.08,
                duration: 0.26,
                ease: 'power2.out',
            })
            .to(pose, {
                y: 0,
                scaleX: 1,
                scaleY: 1,
                duration: 0.2,
                ease: 'power2.in',
            })
            .to(pose, {
                scaleX: 1.1,
                scaleY: 0.9,
                duration: 0.07,
                ease: 'power1.out',
            })
            .to(pose, {
                scaleX: 1,
                scaleY: 1,
                duration: 0.3,
                ease: 'back.out(3)',
            });

        if (shadow) {
            tl.to(
                shadow,
                { scale: 0.72, duration: 0.26, ease: 'power2.out' },
                0.12,
            ).to(shadow, { scale: 1, duration: 0.2, ease: 'power2.in' }, 0.38);
        }

        return tl;
    }

    /** Shrink and tilt the head: gentle, never mocking (≈ 0.5 s). */
    private shrink(): gsap.core.Timeline {
        const { pose, pupils } = this.rig!;

        return gsap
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
