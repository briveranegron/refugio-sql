<script setup lang="ts">
import gsap from 'gsap';
import {
    computed,
    nextTick,
    onBeforeUnmount,
    onMounted,
    ref,
    watch,
} from 'vue';
import { prefersReducedMotion } from './motion';

const props = withDefaults(
    defineProps<{
        stars: number;
        max?: number;
        size?: number;
        animate?: boolean;
    }>(),
    { max: 3, size: 20, animate: false },
);

const root = ref<HTMLElement | null>(null);
const filled = computed(() => Math.max(0, Math.min(props.max, props.stars)));
const label = computed(
    () =>
        `${filled.value} de ${props.max} ${props.max === 1 ? 'estrella' : 'estrellas'}`,
);

const STAR_PATH =
    'M12 2.6l2.7 5.8 6.3.7-4.7 4.3 1.3 6.2L12 16.5l-5.6 3.1 1.3-6.2L3 9.1l6.3-.7z';

let tween: gsap.core.Tween | null = null;

function pop(): void {
    if (!props.animate || !root.value || prefersReducedMotion()) {
        return;
    }

    const targets = root.value.querySelectorAll('[data-filled="true"]');
    tween?.kill();
    tween = gsap.fromTo(
        targets,
        { scale: 0, rotate: -40 },
        {
            scale: 1,
            rotate: 0,
            duration: 0.45,
            ease: 'back.out(2.2)',
            stagger: 0.18,
        },
    );
}

onMounted(pop);
watch(filled, pop);
// Dialogs mount this before they open: play when animation is switched on.
watch(
    () => props.animate,
    (on) => {
        if (on) {
            void nextTick(pop);
        }
    },
);
onBeforeUnmount(() => tween?.kill());
</script>

<template>
    <span
        ref="root"
        class="inline-flex items-center gap-0.5"
        role="img"
        :aria-label="label"
    >
        <svg
            v-for="i in max"
            :key="i"
            :width="size"
            :height="size"
            viewBox="0 0 24 24"
            aria-hidden="true"
            :data-filled="i <= filled"
            class="origin-center"
        >
            <path
                :d="STAR_PATH"
                stroke-width="1.8"
                stroke-linejoin="round"
                :class="
                    i <= filled
                        ? 'fill-rf-lantern stroke-[#2b2540]'
                        : 'fill-transparent stroke-rf-ink-soft/50'
                "
            />
        </svg>
    </span>
</template>
