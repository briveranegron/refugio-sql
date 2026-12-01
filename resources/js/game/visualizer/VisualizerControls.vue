<script setup lang="ts">
import { ChevronLeft, ChevronRight, Pause, Play } from '@lucide/vue';

defineProps<{
    canPrev: boolean;
    canNext: boolean;
    playing: boolean;
    speed: number;
    /** 1-based step shown, 0 before starting. */
    current: number;
    total: number;
}>();

const emit = defineEmits<{
    prev: [];
    next: [];
    toggle: [];
    speed: [value: number];
}>();

const SPEEDS = [0.5, 1, 2] as const;

const baseClass =
    'inline-flex items-center justify-center rounded-full border transition-colors focus-visible:ring-2 focus-visible:ring-rf-sky focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40';
const buttonClass = `${baseClass} size-9 border-rf-line bg-rf-surface text-rf-ink hover:bg-rf-surface-2`;
const playClass = `${baseClass} size-10 border-rf-moss bg-rf-moss text-rf-on-moss hover:opacity-90`;
</script>

<template>
    <div class="flex flex-wrap items-center gap-3">
        <div class="flex items-center gap-1.5">
            <button
                type="button"
                :class="buttonClass"
                :disabled="!canPrev"
                aria-label="Paso anterior"
                @click="emit('prev')"
            >
                <ChevronLeft class="size-4" aria-hidden="true" />
            </button>
            <button
                type="button"
                :class="playClass"
                :aria-label="playing ? 'Pausar' : 'Reproducir'"
                @click="emit('toggle')"
            >
                <Pause v-if="playing" class="size-4" aria-hidden="true" />
                <Play v-else class="size-4" aria-hidden="true" />
            </button>
            <button
                type="button"
                :class="buttonClass"
                :disabled="!canNext"
                aria-label="Paso siguiente"
                @click="emit('next')"
            >
                <ChevronRight class="size-4" aria-hidden="true" />
            </button>
        </div>

        <span class="text-xs text-rf-ink-soft tabular-nums">
            Paso {{ current }} de {{ total }}
        </span>

        <div
            role="radiogroup"
            aria-label="Velocidad"
            class="ml-auto flex items-center rounded-full border border-rf-line bg-rf-surface p-0.5"
        >
            <button
                v-for="value in SPEEDS"
                :key="value"
                type="button"
                role="radio"
                :aria-checked="speed === value"
                class="rounded-full px-2.5 py-1 font-mono text-xs transition-colors focus-visible:ring-2 focus-visible:ring-rf-sky focus-visible:outline-none"
                :class="
                    speed === value
                        ? 'bg-rf-ink text-rf-surface'
                        : 'text-rf-ink-soft hover:bg-rf-surface-2'
                "
                @click="emit('speed', value)"
            >
                {{ value }}x
            </button>
        </div>
    </div>
</template>
