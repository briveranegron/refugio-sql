<script setup lang="ts">
import { gsap } from 'gsap';
import { onBeforeUnmount, ref } from 'vue';
import { useReduced } from '../effects/motion';

const props = withDefaults(
    defineProps<{
        /** 0..1: how thick the resting mist is. */
        density?: number;
        paused?: boolean;
        tint?: string;
        /** The mist lifts for good (a 2 s fade; the game's finale). */
        lifted?: boolean;
    }>(),
    { density: 0.6, paused: false, tint: '217 205 240', lifted: false },
);

const reduced = useReduced();
const puffEl = ref<HTMLElement | null>(null);
let puffAnim: gsap.core.Timeline | null = null;

const BANDS = [
    { top: 52, height: 34, width: 70, left: -10, duration: 38, delay: -4 },
    { top: 64, height: 30, width: 85, left: 30, duration: 52, delay: -21 },
    { top: 74, height: 30, width: 75, left: -25, duration: 45, delay: -12 },
] as const;

/**
 * A gust of mist sweeps across the scene (wrong answer).
 * Resolves when it has passed.
 */
function puff(): Promise<void> {
    const el = puffEl.value;

    if (!el) {
        return Promise.resolve();
    }

    puffAnim?.kill();

    return new Promise((resolve) => {
        if (reduced.value) {
            puffAnim = gsap
                .timeline({ onComplete: resolve })
                .set(el, { xPercent: 0, opacity: 0 })
                .to(el, { opacity: 0.85, duration: 0.35 })
                .to(el, { opacity: 0, duration: 0.6 }, '+=0.5');

            return;
        }

        puffAnim = gsap
            .timeline({ onComplete: resolve })
            .set(el, { xPercent: -110, opacity: 0, scaleY: 0.8 })
            .to(el, { opacity: 0.95, duration: 0.25 }, 0)
            .to(
                el,
                { xPercent: 0, scaleY: 1, duration: 0.55, ease: 'power2.out' },
                0,
            )
            .to(el, { xPercent: 110, duration: 0.9, ease: 'power1.in' }, 0.75)
            .to(el, { opacity: 0, duration: 0.5 }, 1.15);
    });
}

onBeforeUnmount(() => {
    puffAnim?.kill();
    puffAnim = null;
});

defineExpose({ puff });
</script>

<template>
    <div
        class="mist pointer-events-none absolute inset-0 overflow-hidden"
        :class="{ 'is-paused': paused, 'is-reduced': reduced }"
        :style="{ '--mist-rgb': tint, opacity: lifted ? 0 : density }"
        aria-hidden="true"
    >
        <span
            v-for="(band, i) in BANDS"
            :key="i"
            class="mist__band"
            :style="{
                top: `${band.top}%`,
                height: `${band.height}%`,
                width: `${band.width}%`,
                left: `${band.left}%`,
                animationDuration: `${band.duration}s`,
                animationDelay: `${band.delay}s`,
            }"
        />
        <span ref="puffEl" class="mist__puff" />
    </div>
</template>

<style scoped>
.mist {
    transition: opacity 2s ease-out;
}

.mist__band {
    position: absolute;
    border-radius: 50%;
    background: radial-gradient(
        closest-side,
        rgb(var(--mist-rgb) / 0.75),
        rgb(var(--mist-rgb) / 0.35) 55%,
        transparent
    );
    animation: mist-drift linear infinite alternate;
    will-change: transform;
}

.mist__puff {
    position: absolute;
    inset: 10% -10% 0;
    border-radius: 50%;
    background: radial-gradient(
        closest-side,
        rgb(var(--mist-rgb) / 0.95),
        rgb(var(--mist-rgb) / 0.7) 50%,
        transparent
    );
    opacity: 0;
    will-change: transform, opacity;
}

.is-paused .mist__band {
    animation-play-state: paused;
}

.is-reduced .mist__band {
    animation: none;
}

@keyframes mist-drift {
    from {
        transform: translateX(-12%);
    }
    to {
        transform: translateX(18%);
    }
}
</style>
