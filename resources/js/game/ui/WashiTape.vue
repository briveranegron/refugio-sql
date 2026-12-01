<script setup lang="ts">
// A strip of translucent washi tape with torn (zig-zag) ends.
// Position it from the parent (absolute); it only draws itself.
import { computed } from 'vue';

export type WashiColor = 'lantern' | 'mint' | 'lilac' | 'rose' | 'sky';

const props = withDefaults(
    defineProps<{
        /** Palette name or any CSS color. */
        color?: WashiColor | string;
        angle?: number;
        width?: number;
        pattern?: 'plain' | 'stripes' | 'dots';
    }>(),
    { color: 'lantern', angle: -3, width: 88, pattern: 'stripes' },
);

const PALETTE = ['lantern', 'mint', 'lilac', 'rose', 'sky'];

const fill = computed(() =>
    PALETTE.includes(props.color) ? `var(--washi-${props.color})` : props.color,
);
</script>

<template>
    <span
        class="washi"
        :class="`washi--${pattern}`"
        :style="{
            '--washi-fill': fill,
            width: `${width}px`,
            transform: `rotate(${angle}deg)`,
        }"
        aria-hidden="true"
    />
</template>

<style scoped>
.washi {
    display: block;
    height: 24px;
    background-color: var(--washi-fill);
    clip-path: polygon(
        0% 6%,
        3% 0%,
        97% 0%,
        100% 8%,
        97.5% 22%,
        100% 38%,
        97.5% 54%,
        100% 70%,
        97.5% 86%,
        100% 100%,
        3% 100%,
        0% 92%,
        2.5% 76%,
        0% 60%,
        2.5% 44%,
        0% 28%,
        2.5% 14%
    );
    box-shadow: inset 0 0 0 100px rgba(255, 255, 255, 0.08);
    pointer-events: none;
}

.washi--stripes {
    background-image: repeating-linear-gradient(
        -45deg,
        rgba(255, 255, 255, 0.32) 0 5px,
        transparent 5px 11px
    );
}

.washi--dots {
    background-image: radial-gradient(
        rgba(255, 255, 255, 0.55) 1.6px,
        transparent 2px
    );
    background-size: 9px 9px;
}
</style>
