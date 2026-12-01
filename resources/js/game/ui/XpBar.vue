<script setup lang="ts">
// XP progress inside the current rank. When xp grows, the bar fills
// (scaleX), the number counts up and a "+N XP" chip floats away.
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { prefersReducedMotion } from './motion';
import { rankForXp, rankProgress, RANKS } from './ranks';
import type { RankInfo } from './ranks';

const props = withDefaults(
    defineProps<{
        xp: number;
        rank?: RankInfo | null;
        /** 'sky' = light text for the top bar; 'paper' = ink text on cards. */
        tone?: 'sky' | 'paper';
        compact?: boolean;
    }>(),
    { rank: null, tone: 'sky', compact: false },
);

const current = computed(() => props.rank ?? rankForXp(props.xp));
const progress = computed(() => rankProgress(props.xp, current.value));
const nextTitle = computed(() => {
    const index = RANKS.findIndex((r) => r.key === current.value.key);

    return RANKS[index + 1]?.title ?? null;
});

const shown = ref(props.xp);
const gain = ref<{ id: number; amount: number } | null>(null);
let frame = 0;
let gainTimer = 0;

function countTo(to: number): void {
    cancelAnimationFrame(frame);
    const from = shown.value;
    const start = performance.now();
    const duration = 800;

    const step = (now: number): void => {
        const t = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - t, 3);
        shown.value = Math.round(from + (to - from) * eased);

        if (t < 1) {
            frame = requestAnimationFrame(step);
        }
    };

    frame = requestAnimationFrame(step);
}

watch(
    () => props.xp,
    (to, from) => {
        if (to > from) {
            gain.value = { id: Date.now(), amount: to - from };
            window.clearTimeout(gainTimer);
            gainTimer = window.setTimeout(() => (gain.value = null), 1800);
        }

        if (prefersReducedMotion() || to < from) {
            shown.value = to;

            return;
        }

        countTo(to);
    },
);

onBeforeUnmount(() => {
    cancelAnimationFrame(frame);
    window.clearTimeout(gainTimer);
});

const ariaText = computed(() =>
    current.value.nextAt === null
        ? `${props.xp} XP: rango máximo alcanzado`
        : `${props.xp} XP; faltan ${Math.max(0, current.value.nextAt - props.xp)} para ${nextTitle.value ?? 'el siguiente rango'}`,
);
</script>

<template>
    <div
        class="xb"
        :class="[`xb--${tone}`, { 'xb--compact': compact }]"
        role="progressbar"
        :aria-valuemin="0"
        :aria-valuemax="100"
        :aria-valuenow="Math.round(progress * 100)"
        :aria-valuetext="ariaText"
        aria-label="Experiencia"
    >
        <div class="xb__track">
            <div
                class="xb__fill"
                :style="{ transform: `scaleX(${progress})` }"
            />
            <div class="xb__shine" aria-hidden="true" />
        </div>
        <span class="xb__label" aria-hidden="true">
            <strong>{{ shown }}</strong>
            <template v-if="current.nextAt !== null && !compact">
                / {{ current.nextAt }}</template
            >
            XP
        </span>
        <span v-if="gain" :key="gain.id" class="xb__gain" aria-hidden="true">
            +{{ gain.amount }} XP
        </span>
    </div>
</template>

<style scoped>
.xb {
    position: relative;
    display: inline-flex;
    align-items: center;
    gap: 0.55rem;
    min-width: 0;
}

.xb__track {
    position: relative;
    flex: 1 1 auto;
    width: 8.5rem;
    height: 16px;
    overflow: hidden;
    border: 2.5px solid var(--ink);
    border-radius: 999px;
    background-color: rgba(43, 37, 64, 0.55);
    box-shadow: 0 2px 0 var(--ink);
}

.xb--sky .xb__track {
    /* Visible even at 0 XP on the indigo sky. */
    border-width: 2px;
    background-color: rgba(255, 255, 255, 0.25);
    box-shadow:
        0 2px 0 var(--ink),
        0 0 0 1.5px rgba(255, 250, 240, 0.25);
}

.xb--paper .xb__track {
    background-color: var(--paper-3);
}

.xb__fill {
    position: absolute;
    inset: 0;
    transform-origin: left center;
    background-color: var(--lantern);
    background-image: repeating-linear-gradient(
        -45deg,
        rgba(255, 255, 255, 0.28) 0 6px,
        transparent 6px 12px
    );
    transition: transform 800ms cubic-bezier(0.22, 1, 0.36, 1);
}

.xb__shine {
    position: absolute;
    top: 2px;
    left: 6px;
    right: 6px;
    height: 3px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.45);
}

.xb__label {
    flex: none;
    font-family: var(--font-title);
    font-weight: 500;
    font-size: 0.9rem;
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
}

.xb__label strong {
    font-weight: 700;
}

.xb--sky .xb__label {
    color: var(--paper);
    text-shadow: 0 2px 0 rgba(43, 37, 64, 0.6);
}

.xb--paper .xb__label {
    color: var(--ink);
}

.xb--compact .xb__track {
    width: 5rem;
    height: 14px;
}

.xb__gain {
    position: absolute;
    right: 0;
    top: calc(100% + 6px);
    padding: 0.1rem 0.45rem;
    border: 2px solid var(--ink);
    border-radius: 999px;
    background: var(--lantern);
    color: var(--ink);
    font-family: var(--font-title);
    font-weight: 700;
    font-size: 0.8rem;
    pointer-events: none;
    animation: xb-rise 1.7s ease-out forwards;
}

@keyframes xb-rise {
    0% {
        opacity: 0;
        transform: translateY(6px) scale(0.7);
    }
    15% {
        opacity: 1;
        transform: translateY(0) scale(1.08);
    }
    70% {
        opacity: 1;
        transform: translateY(-6px) scale(1);
    }
    100% {
        opacity: 0;
        transform: translateY(-14px) scale(1);
    }
}

@media (prefers-reduced-motion: reduce) {
    .xb__fill {
        transition: none;
    }

    .xb__gain {
        animation: rf-fade-in 300ms ease both;
    }
}
</style>
