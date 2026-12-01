import { gsap } from 'gsap';
import type { CharacterDriver, CharacterState } from '../types';
import { loadSvg } from './svgLoader';

export type CharacterTrigger = Parameters<CharacterDriver['fire']>[0];

type Mouth = 'neutral' | 'happy' | 'sad';
type Anim = gsap.core.Animation;

/** Live handles into one inlined character SVG (classes defined in docs/CONTRATO.md). */
type Rig = {
    svg: SVGSVGElement;
    /** Wrapper created at mount: jumps, tilts and squash happen here. */
    pose: SVGGElement;
    /** `.c-body`: only breathes, so it never fights the pose. */
    body: Element;
    shadow: Element | null;
    eyes: Element[];
    pupils: Element[];
    lids: Element[];
    mouths: Record<Mouth, Element[]>;
    accents: SVGElement[];
};

const SVG_NS = 'http://www.w3.org/2000/svg';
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

function all(root: ParentNode, selector: string): Element[] {
    return Array.from(root.querySelectorAll(selector));
}

function buildRig(svg: SVGSVGElement): Rig {
    const shadow = svg.querySelector('.c-shadow');
    let body = svg.querySelector('.c-body');

    if (!body) {
        // Art without a .c-body group: wrap everything except the shadow.
        body = document.createElementNS(SVG_NS, 'g');
        Array.from(svg.childNodes)
            .filter(
                (node) => node !== shadow && !(node instanceof SVGTitleElement),
            )
            .forEach((node) => body!.appendChild(node));
        svg.appendChild(body);
    }

    const pose = document.createElementNS(SVG_NS, 'g');
    body.replaceWith(pose);
    pose.appendChild(body);

    return {
        svg,
        pose,
        body,
        shadow,
        eyes: all(svg, '.c-eye'),
        pupils: all(svg, '.c-pupil'),
        lids: all(svg, '.c-lid'),
        mouths: {
            neutral: all(svg, '.c-mouth-neutral'),
            happy: all(svg, '.c-mouth-happy'),
            sad: all(svg, '.c-mouth-sad'),
        },
        accents: all(svg, '.c-accent').filter(
            (el): el is SVGElement => el instanceof SVGElement,
        ),
    };
}

/**
 * CharacterDriver that inlines a layered SVG and animates it with GSAP.
 * One gsap.context per instance, so destroy() reverts everything it created.
 */
export class SvgGsapDriver implements CharacterDriver {
    private host: HTMLElement | null = null;
    private rig: Rig | null = null;
    private ctx: gsap.Context | null = null;
    private state: CharacterState = 'idle';
    private reduced = false;
    private destroyed = false;
    private mouth: Mouth = 'neutral';

    private ambient: Anim[] = [];
    private stateAnim: Anim | null = null;
    private reaction: Anim | null = null;
    private blinkCall: Anim | null = null;
    private blinkAnim: Anim | null = null;
    private talkCall: Anim | null = null;

    constructor(private readonly src: string) {}

    async mount(el: HTMLElement): Promise<void> {
        const svg = await loadSvg(this.src);

        if (this.destroyed) {
            return;
        }

        svg.querySelector('title')?.remove();
        svg.removeAttribute('role');
        svg.removeAttribute('aria-label');
        svg.setAttribute('aria-hidden', 'true');
        svg.setAttribute('focusable', 'false');
        svg.setAttribute('width', '100%');
        svg.setAttribute('height', '100%');
        svg.style.display = 'block';
        svg.style.overflow = 'visible';

        el.replaceChildren(svg);
        this.host = el;
        this.rig = buildRig(svg);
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
    }

    setState(state: CharacterState): void {
        const isLoop =
            state === 'idle' || state === 'thinking' || state === 'talking';

        if (state === this.state && isLoop) {
            return;
        }

        this.state = state;

        if (this.rig) {
            this.applyState(state);
        }
    }

    fire(trigger: CharacterTrigger): void {
        if (!this.rig) {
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

    destroy(): void {
        this.destroyed = true;
        this.blinkCall?.kill();
        this.blinkAnim?.kill();
        this.talkCall?.kill();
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
        const random = gsap.utils.random;

        this.ambient = this.add(() => {
            const anims: Anim[] = [
                gsap.to(rig.body, {
                    scaleY: 1.025,
                    scaleX: 0.99,
                    transformOrigin: BOTTOM,
                    duration: 1.75,
                    ease: 'sine.inOut',
                    yoyo: true,
                    repeat: -1,
                }),
            ];

            for (const el of rig.accents) {
                const transformOrigin = el.dataset.origin ?? BOTTOM;
                const common = {
                    transformOrigin,
                    ease: 'sine.inOut',
                    yoyo: true,
                    repeat: -1,
                    delay: random(0, 1),
                };

                switch (el.dataset.motion) {
                    case 'flap':
                        anims.push(
                            gsap.to(el, {
                                ...common,
                                scaleX: 0.86,
                                duration: random(0.8, 1.1),
                            }),
                        );
                        break;
                    case 'float':
                        anims.push(
                            gsap.to(el, {
                                ...common,
                                y: -7,
                                opacity: 0.65,
                                duration: random(1.4, 2),
                            }),
                        );
                        break;
                    case 'flicker':
                        anims.push(
                            gsap.to(el, {
                                ...common,
                                yoyo: false,
                                scale: 'random(0.88, 1.15)',
                                opacity: 'random(0.7, 1)',
                                duration: 0.35,
                                repeatRefresh: true,
                            }),
                        );
                        break;
                    case 'twinkle':
                        anims.push(
                            gsap.to(el, {
                                ...common,
                                scale: 1.08,
                                opacity: 0.75,
                                duration: random(1, 1.6),
                            }),
                        );
                        break;
                    case 'bob':
                        anims.push(
                            gsap.to(el, {
                                ...common,
                                y: -3,
                                rotation: 2,
                                duration: random(0.9, 1.3),
                            }),
                        );
                        break;
                    case 'glow':
                        anims.push(
                            gsap.to(el, {
                                ...common,
                                scale: 1.08,
                                opacity: 0.7,
                                duration: 1.8,
                            }),
                        );
                        break;
                    default: {
                        const angle = random(4, 7);
                        anims.push(
                            gsap.fromTo(
                                el,
                                { rotation: -angle },
                                {
                                    ...common,
                                    rotation: angle,
                                    duration: random(1.4, 2.2),
                                },
                            ),
                        );
                    }
                }
            }

            return anims;
        });

        this.scheduleBlink();
    }

    private stopAmbient(): void {
        this.blinkCall?.kill();
        this.blinkCall = null;
        this.blinkAnim?.progress(1).kill();
        this.blinkAnim = null;
        this.ambient.forEach((anim) => anim.revert());
        this.ambient = [];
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

    /** Anticipation, jump, squash on landing (≈ 0.8 s). */
    private jump(height = 30): gsap.core.Timeline {
        const { pose, shadow, pupils } = this.rig!;
        const tl = gsap.timeline();

        tl.to(pupils, { x: 0, y: -1, scale: 1, duration: 0.15 }, 0)
            .to(
                pose,
                {
                    rotation: 0,
                    scaleX: 1.08,
                    scaleY: 0.9,
                    y: 0,
                    duration: 0.09,
                    ease: 'power1.in',
                },
                0,
            )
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
                scaleX: 1.08,
                scaleY: 0.92,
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
                0.09,
            ).to(shadow, { scale: 1, duration: 0.2, ease: 'power2.in' }, 0.35);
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
                tl.add(this.jump()).to({}, { duration: 0.6 });
                break;
            case 'wrong':
                this.setMouth('sad');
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
