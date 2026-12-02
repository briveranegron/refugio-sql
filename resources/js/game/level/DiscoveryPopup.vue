<script setup lang="ts">
// "¡Nueva especie descubierta!": a short centred modal (after the verdict)
// where the new species' egg wobbles and hatches. Backdrop, focus kept inside,
// Esc or "Seguir" closes it. Several discoveries are shown one after another.
// The shell bits and the glow stay inside the photo (its own particle canvas).
import { computed, nextTick, onBeforeUnmount, provide, ref, watch } from 'vue';
import { play } from '../audio/sfx';
import { PARTICLE_HOST, ParticleField } from '../effects/particles';
import EggHatch from '../stage/EggHatch.vue';
import type { SpeciesCard } from '../types';
import ChunkyButton from '../ui/ChunkyButton.vue';
import { bestiaryUrl } from '../ui/urls';

const props = defineProps<{
    /** Species unlocked by the last submission (SubmitResponse.discovered). */
    species: SpeciesCard[];
}>();

const queue = ref<SpeciesCard[]>([]);
const hatched = ref(false);
const dialog = ref<HTMLElement | null>(null);
const current = computed(() => queue.value[0] ?? null);
const left = computed(() => queue.value.length - 1);

let returnFocus: HTMLElement | null = null;
let factTimer: number | undefined;

// ---------- the photo's own particles (clipped to it) ----------

const photo = ref<HTMLElement | null>(null);
const photoCanvas = ref<HTMLCanvasElement | null>(null);
let photoParticles: ParticleField | null = null;

function photoField(): ParticleField | null {
    const canvas = photoCanvas.value;

    if (!canvas) {
        return null;
    }

    if (!photoParticles) {
        photoParticles = new ParticleField(canvas);
    }

    const box = photo.value?.getBoundingClientRect();

    if (box && box.width > 0) {
        photoParticles.resize(box.width, box.height);
    }

    return photoParticles;
}

watch(photoCanvas, () => {
    photoParticles?.destroy();
    photoParticles = null;
});

provide(PARTICLE_HOST, {
    field: photoField,
    toLocal: (clientX, clientY) => {
        const box = photo.value?.getBoundingClientRect();

        return box
            ? { x: clientX - box.left, y: clientY - box.top }
            : { x: clientX, y: clientY };
    },
    scene: false,
});

watch(
    () => props.species,
    (list) => {
        const known = new Set(queue.value.map((s) => s.slug));
        const fresh = list.filter((s) => !known.has(s.slug));

        if (fresh.length === 0) {
            return;
        }

        const wasEmpty = queue.value.length === 0;
        queue.value = [...queue.value, ...fresh];

        if (wasEmpty) {
            returnFocus =
                document.activeElement instanceof HTMLElement
                    ? document.activeElement
                    : null;
            announce();
        }
    },
);

async function announce(): Promise<void> {
    hatched.value = false;
    play('discover');
    // The fact shows when the egg hatches (or anyway, a moment later).
    window.clearTimeout(factTimer);
    factTimer = window.setTimeout(() => (hatched.value = true), 3500);
    await nextTick();
    dialog.value
        ?.querySelector<HTMLElement>('[data-autofocus]')
        ?.focus({ preventScroll: true });
}

function next(): void {
    queue.value = queue.value.slice(1);

    if (queue.value.length > 0) {
        void announce();

        return;
    }

    window.clearTimeout(factTimer);
    returnFocus?.focus({ preventScroll: true });
    returnFocus = null;
}

function focusables(): HTMLElement[] {
    return [
        ...(dialog.value?.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled])',
        ) ?? []),
    ];
}

function onKey(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
        event.preventDefault();
        next();

        return;
    }

    if (event.key !== 'Tab') {
        return;
    }

    // Focus stays inside the card while it is open.
    const items = focusables();
    const first = items[0];
    const last = items[items.length - 1];

    if (!first || !last) {
        return;
    }

    if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
    }
}

onBeforeUnmount(() => {
    window.clearTimeout(factTimer);
    photoParticles?.destroy();
    photoParticles = null;
});
</script>

