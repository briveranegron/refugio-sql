<script setup lang="ts">
import gsap from 'gsap';
import { onBeforeUnmount, ref, watch } from 'vue';
import { prefersReducedMotion } from './motion';

const props = defineProps<{ xp: number }>();

const shown = ref(props.xp);
const bump = ref(false);
let tween: gsap.core.Tween | null = null;

watch(
    () => props.xp,
    (to) => {
        tween?.kill();

        if (prefersReducedMotion() || to < shown.value) {
            shown.value = to;

            return;
        }

        const counter = { value: shown.value };
        bump.value = true;
        tween = gsap.to(counter, {
            value: to,
            duration: 0.9,
            ease: 'power2.out',
            onUpdate: () => {
                shown.value = Math.round(counter.value);
            },
            onComplete: () => {
                bump.value = false;
            },
        });
    },
);

onBeforeUnmount(() => tween?.kill());
</script>

<template>
    <span
        class="inline-flex items-center gap-1.5 rounded-full border-2 border-rf-ink bg-rf-lantern-soft px-3 py-1 font-display text-sm font-semibold text-rf-ink transition-transform"
        :class="{ 'scale-110': bump }"
        role="img"
        :aria-label="`${xp} puntos de experiencia`"
    >
        <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
            <path
                d="M12 3c2.5 3 5 5.2 5 9a5 5 0 0 1-10 0c0-3.8 2.5-6 5-9z"
                class="fill-rf-lantern stroke-[#2b2540]"
                stroke-width="2"
                stroke-linejoin="round"
            />
        </svg>
        <span aria-hidden="true">{{ shown }} XP</span>
    </span>
</template>
