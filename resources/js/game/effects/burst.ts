import { gsap } from 'gsap';
import { prefersReduced } from './motion';

/** Particle effects drawn as small inline SVGs over a positioned layer. */
export type BurstKind = 'hearts' | 'sparkles' | 'stars' | 'confetti' | 'notes';

export type BurstOptions = {
    count?: number;
    /** Travel distance in px. */
    spread?: number;
    /** Particle size in px. */
    size?: number;
    colors?: string[];
    delay?: number;
    /** Defaults to the OS preference. Reduced = fade in place, no travel. */
    reduced?: boolean;
};

const INK = '#2b2540';

const PALETTE: Record<BurstKind, string[]> = {
    hearts: ['#ff7f94', '#ff9fb0', '#e86a4a'],
    sparkles: ['#fff3a0', '#ffc65a', '#ffffff'],
    stars: ['#ffc65a', '#f29a3a', '#fff3a0'],
    confetti: [
        '#ffc65a',
        '#8fbf6a',
        '#5aa6d6',
        '#e86a4a',
        '#9b86c9',
        '#f3b89a',
    ],
    notes: ['#d9cdf0', '#fbf4e4'],
};

const HEART =
    'M12 20.5C9 18.4 3 14.6 3 9.6 3 6.9 5.1 5 7.6 5c1.8 0 3.3 1 4.4 2.5C13.1 6 14.6 5 16.4 5 18.9 5 21 6.9 21 9.6c0 5-6 8.8-9 10.9Z';
const SPARKLE =
    'M12 2Q13.6 10.4 22 12Q13.6 13.6 12 22Q10.4 13.6 2 12Q10.4 10.4 12 2Z';
const STAR =
    'M12 2.8l2.6 5.6 6.1.7-4.5 4.2 1.2 6-5.4-3-5.4 3 1.2-6-4.5-4.2 6.1-.7Z';

function shape(kind: BurstKind, color: string): string {
    switch (kind) {
        case 'hearts':
            return `<path d="${HEART}" fill="${color}" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/><ellipse cx="8.4" cy="9" rx="2" ry="1.2" fill="#fff" opacity=".6" transform="rotate(-30 8.4 9)"/>`;
        case 'sparkles':
            return `<path d="${SPARKLE}" fill="${color}" stroke="#f29a3a" stroke-width="1.2" stroke-linejoin="round"/>`;
        case 'stars':
            return `<path d="${STAR}" fill="${color}" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round"/>`;
        case 'confetti':
            return `<rect x="7" y="3" width="10" height="18" rx="3" fill="${color}" stroke="${INK}" stroke-width="1.4"/>`;
        case 'notes':
            return `<rect x="3" y="5" width="18" height="14" rx="2" fill="${color}" stroke="${INK}" stroke-width="1.4"/><path d="M6 10h12M6 14h8" stroke="#5aa6d6" stroke-width="1.2" opacity=".6"/>`;
    }
}

function particle(kind: BurstKind, color: string, size: number): HTMLElement {
    const el = document.createElement('span');
    el.setAttribute('aria-hidden', 'true');
    el.style.cssText = `position:absolute;left:0;top:0;width:${size}px;height:${size}px;margin:${-size / 2}px 0 0 ${-size / 2}px;pointer-events:none;will-change:transform,opacity;z-index:30;`;
    // Static markup authored here (no user data).
    el.innerHTML = `<svg viewBox="0 0 24 24" width="100%" height="100%" style="display:block;overflow:visible">${shape(kind, color)}</svg>`;

    return el;
}

function travel(
    kind: BurstKind,
    spread: number,
    index: number,
    count: number,
): gsap.TweenVars {
    const random = gsap.utils.random;

    switch (kind) {
        case 'hearts':
            // Float up and sway, like released balloons.
            return {
                x: random(-spread * 0.6, spread * 0.6),
                y: random(-spread * 1.4, -spread * 0.8),
                rotation: random(-20, 20),
                duration: random(1.1, 1.6),
                ease: 'sine.out',
            };
        case 'confetti':
            return {
                x: random(-spread, spread),
                y: random(spread * 0.4, spread * 1.2),
                rotation: random(-540, 540),
                duration: random(1.2, 1.8),
                ease: 'power1.in',
            };
        default: {
            // Radial: evenly spread angles with a little jitter.
            const angle =
                (index / count) * Math.PI * 2 + random(-0.3, 0.3) - Math.PI / 2;
            const distance = random(spread * 0.5, spread);

            return {
                x: Math.cos(angle) * distance,
                y: Math.sin(angle) * distance,
                rotation: random(-90, 90),
                duration: random(0.6, 0.9),
                ease: 'power3.out',
            };
        }
    }
}

/**
 * Spawns `kind` particles at (x, y) px inside `layer` (which must be positioned)
 * and removes them when done. Resolves when the last one is gone.
 */
export function burst(
    layer: HTMLElement,
    x: number,
    y: number,
    kind: BurstKind,
    options: BurstOptions = {},
): Promise<void> {
    const reduced = options.reduced ?? prefersReduced();
    const count = Math.max(
        1,
        Math.round((options.count ?? 8) * (reduced ? 0.5 : 1)),
    );
    const spread = options.spread ?? 60;
    const size = options.size ?? 18;
    const colors = options.colors ?? PALETTE[kind];
    const delay = options.delay ?? 0;
    const random = gsap.utils.random;

    const promises = Array.from({ length: count }, (_, index) => {
        const color = colors[index % colors.length];
        const el = particle(kind, color, size * random(0.75, 1.2));
        layer.appendChild(el);

        return new Promise<void>((resolve) => {
            const done = (): void => {
                el.remove();
                resolve();
            };

            if (reduced) {
                gsap.set(el, {
                    x: x + random(-spread / 3, spread / 3),
                    y: y + random(-spread / 3, spread / 6),
                    opacity: 0,
                });
                gsap.timeline({ delay: delay + index * 0.04, onComplete: done })
                    .to(el, { opacity: 1, duration: 0.25 })
                    .to(el, { opacity: 0, duration: 0.5 }, '+=0.5');

                return;
            }

            const motion = travel(kind, spread, index, count);
            gsap.set(el, { x, y, scale: 0, opacity: 1, rotation: 0 });
            gsap.timeline({ delay: delay + index * 0.03, onComplete: done })
                .to(el, {
                    scale: 1,
                    duration: 0.22,
                    ease: 'back.out(3)',
                })
                .to(
                    el,
                    {
                        ...motion,
                        x: x + Number(motion.x ?? 0),
                        y: y + Number(motion.y ?? 0),
                    },
                    0,
                )
                .to(
                    el,
                    {
                        opacity: 0,
                        scale: kind === 'sparkles' ? 0.2 : 0.7,
                        duration: 0.35,
                    },
                    `>-0.35`,
                );
        });
    });

    return Promise.all(promises).then(() => undefined);
}

/** Same as burst(), centred on `target` (above its top by `lift` × its height). */
export function burstOver(
    layer: HTMLElement,
    target: Element,
    kind: BurstKind,
    options: BurstOptions & { lift?: number } = {},
): Promise<void> {
    const box = layer.getBoundingClientRect();
    const rect = target.getBoundingClientRect();
    const lift = options.lift ?? 0.3;

    return burst(
        layer,
        rect.left - box.left + rect.width / 2,
        rect.top - box.top + rect.height * lift,
        kind,
        options,
    );
}
