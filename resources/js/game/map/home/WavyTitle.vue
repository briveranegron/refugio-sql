<script setup lang="ts">
// The cover logo: chunky outlined Fredoka letters bobbing in a slow wave.
// Screen readers get the plain text once; the letters are presentation.
import { computed } from 'vue';

const props = withDefaults(
    defineProps<{
        text: string;
        as?: string;
    }>(),
    { as: 'h1' },
);

const letters = computed(() =>
    Array.from(props.text).map((char, i) => ({
        key: i,
        char,
        space: char === ' ',
    })),
);
</script>

<template>
    <component :is="as" class="wt" :aria-label="text">
        <span
            v-for="letter in letters"
            :key="letter.key"
            class="wt__letter rf-title-outline"
            :class="{ 'wt__letter--space': letter.space }"
            :style="{ '--i': letter.key }"
            aria-hidden="true"
            >{{ letter.space ? ' ' : letter.char }}</span
        >
    </component>
</template>

<style scoped>
.wt {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    margin: 0;
    font-size: clamp(3.1rem, 10vw, 7.25rem);
    line-height: 1;
    letter-spacing: 0.01em;
}

.wt__letter {
    display: inline-block;
    /* Thicker outline than the bar logo: this one is huge. */
    text-shadow:
        4px 0 0 var(--ink),
        -4px 0 0 var(--ink),
        0 4px 0 var(--ink),
        0 -4px 0 var(--ink),
        3px 3px 0 var(--ink),
        -3px 3px 0 var(--ink),
        3px -3px 0 var(--ink),
        -3px -3px 0 var(--ink),
        0 9px 0 var(--ink),
        3px 9px 0 var(--ink),
        -3px 9px 0 var(--ink);
    animation: wt-wave 3.4s ease-in-out infinite;
    animation-delay: calc(var(--i) * -0.22s);
}

/* "SQL" glows like a lantern. */
.wt__letter:nth-last-child(-n + 3) {
    color: var(--lantern);
}

.wt__letter--space {
    width: 0.32em;
}

@keyframes wt-wave {
    0%,
    100% {
        transform: translateY(0) rotate(-1.5deg);
    }
    50% {
        transform: translateY(-0.07em) rotate(1.5deg);
    }
}

@media (max-width: 520px) {
    .wt__letter {
        text-shadow:
            3px 0 0 var(--ink),
            -3px 0 0 var(--ink),
            0 3px 0 var(--ink),
            0 -3px 0 var(--ink),
            2px 2px 0 var(--ink),
            -2px 2px 0 var(--ink),
            2px -2px 0 var(--ink),
            -2px -2px 0 var(--ink),
            0 6px 0 var(--ink);
    }
}

@media (prefers-reduced-motion: reduce) {
    .wt__letter {
        animation: none;
    }
}
</style>
