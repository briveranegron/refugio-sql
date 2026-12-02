<script setup lang="ts">
// Criadero detail over the live scene: a straw nest with eggs. The first time
// a query calls dragons, the eggs of those species hatch (the dragons of the
// answer come out of their eggs). Each hatchling is one of the dragons in
// the row, not one more: it hops off towards them and the nest fades away.
// The scene keeps the nest's band free (LiveScene's nestReserve).
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { gameBus } from '../events';
import type { GameEvents } from '../events';
import EggHatch from '../stage/EggHatch.vue';
import { castFromResult } from '../stage/sceneActors';
import type { DragonLookup } from '../types';

const props = withDefaults(
    defineProps<{
        lookup: readonly DragonLookup[];
        /** Species of the eggs resting in the nest before the first call. */
        eggs: readonly string[];
        size?: number;
    }>(),
    { size: 64 },
);

type Phase = 'waiting' | 'hatching' | 'gone';

const MAX_EGGS = 3;

const phase = ref<Phase>('waiting');
const hatching = ref<string[]>([]);
const done = ref(0);
/** The hatchlings hop off to join the row. */
const leaving = ref(false);
let fadeTimer: number | undefined;
let leaveTimer: number | undefined;

const shown = computed(() =>
    phase.value === 'hatching' ? hatching.value : props.eggs.slice(0, MAX_EGGS),
);

function onResult({ result }: GameEvents['query:result']): void {
    if (phase.value !== 'waiting' || !result.ok) {
        return;
    }

    const cast = castFromResult(result.columns, result.rows, props.lookup);
    const species = [...new Set(cast.dragons.map((d) => d.slug))].slice(
        0,
        MAX_EGGS,
    );

    if (species.length === 0) {
        return;
    }

    hatching.value = species;
    done.value = 0;
    phase.value = 'hatching';
    gameBus.off('query:result', onResult);
}

function onHatched(): void {
    done.value += 1;

    if (done.value >= hatching.value.length) {
        window.clearTimeout(fadeTimer);
        window.clearTimeout(leaveTimer);
        // A short happy hop in the nest, then off they go.
        leaveTimer = window.setTimeout(() => (leaving.value = true), 700);
        fadeTimer = window.setTimeout(() => (phase.value = 'gone'), 1150);
    }
}

onMounted(() => gameBus.on('query:result', onResult));
onBeforeUnmount(() => {
    gameBus.off('query:result', onResult);
    window.clearTimeout(fadeTimer);
    window.clearTimeout(leaveTimer);
});
</script>

<template>
    <Transition name="cn">
        <div
            v-if="phase !== 'gone' && shown.length > 0"
            class="cn"
            aria-hidden="true"
        >
            <div class="cn__eggs" :class="{ 'is-leaving': leaving }">
                <EggHatch
                    v-for="(slug, i) in shown"
                    :key="`${phase}-${slug}`"
                    :slug="slug"
                    :size="size"
                    :autoplay="phase === 'hatching'"
                    :delay="0.5 + i * 0.45"
                    @hatched="onHatched"
                />
            </div>
            <svg
                class="cn__straw"
                viewBox="0 0 200 48"
                preserveAspectRatio="none"
            >
                <path
                    d="M8 14Q100 52 192 14L186 34Q100 60 14 34Z"
                    fill="#e8c27a"
                    stroke="#2b2540"
                    stroke-width="3"
                    stroke-linejoin="round"
                />
                <path
                    d="M24 26q20 8 40 3M70 34q24 6 52 0M128 30q22 -2 42 -8M36 36q30 8 64 4"
                    fill="none"
                    stroke="#b98a3e"
                    stroke-width="2.2"
                    stroke-linecap="round"
                />
            </svg>
        </div>
    </Transition>
</template>

<style scoped>
.cn {
    position: absolute;
    left: 4%;
    bottom: 6%;
    z-index: 2;
    display: flex;
    flex-direction: column;
    align-items: center;
    pointer-events: none;
}

.cn__eggs {
    display: flex;
    align-items: flex-end;
    margin-bottom: -22px;
}

.cn__eggs > :nth-child(2) {
    margin-left: -12px;
    transform: translateY(-4px);
}

.cn__eggs > :nth-child(3) {
    margin-left: -12px;
}

.cn__eggs.is-leaving {
    opacity: 0;
    transform: translate(28px, -8px);
    transition:
        opacity 420ms ease-in,
        transform 420ms ease-in;
}

.cn__straw {
    position: relative;
    display: block;
    width: 100%;
    min-width: 120px;
    height: 34px;
}

.cn-leave-active {
    transition: opacity 700ms ease;
}

.cn-leave-to {
    opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
    .cn__eggs.is-leaving {
        transform: none;
    }
}

@media (max-width: 899px) {
    .cn {
        left: 2%;
        bottom: 3%;
        transform: scale(0.75);
        transform-origin: left bottom;
    }
}
</style>
