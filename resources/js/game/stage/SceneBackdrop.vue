<script setup lang="ts">
import { usePreferredReducedMotion } from '@vueuse/core';
import { gsap } from 'gsap';
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { loadSvg } from '../characters/svgLoader';

const props = withDefaults(
    defineProps<{
        /** 'recepcion' | 'corrales' | 'niebla' (any file in /public/escenas). */
        zone: string;
        /** Multiplier for the mouse parallax (0 disables it). */
        parallax?: number;
    }>(),
    { parallax: 1 },
);

/** Shown while the SVG loads (and if it fails). */
const FALLBACK_COLORS: Record<string, string> = {
    recepcion: '#fde8cf',
    corrales: '#dcf0f2',
    niebla: '#cbc3e3',
};

/** How far each layer travels, in viewBox units (scenes are 1600×900 with overscan). */
const LAYERS = [
    { selector: '.bg-far', depth: 6 },
    { selector: '.bg-mid', depth: 14 },
    { selector: '.bg-near', depth: 26 },
] as const;

const host = ref<HTMLElement | null>(null);
const reducedMotion = usePreferredReducedMotion();
const reduced = computed(() => reducedMotion.value === 'reduce');
const background = computed(() => FALLBACK_COLORS[props.zone] ?? '#fbf5ea');

let svg: SVGSVGElement | null = null;
let ctx: gsap.Context | null = null;
let movers: { x: gsap.QuickToFunc; y: gsap.QuickToFunc; depth: number }[] = [];
let loadId = 0;

function onPointerMove(event: PointerEvent): void {
    const nx = (event.clientX / window.innerWidth - 0.5) * 2;
    const ny = (event.clientY / window.innerHeight - 0.5) * 2;

    for (const mover of movers) {
        mover.x(-nx * mover.depth * props.parallax);
        mover.y(-ny * mover.depth * 0.5 * props.parallax);
    }
}

function stopMotion(): void {
    window.removeEventListener('pointermove', onPointerMove);
    movers = [];
    ctx?.revert();
    ctx = null;
}

function startMotion(): void {
    stopMotion();

    if (!svg || reduced.value) {
        return;
    }

    const root = svg;
    const random = gsap.utils.random;

    ctx = gsap.context(() => {
        movers = LAYERS.flatMap(({ selector, depth }) => {
            const layer = root.querySelector(selector);

            return layer
                ? [
                      {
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

        root.querySelectorAll('.amb-float').forEach((el) => {
            gsap.to(el, {
                y: random(-22, -10),
                x: random(-8, 8),
                opacity: random(0.4, 0.8),
                duration: random(2.4, 4),
                delay: random(0, 2),
                ease: 'sine.inOut',
                yoyo: true,
                repeat: -1,
            });
        });

        root.querySelectorAll('.amb-drift').forEach((el) => {
            gsap.to(el, {
                x: random(30, 60) * (Math.random() < 0.5 ? -1 : 1),
                duration: random(8, 13),
                ease: 'sine.inOut',
                yoyo: true,
                repeat: -1,
            });
        });

        root.querySelectorAll('.amb-glow').forEach((el) => {
            gsap.to(el, {
                scale: 1.12,
                opacity: 0.25,
                transformOrigin: '50% 50%',
                duration: random(1.6, 2.4),
                ease: 'sine.inOut',
                yoyo: true,
                repeat: -1,
            });
        });
    }, root);

    if (props.parallax > 0) {
        window.addEventListener('pointermove', onPointerMove, {
            passive: true,
        });
    }
}

async function load(): Promise<void> {
    const id = ++loadId;
    stopMotion();

    if (!/^[a-z0-9-]+$/.test(props.zone)) {
        return;
    }

    try {
        const next = await loadSvg(`/escenas/${props.zone}.svg`);

        if (id !== loadId || !host.value) {
            return;
        }

        next.querySelector('title')?.remove();
        next.removeAttribute('role');
        next.removeAttribute('aria-label');
        next.setAttribute('aria-hidden', 'true');
        next.setAttribute('focusable', 'false');
        next.setAttribute('width', '100%');
        next.setAttribute('height', '100%');
        next.setAttribute('preserveAspectRatio', 'xMidYMid slice');
        next.style.display = 'block';

        host.value.replaceChildren(next);
        svg = next;
        startMotion();
    } catch {
        // The fallback colour stays; the scene is decorative.
    }
}

onMounted(load);
watch(() => props.zone, load);
watch(reduced, startMotion);
watch(
    () => props.parallax,
    () => {
        if (svg) {
            startMotion();
        }
    },
);

onBeforeUnmount(() => {
    loadId += 1;
    stopMotion();
    svg = null;
});
</script>

<template>
    <div
        class="relative overflow-hidden"
        :style="{ backgroundColor: background }"
    >
        <div
            ref="host"
            class="pointer-events-none absolute inset-0"
            aria-hidden="true"
        />
        <div class="relative">
            <slot />
        </div>
    </div>
</template>
