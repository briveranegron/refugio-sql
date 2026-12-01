import { gsap } from 'gsap';
import type { DragonElement } from './catalog';
import type { AccentPart } from './rig';

type Anim = gsap.core.Animation;

const BOTTOM = '50% 100%';
const CENTER = '50% 50%';

/** Elements whose accent is one rigid piece (sprout, lantern glow). */
export const WHOLE_ACCENT: ReadonlySet<DragonElement> = new Set([
    'planta',
    'guia',
]);

function sortedBySize(parts: AccentPart[]): AccentPart[] {
    return [...parts].sort((a, b) => b.area - a.area);
}

/** Tiny pieces (sparks, motes) relative to the biggest one. */
function isSmall(part: AccentPart, biggest: number): boolean {
    return part.area < biggest * 0.12;
}

/** A spark that rises, fades and is born again. */
function rise(el: Element, distance: number, delay: number): Anim {
    return gsap
        .timeline({
            repeat: -1,
            delay,
            repeatDelay: gsap.utils.random(0.2, 1.2),
        })
        .fromTo(
            el,
            { y: 0, opacity: 0, scale: 0.4, transformOrigin: CENTER },
            { opacity: 1, scale: 1, duration: 0.35, ease: 'back.out(2)' },
        )
        .to(el, { y: -distance, duration: 1.4, ease: 'sine.out' }, 0.1)
        .to(el, { opacity: 0, scale: 0.6, duration: 0.45 }, '-=0.45');
}

function twinkle(el: Element, delay: number, scale = 1.25): Anim {
    return gsap
        .timeline({
            repeat: -1,
            delay,
            repeatDelay: gsap.utils.random(0.8, 2.4),
        })
        .to(el, {
            scale,
            opacity: 0.6,
            transformOrigin: CENTER,
            duration: 0.18,
            ease: 'power2.out',
        })
        .to(el, { scale: 1, opacity: 1, duration: 0.5, ease: 'sine.inOut' });
}

function bob(el: Element, y: number, rotation: number, delay: number): Anim {
    return gsap.to(el, {
        y,
        rotation,
        transformOrigin: CENTER,
        duration: gsap.utils.random(1.4, 2.2),
        ease: 'sine.inOut',
        yoyo: true,
        repeat: -1,
        delay,
    });
}

function flicker(el: Element): Anim {
    return gsap.to(el, {
        scaleY: 'random(0.9, 1.12)',
        scaleX: 'random(0.94, 1.05)',
        rotation: 'random(-3, 3)',
        transformOrigin: BOTTOM,
        duration: 0.16,
        ease: 'sine.inOut',
        repeat: -1,
        repeatRefresh: true,
    });
}

/**
 * Ambient motion of the c-accent pieces, by element. Only transform and opacity.
 * The caller collects the returned animations (they loop forever).
 */
export function accentMotion(
    element: DragonElement | null,
    parts: AccentPart[],
): Anim[] {
    if (parts.length === 0) {
        return [];
    }

    const random = gsap.utils.random;
    const ordered = sortedBySize(parts);
    const biggest = ordered[0].area || 1;

    switch (element) {
        case 'fuego':
            // The flame flickers from its base; loose embers float up.
            return ordered.map((part, i) =>
                i === 0 || !isSmall(part, biggest)
                    ? flicker(part.el)
                    : rise(part.el, random(8, 14), random(0, 1.5)),
            );
        case 'agua':
            // Bubbles rise, pop and come back.
            return ordered.map((part) =>
                rise(part.el, random(6, 12), random(0, 2)),
            );
        case 'planta':
            return ordered.map((part) =>
                gsap.fromTo(
                    part.el,
                    { rotation: -5 },
                    {
                        rotation: 6,
                        transformOrigin: BOTTOM,
                        duration: random(1.6, 2.2),
                        ease: 'sine.inOut',
                        yoyo: true,
                        repeat: -1,
                    },
                ),
            );
        case 'tormenta':
            return ordered.map((part) =>
                twinkle(
                    part.el,
                    random(0, 2),
                    isSmall(part, biggest) ? 1.4 : 1.15,
                ),
            );
        case 'roca':
            return ordered.map((part, i) =>
                i === 0
                    ? gsap.to(part.el, {
                          scale: 1.04,
                          transformOrigin: BOTTOM,
                          duration: 1.8,
                          ease: 'sine.inOut',
                          yoyo: true,
                          repeat: -1,
                      })
                    : twinkle(part.el, random(0, 2.5), 1.5),
            );
        case 'hielo':
            // Flakes drift and turn slowly.
            return ordered.flatMap((part) => [
                bob(part.el, random(-6, -3), 0, random(0, 1.5)),
                gsap.to(part.el, {
                    rotation: Math.random() < 0.5 ? 360 : -360,
                    transformOrigin: CENTER,
                    duration: random(10, 16),
                    ease: 'none',
                    repeat: -1,
                }),
            ]);
        case 'sombra':
            return ordered.map((part) => twinkle(part.el, random(0, 3), 1.18));
        case 'viento':
            // Dandelion seeds sway on the breeze.
            return ordered.map((part) =>
                gsap.to(part.el, {
                    x: random(2, 5),
                    y: random(-7, -3),
                    rotation: random(-12, 12),
                    transformOrigin: BOTTOM,
                    duration: random(1.6, 2.6),
                    ease: 'sine.inOut',
                    yoyo: true,
                    repeat: -1,
                    delay: random(0, 1),
                }),
            );
        case 'guia':
            return ordered.map((part) =>
                gsap.to(part.el, {
                    opacity: 0.7,
                    scale: 1.05,
                    transformOrigin: CENTER,
                    duration: 1.6,
                    ease: 'sine.inOut',
                    yoyo: true,
                    repeat: -1,
                }),
            );
        default:
            return ordered.map((part) => bob(part.el, -4, 3, random(0, 1)));
    }
}
