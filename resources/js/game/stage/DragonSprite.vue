<script setup lang="ts">
import {
    computed,
    inject,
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
import type { CharacterTrigger, DriverCue } from '../characters/SvgGsapDriver';
import { useCharacterDirector } from '../characters/useCharacterDirector';
import { useReduced } from '../effects/motion';
import {
    elementEmitter,
    giggleSparkle,
    landingDust,
    overlayHost,
    PARTICLE_HOST,
    sneezeBurst,
    trailParticle,
} from '../effects/particles';
import type { Point } from '../effects/particles';
import { sfx, sfxRarely } from '../effects/sound';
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
        /** Raises the name balloon this many px (crowded rows alternate). */
        nameLift?: number;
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
        nameLift: 0,
        flip: false,
        flying: false,
        paused: false,
        listen: false,
        label: undefined,
    },
);

const emit = defineEmits<{ ready: []; poke: [] }>();

/** One sneeze sound at most this often, however many dragons sneeze. */
const SNEEZE_SOUND_GAP_MS = 15_000;

const host = ref<HTMLElement | null>(null);
const driver = shallowRef<SvgGsapDriver | null>(null);
const failed = ref(false);
const sleeping = ref(false);
const reduced = useReduced();
/** A LiveScene provides its own clipped field; elsewhere the overlay is used. */
const sceneParticles = inject(PARTICLE_HOST, null);
const particles = sceneParticles ?? overlayHost;
const element = computed(() => characterElement(props.slug));
const accessibleName = computed(
    () => props.label ?? props.name ?? characterName(props.slug),
);
const boxStyle = computed(() => ({
    width: `${props.size}px`,
    height: `${props.size}px`,
}));
const fxScale = computed(() => props.size / 110);

useCharacterDirector(
    driver,
    () => props.slug,
    () => props.listen,
);

let pending: SvgGsapDriver | null = null;

// ---------- effects around the sprite ----------

/** A point of the sprite box (0..1, as drawn: flip aware) in field coordinates. */
function boxPoint(fx: number, fy: number): Point | null {
    const el = host.value;

    if (!el) {
        return null;
    }

    const rect = el.getBoundingClientRect();

    if (rect.width === 0) {
        return null;
    }

    return particles.toLocal(
        rect.left + rect.width * (props.flip ? 1 - fx : fx),
        rect.top + rect.height * fy,
    );
}

function onCue(cue: DriverCue): void {
    if (cue === 'sleep' || cue === 'wake') {
        sleeping.value = cue === 'sleep';

        return;
    }

    const field = particles.field();

    switch (cue) {
        case 'giggle': {
            sfx('pop');
            const at = boxPoint(0.5, 0.16);

            if (field && at) {
                giggleSparkle(field, at.x, at.y, fxScale.value);
            }

            break;
        }
        case 'sneeze': {
            sfxRarely('sneeze', SNEEZE_SOUND_GAP_MS, 'pop', {
                volume: 0.55,
                rate: 1.45,
            });

            // Mouth: x ≈ 124/256, y ≈ 124/256 in the art (it faces left).
            const at = boxPoint(0.42, 0.49);

            if (field && at) {
                sneezeBurst(
                    field,
                    at.x,
                    at.y,
                    element.value,
                    props.flip ? 1 : -1,
                    fxScale.value,
                );
            }

            break;
        }
        case 'land': {
            // Dust only on the ground of a scene, not in UI portraits.
            const at = boxPoint(0.5, 0.9);

            if (sceneParticles && field && at) {
                landingDust(field, at.x, at.y, props.size * 0.7);
            }

            break;
        }
        default:
            break;
    }
}

let stopHappyFx: (() => void) | null = null;
let stopTrail: (() => void) | null = null;

/** In a scene, a happy dragon gives off its element (sparks, bubbles…). */
function syncHappyFx(): void {
    stopHappyFx?.();
    stopHappyFx = null;
    const field = sceneParticles?.field();

    if (
        !field ||
        !driver.value ||
        reduced.value ||
        props.paused ||
        props.state !== 'happy'
    ) {
        return;
    }

    stopHappyFx = field.addEmitter(
        elementEmitter(
            element.value,
            () => boxPoint(0.5, 0.42),
            () => fxScale.value,
            props.slug === 'lumo' ? 5 : 7,
        ),
    );
}

