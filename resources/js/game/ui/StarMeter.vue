<script setup lang="ts">
// 0..3 stars. With `animate`, the earned stars fill one by one with a bouncy
// pop (a plain fade under prefers-reduced-motion).
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { play } from '../audio/sfx';
import { prefersReducedMotion } from './motion';

const props = withDefaults(
    defineProps<{
        value: number;
        max?: number;
        size?: number;
        animate?: boolean;
        /** Delay between stars in ms when animating. */
        stagger?: number;
        /** Play a pop per star while animating. */
        sound?: boolean;
    }>(),
    { max: 3, size: 28, animate: false, stagger: 320, sound: false },
);

const filled = computed(() =>
    Math.max(0, Math.min(props.max, Math.round(props.value))),
);
const label = computed(
    () =>
        `${filled.value} de ${props.max} ${props.max === 1 ? 'estrella' : 'estrellas'}`,
);

// Bumping the key replays the fill animation.
const run = ref(0);
let timers: number[] = [];

function clearTimers(): void {
    timers.forEach((id) => window.clearTimeout(id));
    timers = [];
}

function replay(): void {
    run.value++;
    clearTimers();

    if (!props.animate || !props.sound || typeof window === 'undefined') {
        return;
    }

    for (let i = 0; i < filled.value; i++) {
        timers.push(
            window.setTimeout(
                () =>
                    i === props.max - 1
                        ? play('sparkle')
                        : play('tick', { rate: 1 + i * 0.12 }),
                120 + i * props.stagger,
            ),
        );
    }
}

watch(filled, replay);
watch(
    () => props.animate,
    (on) => {
        if (on) {
            replay();
        }
    },
    { immediate: true },
);
onBeforeUnmount(clearTimers);

const STAR =
    'M24 4.6l5.4 11.1 12.2 1.7-8.9 8.5 2.2 12.1L24 32.2 13.1 38l2.2-12.1-8.9-8.5 12.2-1.7z';

const reduced = prefersReducedMotion();
</script>

<template>
    <span
        :key="run"
        class="sm"
        :class="{ 'sm--animate': animate, 'sm--reduced': reduced }"
        role="img"
        :aria-label="label"
    >
        <svg
            v-for="i in max"
            :key="i"
            class="sm__star"
            :class="{ 'is-on': i <= filled }"
            :style="{ '--i': i - 1, '--stagger': `${stagger}ms` }"
            :width="size"
            :height="size"
            viewBox="0 0 48 48"
            aria-hidden="true"
        >
            <path
                :d="STAR"
                fill="rgba(43,37,64,.10)"
                stroke="#2b2540"
                stroke-opacity=".35"
                stroke-width="3"
                stroke-linejoin="round"
                stroke-dasharray="5 4"
            />
            <g class="sm__fill">
                <path
                    :d="STAR"
                    fill="#ffc65a"
                    stroke="#2b2540"
                    stroke-width="3.2"
                    stroke-linejoin="round"
                />
                <path
                    d="M17.5 18.5c1.6-.4 3-1.5 3.8-3.2"
                    fill="none"
                    stroke="#fff6c8"
                    stroke-width="3"
                    stroke-linecap="round"
                />
            </g>
        </svg>
    </span>
</template>

<style scoped>
.sm {
    display: inline-flex;
    align-items: center;
    gap: 0.15em;
}

.sm__star {
    display: block;
    overflow: visible;
}

.sm__fill {
    opacity: 0;
    transform-box: fill-box;
    transform-origin: center;
}

.sm__star.is-on .sm__fill {
    opacity: 1;
}

.sm--animate .sm__star.is-on .sm__fill {
    opacity: 0;
    transform: scale(0.2) rotate(-35deg);
    animation: sm-in 520ms cubic-bezier(0.3, 1.6, 0.5, 1) forwards;
    animation-delay: calc(var(--i) * var(--stagger) + 120ms);
}

.sm--animate.sm--reduced .sm__star.is-on .sm__fill {
    transform: none;
    animation-name: sm-fade;
    animation-timing-function: ease;
}

@keyframes sm-in {
    0% {
        opacity: 0;
        transform: scale(0.2) rotate(-35deg);
    }
    60% {
        opacity: 1;
        transform: scale(1.25) rotate(6deg);
    }
    100% {
        opacity: 1;
        transform: scale(1) rotate(0);
    }
}

@keyframes sm-fade {
    from {
        opacity: 0;
    }
    to {
        opacity: 1;
    }
}
</style>
