<script setup lang="ts">
// Full-screen valley at dusk (public/escenas/home.svg), inlined so its layers
// can move: soft mouse parallax on far/mid/near, the mist band drifting in a
// loop and the lantern halos flickering. Reduced motion: still picture.
import { gsap } from 'gsap';
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { loadDecorativeSvg } from '../../characters/svgLoader';
import { useReduced } from '../../effects/motion';

const reduced = useReduced();
const host = ref<HTMLElement | null>(null);
const ready = ref(false);

/** Max parallax travel per layer, in px (the art overflows ±40). */
const DEPTHS = [
    { selector: '.layer-far', depth: 8 },
    { selector: '.layer-mid', depth: 18 },
    { selector: '.layer-near', depth: 32 },
] as const;

let svg: SVGSVGElement | null = null;
let ambient: gsap.Context | null = null;
let movers: { x: gsap.QuickToFunc; y: gsap.QuickToFunc; depth: number }[] = [];
let disposed = false;

function onPointer(event: PointerEvent): void {
    if (movers.length === 0) {
        return;
    }

    const nx = (event.clientX / window.innerWidth) * 2 - 1;
    const ny = (event.clientY / window.innerHeight) * 2 - 1;

    for (const mover of movers) {
        mover.x(-nx * mover.depth);
        mover.y(-ny * mover.depth * 0.4);
    }
}

function stop(): void {
    ambient?.revert();
    ambient = null;
    movers = [];
    window.removeEventListener('pointermove', onPointer);
}

function start(): void {
    stop();

    const root = svg;

    if (!root || reduced.value) {
        return;
    }

    ambient = gsap.context(() => {
        const mist = root.querySelector('.layer-mist');

        if (mist) {
            gsap.fromTo(
                mist,
                { x: -220 },
                {
                    x: 220,
                    duration: 42,
                    ease: 'sine.inOut',
                    repeat: -1,
                    yoyo: true,
                },
            );
        }

        // Classes, not fill="url(#home-halo)": uniquifyIds rewrites the ids.
        root.querySelectorAll('.lantern-glow, .amb-glow').forEach((halo, i) => {
            gsap.to(halo, {
                opacity: 0.5,
                duration: 1.6 + (i % 4) * 0.45,
                ease: 'sine.inOut',
                repeat: -1,
                yoyo: true,
                delay: (i % 5) * 0.37,
            });
        });

        root.querySelectorAll('.amb-sway').forEach((plant, i) => {
            gsap.fromTo(
                plant,
                { rotation: -2 },
                {
                    rotation: 2,
                    transformOrigin: '50% 100%',
                    duration: 2.6 + (i % 3) * 0.5,
                    ease: 'sine.inOut',
                    repeat: -1,
                    yoyo: true,
                    delay: -(i % 4) * 0.7,
                },
            );
        });

        if (window.matchMedia('(pointer: fine)').matches) {
            movers = DEPTHS.flatMap(({ selector, depth }) => {
                const layer = root.querySelector(selector);

                return layer
                    ? [
                          {
                              x: gsap.quickTo(layer, 'x', {
                                  duration: 1.4,
                                  ease: 'power3.out',
                              }),
                              y: gsap.quickTo(layer, 'y', {
                                  duration: 1.4,
                                  ease: 'power3.out',
                              }),
                              depth,
                          },
                      ]
                    : [];
            });
        }
    }, root);

    if (movers.length > 0) {
        window.addEventListener('pointermove', onPointer, { passive: true });
    }
}

onMounted(async () => {
    try {
        const loaded = await loadDecorativeSvg(
            '/escenas/home.svg',
            'xMidYMid slice',
        );

        if (disposed || !host.value) {
            return;
        }

        loaded.style.overflow = 'hidden';
        host.value.replaceChildren(loaded);
        svg = loaded;
        ready.value = true;
        start();
    } catch {
        // The painted dusk below stays as the background.
    }
});

watch(reduced, start);

onBeforeUnmount(() => {
    disposed = true;
    stop();
});
</script>

<template>
    <div class="vc" :class="{ 'vc--ready': ready }" aria-hidden="true">
        <div ref="host" class="vc__art" />
    </div>
</template>

<style scoped>
.vc {
    position: absolute;
    inset: 0;
    overflow: hidden;
    /* Painted stand-in until the illustration arrives. */
    background:
        radial-gradient(
            120% 45% at 50% 100%,
            #4f7d4a 0%,
            #4f7d4a 55%,
            transparent 56%
        ),
        linear-gradient(
            180deg,
            var(--sky-1) 0%,
            var(--sky-2) 40%,
            var(--sky-3) 62%,
            var(--dusk) 78%
        );
}

.vc__art {
    position: absolute;
    inset: 0;
    opacity: 0;
    transition: opacity 700ms ease;
}

.vc--ready .vc__art {
    opacity: 1;
}

.vc__art :deep(svg) {
    display: block;
    width: 100%;
    height: 100%;
}

@media (prefers-reduced-motion: reduce) {
    .vc__art {
        transition: none;
    }
}
</style>