/** In a scene, a soft trail follows a flying sprite while it moves. */
function syncTrail(): void {
    stopTrail?.();
    stopTrail = null;
    const field = sceneParticles?.field();

    if (!field || !driver.value || reduced.value || !props.flying) {
        return;
    }

    let last: Point | null = null;
    stopTrail = field.addEmitter({
        rate: props.slug === 'lumo' ? 8 : 14,
        at: () => {
            const point = boxPoint(0.5, 0.62);

            if (!point) {
                return null;
            }

            const moved =
                !last || Math.hypot(point.x - last.x, point.y - last.y) > 1.5;
            last = point;

            return moved ? point : null;
        },
        spawn: (f, x, y) =>
            trailParticle(f, x, y, element.value, fxScale.value),
    });
}

// ---------- driver ----------

async function load(): Promise<void> {
    pending?.destroy();
    pending = null;
    driver.value?.destroy();
    driver.value = null;
    failed.value = false;
    sleeping.value = false;

    if (!host.value || !isSafeSlug(props.slug)) {
        failed.value = !isSafeSlug(props.slug);

        return;
    }

    const next = new SvgGsapDriver(
        characterSrc(props.slug),
        characterElement(props.slug),
    );
    pending = next;
    next.onCue(onCue);
    next.setMirrored(props.flip);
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
    driver.value?.giggle();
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
watch(
    () => props.flip,
    (value) => driver.value?.setMirrored(value),
);
// Created after the director's watcher, so a manual state wins over its default.
watch(
    [driver, () => props.state],
    ([current, state]) => current?.setState(state),
    { immediate: true },
);
watch([driver, () => props.state, () => props.paused, reduced], syncHappyFx);
watch([driver, () => props.flying, reduced], syncTrail);

onBeforeUnmount(() => {
    stopHappyFx?.();
    stopHappyFx = null;
    stopTrail?.();
    stopTrail = null;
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
    /** Height above the ground (px): the shadow stays down and shrinks. */
    setAltitude: (px: number) => driver.value?.setAltitude(px, props.size),
    giggle: () => driver.value?.giggle(),
    /** Dozing off (no player activity for a while): hosts keep it still. */
    isSleeping: () => sleeping.value,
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
            v-if="sleeping"
            class="dragon-sprite__zzz pointer-events-none absolute"
            :class="{ 'is-paused': paused }"
            :style="{
                left: flip ? '22%' : '58%',
                top: '2%',
                fontSize: `${Math.max(11, Math.round(size * 0.17))}px`,
            }"
            aria-hidden="true"
        >
            <i>z</i><i>z</i><i>z</i>
        </span>
        <span
            v-if="name"
            class="dragon-sprite__name pointer-events-none absolute left-1/2 whitespace-nowrap"
            :style="{ bottom: `${Math.round(size * 0.9 + nameLift)}px` }"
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

/* Sleeping "z z z": each letter floats up and fades (transform/opacity only). */
.dragon-sprite__zzz {
    width: 2.4em;
    height: 2.2em;
    font-family: 'Patrick Hand', 'Fredoka', system-ui, sans-serif;
    font-weight: 700;
    line-height: 1;
    color: var(--mist, #d9cdf0);
    text-shadow:
        0 0 2px var(--ink, #2b2540),
        0 1.5px 0 var(--ink, #2b2540);
}

.dragon-sprite__zzz i {
    position: absolute;
    left: 0;
    bottom: 0;
    font-style: normal;
    opacity: 0;
    animation: dragon-zzz 2.7s ease-out infinite;
}

.dragon-sprite__zzz i:nth-child(2) {
    font-size: 0.8em;
    animation-delay: 0.9s;
}

.dragon-sprite__zzz i:nth-child(3) {
    font-size: 0.65em;
    animation-delay: 1.8s;
}

.dragon-sprite__zzz.is-paused i {
    animation-play-state: paused;
}

@keyframes dragon-zzz {
    0% {
        opacity: 0;
        transform: translate(0, 0.4em) rotate(-8deg) scale(0.6);
    }
    20% {
        opacity: 1;
    }
    100% {
        opacity: 0;
        transform: translate(0.9em, -1.2em) rotate(10deg) scale(1.1);
    }
}

@media (prefers-reduced-motion: reduce) {
    .dragon-sprite__zzz i {
        animation: none;
        opacity: 0.85;
    }

    .dragon-sprite__zzz i:nth-child(1) {
        transform: translate(0, 0);
    }

    .dragon-sprite__zzz i:nth-child(2) {
        transform: translate(0.6em, -0.6em);
    }

    .dragon-sprite__zzz i:nth-child(3) {
        transform: translate(1.1em, -1.1em);
    }
}
</style>
