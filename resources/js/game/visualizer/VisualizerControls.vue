<script setup lang="ts">
// Playback controls of the step-by-step visualizer, with the same chunky
// buttons as the rest of the notebook.
import IconButton from '../ui/IconButton.vue';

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
</script>

<template>
    <div class="vc-ctl">
        <div class="vc-ctl__play">
            <IconButton
                icon="back"
                label="Paso anterior"
                size="sm"
                :disabled="!canPrev"
                @click="emit('prev')"
            />
            <IconButton
                :icon="playing ? 'pause' : 'play'"
                :label="playing ? 'Pausar' : 'Reproducir'"
                variant="primary"
                @click="emit('toggle')"
            />
            <IconButton
                icon="arrow-right"
                label="Paso siguiente"
                size="sm"
                :disabled="!canNext"
                @click="emit('next')"
            />
        </div>

        <span class="vc-ctl__step rf-hand">
            Paso {{ current }} de {{ total }}
        </span>

        <div role="radiogroup" aria-label="Velocidad" class="vc-ctl__speeds">
            <button
                v-for="value in SPEEDS"
                :key="value"
                type="button"
                role="radio"
                class="vc-ctl__speed"
                :class="{ 'is-on': speed === value }"
                :aria-checked="speed === value"
                @click="emit('speed', value)"
            >
                {{ value }}x
            </button>
        </div>
    </div>
</template>

<style scoped>
.vc-ctl {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.75rem;
}

.vc-ctl__play {
    display: flex;
    align-items: center;
    gap: 0.5rem;
}

.vc-ctl__step {
    font-size: 1.05rem;
    color: var(--ink-soft);
    font-variant-numeric: tabular-nums;
}

.vc-ctl__speeds {
    display: flex;
    gap: 0.35rem;
    margin-left: auto;
}

.vc-ctl__speed {
    min-width: 2.6rem;
    min-height: 32px;
    padding: 0.1rem 0.55rem;
    border: 2.5px solid var(--ink);
    border-radius: 999px;
    background: var(--paper);
    box-shadow: 0 3px 0 var(--ink);
    font-family: var(--font-title);
    font-weight: 600;
    font-size: 0.85rem;
    color: var(--ink);
    cursor: pointer;
    transition:
        transform 90ms ease-out,
        box-shadow 90ms ease-out,
        background-color 120ms ease;
}

.vc-ctl__speed:hover {
    background: #fffaf0;
}

.vc-ctl__speed.is-on {
    background: var(--lantern);
    transform: translateY(2px);
    box-shadow: 0 1px 0 var(--ink);
}

.vc-ctl__speed:focus-visible {
    outline: 3px solid var(--hint);
    outline-offset: 2px;
}

@media (prefers-reduced-motion: reduce) {
    .vc-ctl__speed {
        transition: background-color 120ms ease;
    }

    .vc-ctl__speed.is-on {
        transform: none;
    }
}
</style>