<template>
    <Teleport to="body">
        <Transition name="dp">
            <div
                v-if="current"
                class="dp rf-game"
                @click.self="next"
                @keydown="onKey"
            >
                <div
                    :key="current.slug"
                    ref="dialog"
                    class="dp__card"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="discovery-title"
                    aria-describedby="discovery-kicker"
                >
                    <span class="dp__tape" aria-hidden="true" />
                    <div class="dp__rays" aria-hidden="true" />
                    <p id="discovery-kicker" class="dp__kicker rf-hand">
                        ¡Nueva especie descubierta!
                    </p>
                    <div ref="photo" class="dp__photo">
                        <canvas
                            ref="photoCanvas"
                            class="dp__sparks"
                            aria-hidden="true"
                        />
                        <EggHatch
                            :slug="current.slug"
                            :size="112"
                            :delay="0.5"
                            @hatched="hatched = true"
                        />
                    </div>
                    <h2 id="discovery-title" class="dp__name">
                        {{ current.name }}
                    </h2>
                    <p class="dp__meta">
                        <span
                            class="dp__element"
                            :style="{
                                backgroundColor: `var(--el-${current.element}, var(--mist))`,
                            }"
                            >{{ current.element }}</span
                        >
                        <span class="rf-hand">dieta: {{ current.diet }}</span>
                    </p>
                    <!-- One line kept for the fact; it slides in once hatched. -->
                    <div v-if="current.fact" class="dp__fact-slot">
                        <Transition name="dp-fact">
                            <p v-if="hatched" class="dp__fact">
                                {{ current.fact }}
                            </p>
                        </Transition>
                    </div>
                    <div class="dp__actions">
                        <ChunkyButton
                            :href="bestiaryUrl"
                            size="sm"
                            variant="secondary"
                            icon="bestiary"
                        >
                            Ver en el bestiario
                        </ChunkyButton>
                        <ChunkyButton
                            size="sm"
                            variant="primary"
                            data-autofocus
                            @click="next"
                        >
                            {{ left > 0 ? `Otra más (${left})` : 'Seguir' }}
                        </ChunkyButton>
                    </div>
                </div>
            </div>
        </Transition>
    </Teleport>
</template>

<style scoped>
.dp {
    position: fixed;
    inset: 0;
    z-index: 70;
    display: grid;
    /* Anchored near the top: when the fact appears the card grows
       downwards, it never jumps. */
    place-items: start center;
    padding: max(1rem, 9dvh) 1rem 1rem;
    background: rgba(31, 24, 58, 0.55);
}

.dp__card {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.35rem;
    width: min(330px, 100%);
    max-height: calc(100dvh - 2rem);
    overflow-y: auto;
    padding: 1.1rem 1rem 1rem;
    border: 3px solid var(--ink);
    border-radius: 10px;
    background: #fffaf0;
    box-shadow:
        0 5px 0 var(--ink),
        var(--shadow-float);
    transform: rotate(-1.2deg);
    text-align: center;
}

.dp__tape {
    position: absolute;
    top: -13px;
    left: 50%;
    width: 92px;
    height: 24px;
    margin-left: -46px;
    background: var(--washi-lilac);
    transform: rotate(3deg);
}

.dp__rays {
    position: absolute;
    top: 2.2rem;
    left: 50%;
    width: 170px;
    height: 170px;
    margin-left: -85px;
    border-radius: 50%;
    background: repeating-conic-gradient(
        rgba(255, 198, 90, 0.28) 0 12deg,
        transparent 12deg 30deg
    );
    pointer-events: none;
    animation: rf-spin 18s linear infinite;
}

.dp__kicker {
    position: relative;
    font-size: 1.25rem;
    color: var(--ember);
}

.dp__photo {
    position: relative;
    display: flex;
    /* The flying shell stays inside the photo (not over the title). */
    overflow: hidden;
    justify-content: center;
    width: 100%;
    padding: 0.3rem 0;
    border: 2px solid rgba(43, 37, 64, 0.25);
    border-radius: 6px;
    background: linear-gradient(var(--sky-3), var(--dusk));
}

.dp__name {
    position: relative;
    font-family: var(--font-title);
    font-weight: 700;
    font-size: 1.4rem;
    line-height: 1.1;
}

.dp__meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 0.5rem;
}

.dp__element {
    padding: 0.05rem 0.6rem;
    border: 2px solid var(--ink);
    border-radius: 999px;
    font-family: var(--font-title);
    font-weight: 600;
    font-size: 0.8rem;
    color: #fffaf0;
    text-shadow: 0 1px 0 rgba(43, 37, 64, 0.6);
    text-transform: capitalize;
}

.dp__sparks {
    position: absolute;
    inset: 0;
    z-index: 2;
    width: 100%;
    height: 100%;
    pointer-events: none;
}

.dp__fact-slot {
    min-height: 1.4rem;
}

.dp__fact {
    font-size: 0.92rem;
}

.dp-fact-enter-active {
    transition:
        opacity 360ms ease-out,
        transform 360ms ease-out;
}

.dp-fact-enter-from {
    opacity: 0;
    transform: translateY(6px);
}

.dp__actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 0.5rem;
    margin-top: 0.35rem;
}

.dp-enter-active,
.dp-leave-active {
    transition: opacity 260ms ease;
}

.dp-enter-active .dp__card,
.dp-leave-active .dp__card {
    transition:
        opacity 260ms ease,
        transform 420ms cubic-bezier(0.3, 1.4, 0.5, 1);
}

.dp-enter-from,
.dp-leave-to {
    opacity: 0;
}

.dp-enter-from .dp__card,
.dp-leave-to .dp__card {
    transform: translateY(30px) scale(0.92) rotate(-1.2deg);
}

@media (prefers-reduced-motion: reduce) {
    .dp__rays {
        animation: none;
    }

    .dp-enter-from .dp__card,
    .dp-leave-to .dp__card {
        transform: rotate(-1.2deg);
    }

    .dp-fact-enter-from {
        transform: none;
    }
}
</style>
