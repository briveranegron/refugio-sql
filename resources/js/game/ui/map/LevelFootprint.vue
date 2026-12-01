<script setup lang="ts">
import { Link } from '@inertiajs/vue3';
import { Lock } from '@lucide/vue';
import { computed } from 'vue';
import type { MapLevel } from '../../types';
import { levelStatusLabel, levelTypeLabel } from '../labels';
import StarRating from '../StarRating.vue';
import { levelUrl } from '../urls';

const props = defineProps<{ level: MapLevel; isNext: boolean }>();

const label = computed(() => {
    const parts = [
        `Nivel ${props.level.position}: ${props.level.title}`,
        levelStatusLabel[props.level.status],
    ];

    if (props.level.status === 'solved') {
        parts.push(`${props.level.stars} de 3 estrellas`);
    }

    if (props.level.type !== 'write') {
        parts.push(`tipo ${levelTypeLabel[props.level.type].toLowerCase()}`);
    }

    if (props.isNext) {
        parts.push('siguiente nivel');
    }

    return parts.join(', ');
});

const PAW =
    'M12 13.5c3 0 5.5 2.4 5.5 4.6 0 1.6-1.3 2.4-2.8 2.4-1.1 0-1.8-.5-2.7-.5s-1.6.5-2.7.5c-1.5 0-2.8-.8-2.8-2.4 0-2.2 2.5-4.6 5.5-4.6z';
</script>

<template>
    <component
        :is="level.status === 'locked' ? 'span' : Link"
        :href="level.status === 'locked' ? undefined : levelUrl(level.slug)"
        :role="level.status === 'locked' ? 'img' : undefined"
        :aria-label="label"
        data-footprint
        :data-next="isNext || undefined"
        class="group flex w-24 flex-col items-center gap-1 rounded-2xl p-1 text-center"
        :class="level.status === 'locked' ? 'cursor-not-allowed' : ''"
    >
        <span
            class="relative grid size-16 place-items-center rounded-full border-[3px] transition-transform group-hover:-translate-y-0.5"
            :class="{
                'border-rf-ink-soft/40 bg-rf-surface-2 text-rf-ink-soft':
                    level.status === 'locked',
                'border-[#2b2540] bg-rf-lantern text-[#2b2540] shadow-[0_3px_0_#2b2540]':
                    level.status === 'available',
                'border-[#2b2540] bg-rf-moss text-rf-on-moss shadow-[0_3px_0_#2b2540]':
                    level.status === 'solved',
            }"
        >
            <span
                v-if="isNext"
                data-glow
                class="pointer-events-none absolute -inset-2 rounded-full bg-rf-lantern/40 blur-md"
                aria-hidden="true"
            />
            <svg
                viewBox="0 0 24 24"
                class="relative size-11"
                aria-hidden="true"
            >
                <g class="fill-current opacity-25">
                    <ellipse cx="6" cy="10" rx="2" ry="2.6" />
                    <ellipse cx="10" cy="6.5" rx="2" ry="2.6" />
                    <ellipse cx="14" cy="6.5" rx="2" ry="2.6" />
                    <ellipse cx="18" cy="10" rx="2" ry="2.6" />
                    <path :d="PAW" />
                </g>
            </svg>
            <span
                class="absolute inset-0 grid place-items-center font-display text-xl font-bold"
                aria-hidden="true"
            >
                <Lock v-if="level.status === 'locked'" class="size-5" />
                <template v-else>{{ level.position }}</template>
            </span>
        </span>
        <span
            class="line-clamp-2 text-xs leading-tight font-semibold"
            :class="{ 'text-rf-ink-soft': level.status === 'locked' }"
            aria-hidden="true"
        >
            {{ level.title }}
        </span>
        <StarRating
            v-if="level.status === 'solved'"
            :stars="level.stars"
            :size="14"
            aria-hidden="true"
        />
        <span
            v-else-if="level.type !== 'write'"
            class="rounded-full bg-rf-sky-soft px-1.5 text-[0.65rem] font-semibold text-rf-sky"
            aria-hidden="true"
        >
            {{ levelTypeLabel[level.type] }}
        </span>
    </component>
</template>
