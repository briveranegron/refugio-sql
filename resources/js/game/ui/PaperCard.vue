<script setup lang="ts">
// A card of the field notebook: grid cardstock ("card") or a pale ruled note
// ("note"), slightly tilted and held with washi tape.
import { computed } from 'vue';
import GameIcon from './GameIcon.vue';
import WashiTape from './WashiTape.vue';
import type { WashiColor } from './WashiTape.vue';

const props = withDefaults(
    defineProps<{
        /** Rotation in degrees (REDISENO: ±0.6–1.2). */
        tilt?: number;
        tape?: 'top' | 'corner' | null;
        tapeColor?: WashiColor | string;
        variant?: 'card' | 'note';
        /** Optional heading drawn in the card's header. */
        title?: string;
        /** Icon (public/ui) next to the title. */
        icon?: string;
        as?: string;
        padded?: boolean;
    }>(),
    {
        tilt: 0,
        tape: null,
        tapeColor: 'lantern',
        variant: 'card',
        title: undefined,
        icon: undefined,
        as: 'section',
        padded: true,
    },
);

const style = computed(() => ({ '--tilt': `${props.tilt}deg` }));
</script>

<template>
    <component
        :is="as"
        class="pc"
        :class="[`pc--${variant}`, { 'pc--padded': padded, 'pc--taped': tape }]"
        :style="style"
    >
        <WashiTape
            v-if="tape === 'top'"
            class="pc__tape pc__tape--top"
            :color="tapeColor"
            :angle="-2.5"
            :width="96"
        />
        <WashiTape
            v-else-if="tape === 'corner'"
            class="pc__tape pc__tape--corner"
            :color="tapeColor"
            :angle="-38"
            :width="74"
        />

        <header v-if="title || $slots.header" class="pc__header">
            <slot name="header">
                <GameIcon v-if="icon" :name="icon" :size="26" />
                <h2 class="pc__title">{{ title }}</h2>
            </slot>
        </header>

        <slot />
    </component>
</template>

<style scoped>
.pc {
    position: relative;
    border-radius: var(--radius-card);
    color: var(--ink);
    transform: rotate(var(--tilt, 0deg));
}

.pc--card {
    background-color: #fffaf0;
    background-image:
        linear-gradient(var(--grid) 1px, transparent 1px),
        linear-gradient(90deg, var(--grid) 1px, transparent 1px);
    background-size: 22px 22px;
    background-position: -1px -1px;
    border: 2.5px solid var(--ink);
    box-shadow: var(--shadow-card);
}

.pc--note {
    background-color: #fff6d6;
    background-image: linear-gradient(
        transparent 27px,
        rgba(90, 166, 214, 0.28) 27px,
        rgba(90, 166, 214, 0.28) 28px
    );
    background-size: 100% 28px;
    border-radius: 4px 4px 14px 4px;
    box-shadow:
        0 1px 0 rgba(43, 37, 64, 0.1),
        6px 12px 18px -10px rgba(30, 18, 60, 0.5);
}

.pc--padded {
    padding: 1rem 1.1rem;
}

.pc--padded.pc--taped {
    padding-top: 1.35rem;
}

.pc__header {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    margin-bottom: 0.6rem;
}

.pc__title {
    font-family: var(--font-title);
    font-weight: 600;
    font-size: 1.15rem;
    line-height: 1.2;
}

.pc__tape {
    position: absolute;
    z-index: 1;
}

.pc__tape--top {
    top: -12px;
    left: 50%;
    margin-left: -48px;
}

.pc__tape--corner {
    top: 2px;
    left: -18px;
}
</style>
