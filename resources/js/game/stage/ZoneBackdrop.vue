<script setup lang="ts">
import { gsap } from 'gsap';
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { isSafeSlug } from '../characters/catalog';
import { loadDecorativeSvg } from '../characters/svgLoader';
import { AnimGroup } from '../effects/animGroup';
import { useReduced } from '../effects/motion';

/**
 * Layered habitat of a zone (public/escenas/zona-{zone}.svg, viewBox 1600×320,
 * ground at y≈270). Bottom-anchored "slice": the ground stays at a known place.
 */
const props = withDefaults(
    defineProps<{
        zone: string;
        paused?: boolean;
        /** Source file pattern; {zone} is replaced. */
        src?: string;
    }>(),
    { paused: false, src: '/escenas/zona-{zone}.svg' },
);

const emit = defineEmits<{ loaded: [ok: boolean] }>();

/** Parallax travel of each layer, in viewBox units. */
const LAYERS = [
    { selector: '.layer-far', depth: 6 },
    { selector: '.layer-mid', depth: 14 },
    { selector: '.layer-near', depth: 24 },
] as const;

type ParallaxMover = {
    el: Element;
    x: gsap.QuickToFunc;
    y: gsap.QuickToFunc;
    depth: number;
};

const host = ref<HTMLElement | null>(null);
const reduced = useReduced();
const anims = new AnimGroup();

let svg: SVGSVGElement | null = null;
let movers: ParallaxMover[] = [];
let loadId = 0;

function stopMotion(): void {
    anims.revert();

    if (movers.length > 0) {
        gsap.killTweensOf(movers.map((mover) => mover.el));
        gsap.set(
            movers.map((mover) => mover.el),
            { x: 0, y: 0 },
        );
    }

    movers = [];
}

function startMotion(): void {
    stopMotion();

    if (!svg || reduced.value) {
        return;
    }

    const root = svg;
    const random = gsap.utils.random;
    anims.setPaused(false);

    movers = LAYERS.flatMap(({ selector, depth }) => {
        const layer = root.querySelector(selector);

        return layer
            ? [
                  {
                      el: layer,
                      x: gsap.quickTo(layer, 'x', {
                          duration: 1.2,
                          ease: 'power3.out',
                      }),
                      y: gsap.quickTo(layer, 'y', {
                          duration: 1.2,
                          ease: 'power3.out',
                      }),
                      depth,
                  },
              ]
            : [];
    });

    root.querySelectorAll('.layer-mist').forEach((el, i) => {
        anims.track(
            gsap.fromTo(
                el,
                { x: i % 2 ? 40 : -40 },
                {
                    x: i % 2 ? -50 : 50,
                    duration: random(14, 20),
                    ease: 'sine.inOut',
                    yoyo: true,
                    repeat: -1,
                },
            ),
        );
    });

    root.querySelectorAll('.amb-glow, .lantern-glow').forEach((el) => {
        anims.track(
            gsap.to(el, {
                opacity: 0.55,
                scale: 1.08,
                transformOrigin: '50% 50%',
                duration: random(1.4, 2.4),
                ease: 'sine.inOut',
                yoyo: true,
                repeat: -1,
            }),
        );
    });

    root.querySelectorAll('.amb-sway').forEach((el) => {
        anims.track(
            gsap.fromTo(
                el,
                { rotation: -2 },
                {
                    rotation: 2,
                    transformOrigin: '50% 100%',
                    duration: random(2.4, 3.6),
                    ease: 'sine.inOut',
                    yoyo: true,
                    repeat: -1,
                },
            ),
        );
    });

    anims.setPaused(props.paused);
}

/** nx, ny in -1..1: pointer relative to the scene centre. */
function setPointer(nx: number, ny: number): void {
    if (reduced.value || props.paused) {
        return;
    }

    for (const mover of movers) {
        mover.x(-nx * mover.depth);
        mover.y(-ny * mover.depth * 0.4);
    }
}

async function load(): Promise<void> {
    const id = ++loadId;
    stopMotion();

    if (!isSafeSlug(props.zone)) {
        emit('loaded', false);

        return;
    }

    try {
        const next = await loadDecorativeSvg(
            props.src.replace('{zone}', props.zone),
            'xMidYMax slice',
        );

        if (id !== loadId || !host.value) {
            return;
        }

        next.style.overflow = 'hidden';
        host.value.replaceChildren(next);
        svg = next;
        startMotion();
        emit('loaded', true);
    } catch {
        // The painted fallback stays; the scene is decorative.
        emit('loaded', false);
    }
}

onMounted(load);
watch(() => [props.zone, props.src], load);
watch(reduced, startMotion);
watch(
    () => props.paused,
    (paused) => anims.setPaused(paused),
);

onBeforeUnmount(() => {
    loadId += 1;
    stopMotion();
    svg = null;
});

defineExpose({ setPointer });
</script>

<template>
    <div
        class="zone-backdrop absolute inset-0 overflow-hidden"
        aria-hidden="true"
    >
        <!-- Painted fallback (dusk sky + meadow) while the SVG loads or if it is missing. -->
        <div class="zone-backdrop__fallback absolute inset-0" />
        <div ref="host" class="pointer-events-none absolute inset-0" />
    </div>
</template>

<style scoped>
.zone-backdrop__fallback {
    background:
        radial-gradient(
            120% 60% at 50% 118%,
            var(--moss, #4f7d4a) 0 45%,
            transparent 46%
        ),
        radial-gradient(
            90% 40% at 20% 100%,
            var(--leaf, #8fbf6a) 0 40%,
            transparent 41%
        ),
        linear-gradient(
            180deg,
            var(--sky-2, #4b3f7a) 0%,
            var(--sky-3, #9b86c9) 48%,
            var(--dusk, #f3b89a) 78%
        );
}
</style>
