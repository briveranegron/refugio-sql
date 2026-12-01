<script setup lang="ts">
import { computed } from 'vue';
import { useReduced } from '../effects/motion';

const props = withDefaults(
    defineProps<{
        count?: number;
        /** Upper band where they live, as % of the height (0 = top). */
        top?: number;
        bottom?: number;
        paused?: boolean;
        color?: string;
    }>(),
    { count: 14, top: 10, bottom: 85, paused: false, color: '#fff3a0' },
);

const reduced = useReduced();

/** Deterministic pseudo-random, so the swarm does not jump on re-render. */
function seeded(seed: number): number {
    const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;

    return x - Math.floor(x);
}

const flies = computed(() =>
    Array.from({ length: props.count }, (_, i) => {
        const r = (k: number) => seeded(i * 7 + k);

        return {
            key: i,
            style: {
                left: `${(r(1) * 96 + 2).toFixed(2)}%`,
                top: `${(props.top + r(2) * (props.bottom - props.top)).toFixed(2)}%`,
                '--ff-size': `${(3 + r(3) * 4).toFixed(1)}px`,
                '--ff-dx': `${(r(4) * 60 - 30).toFixed(0)}px`,
                '--ff-dy': `${(r(5) * -40 - 8).toFixed(0)}px`,
                '--ff-move': `${(6 + r(6) * 7).toFixed(2)}s`,
                '--ff-glow': `${(1.6 + r(7) * 2.2).toFixed(2)}s`,
                '--ff-delay': `${(-r(8) * 8).toFixed(2)}s`,
                '--ff-color': props.color,
            },
        };
    }),
);
</script>

<template>
    <div
        class="fireflies pointer-events-none absolute inset-0 overflow-hidden"
        :class="{ 'is-paused': paused, 'is-reduced': reduced }"
        aria-hidden="true"
    >
        <span
            v-for="fly in flies"
            :key="fly.key"
            class="fireflies__fly"
            :style="fly.style"
        >
            <span class="fireflies__glow" />
        </span>
    </div>
</template>

<style scoped>
.fireflies__fly {
    position: absolute;
    width: var(--ff-size);
    height: var(--ff-size);
    animation: ff-wander var(--ff-move) ease-in-out var(--ff-delay) infinite
        alternate;
    will-change: transform;
}

.fireflies__glow {
    position: absolute;
    inset: calc(var(--ff-size) * -2);
    border-radius: 50%;
    background: radial-gradient(
        circle,
        #fffbe0 0 14%,
        var(--ff-color) 22%,
        rgb(255 198 90 / 0.35) 42%,
        transparent 70%
    );
    animation: ff-glow var(--ff-glow) ease-in-out var(--ff-delay) infinite
        alternate;
    will-change: opacity;
}

.is-paused .fireflies__fly,
.is-paused .fireflies__glow {
    animation-play-state: paused;
}

.is-reduced .fireflies__fly {
    animation: none;
}

.is-reduced .fireflies__glow {
    animation-duration: calc(var(--ff-glow) * 2);
}

@keyframes ff-wander {
    0% {
        transform: translate(0, 0);
    }
    50% {
        transform: translate(
            calc(var(--ff-dx) * 0.6),
            calc(var(--ff-dy) * -0.4)
        );
    }
    100% {
        transform: translate(var(--ff-dx), var(--ff-dy));
    }
}

@keyframes ff-glow {
    from {
        opacity: 0.15;
    }
    to {
        opacity: 1;
    }
}
</style>
