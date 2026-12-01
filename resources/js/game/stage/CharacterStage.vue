<script setup lang="ts">
import { usePreferredReducedMotion } from '@vueuse/core';
import {
    computed,
    onBeforeUnmount,
    onMounted,
    ref,
    shallowRef,
    watch,
} from 'vue';
import { characterName, characterSrc } from '../characters/catalog';
import { SvgGsapDriver } from '../characters/SvgGsapDriver';
import { useCharacterDirector } from '../characters/useCharacterDirector';
import { gameBus } from '../events';
import type { CharacterDriver, CharacterState } from '../types';

const props = withDefaults(
    defineProps<{
        /** Species slug or 'lumo'. */
        character: string;
        /** Width and height in px (the maximum when `fluid`). */
        size?: number;
        /** Fill the container's width up to `size`, so responsive wrappers can shrink it. */
        fluid?: boolean;
        /** React to gameBus events (query, attempt, hint, dialogue). */
        listen?: boolean;
        /** Manual state, for stages that do not listen (e.g. dialogue portraits). */
        state?: CharacterState;
        /** Accessible name; defaults to the character's display name. */
        label?: string;
    }>(),
    {
        size: 160,
        fluid: false,
        listen: true,
        state: undefined,
        label: undefined,
    },
);

const host = ref<HTMLElement | null>(null);
const driver = shallowRef<CharacterDriver | null>(null);
const failed = ref(false);
const reducedMotion = usePreferredReducedMotion();
const reduced = computed(() => reducedMotion.value === 'reduce');
const name = computed(() => props.label ?? characterName(props.character));
const boxStyle = computed(() =>
    props.fluid
        ? { width: '100%', maxWidth: `${props.size}px`, aspectRatio: '1' }
        : { width: `${props.size}px`, height: `${props.size}px` },
);
// The fallback initial scales with the box: a container query unit when fluid.
const initialSize = computed(() =>
    props.fluid ? '30cqw' : `${Math.round(props.size * 0.3)}px`,
);

useCharacterDirector(
    driver,
    () => props.character,
    () => props.listen,
);

let pending: SvgGsapDriver | null = null;

async function load(): Promise<void> {
    pending?.destroy();
    driver.value?.destroy();
    driver.value = null;
    failed.value = false;

    if (!host.value) {
        return;
    }

    let next: SvgGsapDriver;

    try {
        next = new SvgGsapDriver(characterSrc(props.character));
    } catch {
        failed.value = true;

        return;
    }

    pending = next;
    next.setReducedMotion(reduced.value);

    try {
        await next.mount(host.value);
    } catch {
        if (pending === next) {
            pending = null;
            failed.value = true;
        }

        return;
    }

    // A newer load() (or unmount) replaced this one while it was loading.
    if (pending !== next) {
        return;
    }

    pending = null;
    driver.value = next;
}

function poke(): void {
    if (props.listen) {
        gameBus.emit('character:poke', { character: props.character });
    } else {
        driver.value?.fire('poke');
    }
}

onMounted(load);
watch(() => props.character, load);
watch(reduced, (value) => driver.value?.setReducedMotion(value));
// Created after the director's watcher, so a manual state wins over its default.
watch(
    [driver, () => props.state],
    ([current, state]) => {
        if (current && state) {
            current.setState(state);
        }
    },
    { immediate: true },
);

onBeforeUnmount(() => {
    pending?.destroy();
    pending = null;
    driver.value?.destroy();
    driver.value = null;
});
</script>

<template>
    <div
        class="relative shrink-0 select-none"
        :class="fluid ? '@container mx-auto block' : 'inline-block'"
        :style="boxStyle"
        role="img"
        :aria-label="name"
        @click="poke"
    >
        <div ref="host" class="size-full" />
        <div
            v-if="failed"
            class="absolute inset-[12%] grid place-items-center rounded-full border-[3px] border-[#2b2540] bg-[#efe6f6] font-bold text-[#2b2540]"
            :style="{ fontSize: initialSize }"
            aria-hidden="true"
        >
            {{ name.charAt(0) }}
        </div>
    </div>
</template>
