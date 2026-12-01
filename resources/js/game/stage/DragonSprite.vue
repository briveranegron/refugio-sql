<script setup lang="ts">
import {
    computed,
    onBeforeUnmount,
    onMounted,
    ref,
    shallowRef,
    watch,
} from 'vue';
import {
    characterElement,
    characterName,
    characterSrc,
    isSafeSlug,
} from '../characters/catalog';
import { SvgGsapDriver } from '../characters/SvgGsapDriver';
import type { CharacterTrigger } from '../characters/SvgGsapDriver';
import { useCharacterDirector } from '../characters/useCharacterDirector';
import { useReduced } from '../effects/motion';
import type { CharacterState } from '../types';

const props = withDefaults(
    defineProps<{
        /** Species slug or 'lumo'. */
        slug: string;
        /** Width and height in px. */
        size?: number;
        state?: CharacterState;
        /** Shows a small paper balloon with this name above the head. */
        name?: string;
        /** Mirror horizontally (the art looks to the left). */
        flip?: boolean;
        /** Fast wing beats. */
        flying?: boolean;
        /** Freeze every animation (scene off-screen). */
        paused?: boolean;
        /** React by itself to gameBus events (dialogue lines, attempts). */
        listen?: boolean;
        /** Accessible name; empty string = decorative. */
        label?: string;
    }>(),
    {
        size: 120,
        state: 'idle',
        name: undefined,
        flip: false,
        flying: false,
        paused: false,
        listen: false,
        label: undefined,
    },
);

const emit = defineEmits<{ ready: []; poke: [] }>();

const host = ref<HTMLElement | null>(null);
const driver = shallowRef<SvgGsapDriver | null>(null);
const failed = ref(false);
const reduced = useReduced();
const accessibleName = computed(
    () => props.label ?? props.name ?? characterName(props.slug),
);
const boxStyle = computed(() => ({
    width: `${props.size}px`,
    height: `${props.size}px`,
}));

useCharacterDirector(
    driver,
    () => props.slug,
    () => props.listen,
);

let pending: SvgGsapDriver | null = null;

async function load(): Promise<void> {
    pending?.destroy();
    pending = null;
    driver.value?.destroy();
    driver.value = null;
    failed.value = false;

    if (!host.value || !isSafeSlug(props.slug)) {
        failed.value = !isSafeSlug(props.slug);

        return;
    }

    const next = new SvgGsapDriver(
        characterSrc(props.slug),
        characterElement(props.slug),
    );
    pending = next;
    next.setReducedMotion(reduced.value);
    next.setPaused(props.paused);
    next.setFlying(props.flying);
    next.setState(props.state);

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
    emit('ready');
}

function onClick(): void {
    driver.value?.fire('poke');
    emit('poke');
}

onMounted(load);
watch(() => props.slug, load);
watch(reduced, (value) => driver.value?.setReducedMotion(value));
watch(
    () => props.paused,
    (value) => driver.value?.setPaused(value),
);
watch(
    () => props.flying,
    (value) => driver.value?.setFlying(value),
);
// Created after the director's watcher, so a manual state wins over its default.
watch(
    [driver, () => props.state],
    ([current, state]) => current?.setState(state),
    { immediate: true },
);

onBeforeUnmount(() => {
    pending?.destroy();
    pending = null;
    driver.value?.destroy();
    driver.value = null;
});

defineExpose({
    fire: (trigger: CharacterTrigger) => driver.value?.fire(trigger),
    land: () => driver.value?.land(),
    look: (x: number, y = 0) => driver.value?.look(x, y),
    setFlying: (on: boolean) => driver.value?.setFlying(on),
    /** The root element, for effects positioned over the sprite. */
    el: () => host.value,
});
</script>

<template>
    <div
        class="dragon-sprite relative inline-block shrink-0 select-none"
        :style="boxStyle"
        :role="accessibleName ? 'img' : undefined"
        :aria-label="accessibleName || undefined"
        :aria-hidden="accessibleName ? undefined : 'true'"
        @click="onClick"
    >
        <div
            ref="host"
            class="size-full"
            :style="flip ? { transform: 'scaleX(-1)' } : undefined"
        />
        <div
            v-if="failed"
            class="absolute inset-[18%] grid place-items-center rounded-full border-[3px] border-[var(--ink,#2b2540)] bg-[var(--paper-2,#f3e8cf)] font-bold text-[var(--ink,#2b2540)]"
            :style="{ fontSize: `${Math.round(size * 0.28)}px` }"
            aria-hidden="true"
        >
            {{ characterName(slug).charAt(0) }}
        </div>
        <span
            v-if="name"
            class="dragon-sprite__name pointer-events-none absolute left-1/2 whitespace-nowrap"
            :style="{ bottom: `${Math.round(size * 0.9)}px` }"
            aria-hidden="true"
            >{{ name }}</span
        >
    </div>
</template>

<style scoped>
.dragon-sprite__name {
    transform: translateX(-50%) rotate(-2deg);
    padding: 1px 8px 2px;
    border: 2px solid var(--ink, #2b2540);
    border-radius: 10px;
    background: var(--paper, #fbf4e4);
    color: var(--ink, #2b2540);
    font-family: 'Patrick Hand', 'Nunito', system-ui, sans-serif;
    font-size: 13px;
    line-height: 1.2;
    box-shadow: 0 2px 0 var(--ink, #2b2540);
}

.dragon-sprite__name::after {
    content: '';
    position: absolute;
    left: 50%;
    bottom: -6px;
    width: 9px;
    height: 9px;
    margin-left: -5px;
    border-right: 2px solid var(--ink, #2b2540);
    border-bottom: 2px solid var(--ink, #2b2540);
    background: var(--paper, #fbf4e4);
    transform: rotate(45deg);
}
</style>
