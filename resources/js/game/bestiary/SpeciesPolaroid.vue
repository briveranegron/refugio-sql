<script setup lang="ts">
// A bestiary trading card: a polaroid taped to the page.
//   discovered   → animated portrait (wakes up on hover/focus; click = wave),
//                  name, element badge, diet and a curious fact.
//   undiscovered → a dark silhouette and "???".
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { play } from '../audio/sfx';
import DragonSprite from '../stage/DragonSprite.vue';
import type { SpeciesCard } from '../types';
import WashiTape from '../ui/WashiTape.vue';
import type { WashiColor } from '../ui/WashiTape.vue';
import {
    ELEMENT_INK,
    ELEMENT_WASH,
    elementLabel,
    isDragonElement,
} from './elements';

const props = withDefaults(
    defineProps<{
        species: SpeciesCard;
        index: number;
        /** Portrait size in px. */
        portrait?: number;
        /** Discovered since the last visit: shows a sticker. */
        fresh?: boolean;
        /** Small card (phones): diet and fact open with a tap. */
        compact?: boolean;
    }>(),
    { portrait: 160, fresh: false, compact: false },
);

const emit = defineEmits<{
    /** The player looked at this card (pointer, focus or tap). */
    seen: [slug: string];
}>();

const expanded = ref(false);
const detailsId = computed(() => `species-more-${props.species.slug}`);
const showDetails = computed(() => !props.compact || expanded.value);

const TAPES: WashiColor[] = ['mint', 'rose', 'lantern', 'sky', 'lilac'];

const tilt = computed(() => [-1.1, 0.8, -0.6, 1.2, -0.9, 0.6][props.index % 6]);
const tapeColor = computed(() => TAPES[props.index % TAPES.length]);
const tapeAngle = computed(() => (props.index % 2 === 0 ? -4 : 3.5));

const element = computed(() =>
    isDragonElement(props.species.element) ? props.species.element : null,
);
const badgeStyle = computed(() =>
    element.value
        ? {
              backgroundColor: `var(--el-${element.value})`,
              color: ELEMENT_INK[element.value],
          }
        : undefined,
);
const photoStyle = computed(() => ({
    '--wash':
        props.species.discovered && element.value
            ? ELEMENT_WASH[element.value]
            : '#e3dcef',
}));

const headingId = computed(() => `species-${props.species.slug}`);

// ---------- the portrait wakes up while pointed at or focused ----------

const sprite = ref<InstanceType<typeof DragonSprite> | null>(null);
const hovered = ref(false);
const focused = ref(false);
const waving = ref(false);
let waveTimer = 0;

const awake = computed(() => hovered.value || focused.value || waving.value);

watch(awake, (isAwake) => {
    if (isAwake) {
        emit('seen', props.species.slug);
    }
});

function wave(event: MouseEvent): void {
    play('pop');

    // A pointer click already reaches the sprite (it pokes itself);
    // keyboard activation (detail 0) does not.
    if (event.detail === 0) {
        sprite.value?.fire('poke');
    }

    waving.value = true;
    window.clearTimeout(waveTimer);
    waveTimer = window.setTimeout(() => (waving.value = false), 2200);
}

onBeforeUnmount(() => window.clearTimeout(waveTimer));
</script>

<template>
    <article
        class="sp"
        :class="{
            'sp--hidden': !species.discovered,
            'sp--compact': compact,
        }"
        :style="{ '--tilt': `${tilt}deg` }"
        :aria-labelledby="headingId"
        @mouseenter="hovered = true"
        @mouseleave="hovered = false"
    >
        <WashiTape
            class="sp__tape"
            :color="tapeColor"
            :angle="tapeAngle"
            :width="compact ? 64 : 86"
        />
        <Transition name="sp-new">
            <span v-if="fresh && species.discovered" class="sp__new"
                >¡Nueva!</span
            >
        </Transition>

        <div class="sp__photo" :style="photoStyle">
            <button
                v-if="species.discovered"
                type="button"
                class="sp__poke"
                :aria-label="`Saludar a ${species.name}`"
                @click="wave"
                @focus="focused = true"
                @blur="focused = false"
            >
                <DragonSprite
                    ref="sprite"
                    :slug="species.slug"
                    :size="portrait"
                    :paused="!awake"
                    label=""
                />
            </button>
            <div v-else class="sp__silhouette">
                <img
                    :src="species.image"
                    alt=""
                    :width="portrait"
                    :height="portrait"
                    loading="lazy"
                    decoding="async"
                />
                <span class="sp__qmark" aria-hidden="true">?</span>
            </div>
        </div>

        <div class="sp__caption">
            <h3 :id="headingId" class="sp__name">
                <template v-if="species.discovered">{{
                    species.name
                }}</template>
                <template v-else>
                    <span aria-hidden="true">???</span>
                    <span class="rf-sr-only">Especie sin descubrir</span>
                </template>
            </h3>

            <template v-if="species.discovered">
                <p class="sp__meta">
                    <span class="sp__badge" :style="badgeStyle">
                        <span class="sp__dot" aria-hidden="true" />
                        {{ elementLabel(species.element) }}
                    </span>
                    <span v-if="!compact" class="sp__diet">
                        <span class="rf-sr-only">Dieta:</span>
                        come {{ species.diet }}
                    </span>
                </p>
                <button
                    v-if="compact"
                    type="button"
                    class="sp__more"
                    :aria-expanded="expanded"
                    :aria-controls="detailsId"
                    @click="expanded = !expanded"
                >
                    {{ expanded ? 'Cerrar ficha' : 'Ver ficha' }}
                </button>
                <div v-show="showDetails" :id="detailsId" class="sp__details">
                    <p v-if="compact" class="sp__diet">
                        <span class="rf-sr-only">Dieta:</span>
                        come {{ species.diet }}
                    </p>
                    <p v-if="species.fact" class="sp__fact">
                        {{ species.fact }}
                    </p>
                </div>
            </template>
            <template v-else>
                <p class="sp__meta">
                    <span class="sp__badge sp__badge--unknown">???</span>
                </p>
                <p v-if="!compact" class="sp__fact sp__fact--hint">
                    Sigue resolviendo encargos para conocer a esta especie.
                </p>
            </template>
        </div>
    </article>
</template>

<style scoped>
.sp {
    position: relative;
    display: flex;
    flex-direction: column;
    height: 100%;
    padding: 12px 12px 14px;
    border: 2.5px solid var(--ink);
    border-radius: 6px;
    background: #fffdf7;
    box-shadow:
        0 4px 0 var(--ink),
        0 18px 26px -18px rgba(20, 10, 45, 0.75);
    color: var(--ink);
    transform: rotate(var(--tilt));
    transition: transform 220ms cubic-bezier(0.3, 1.4, 0.6, 1);
}

.sp:hover,
.sp:focus-within {
    transform: rotate(0deg) translateY(-4px);
}

.sp__tape {
    position: absolute;
    z-index: 2;
    top: -12px;
    left: 50%;
    margin-left: -43px;
}

.sp__new {
    position: absolute;
    z-index: 3;
    top: -14px;
    right: -10px;
    padding: 0.1rem 0.55rem 0.2rem;
    border: 2.5px solid var(--ink);
    border-radius: 999px;
    background: var(--ember);
    color: #fffaf0;
    font-family: var(--font-title);
    font-weight: 700;
    font-size: 0.9rem;
    box-shadow: 0 3px 0 var(--ink);
    transform: rotate(10deg);
    animation: sp-wiggle 2.8s ease-in-out infinite;
}

.sp__photo {
    position: relative;
    display: grid;
    place-items: center;
    aspect-ratio: 1 / 1;
    overflow: hidden;
    border: 2px solid rgba(43, 37, 64, 0.85);
    border-radius: 3px;
    background:
        radial-gradient(
            70% 22% at 50% 92%,
            rgba(43, 37, 64, 0.12),
            transparent 70%
        ),
        radial-gradient(90% 80% at 35% 25%, #fffdf2 0%, var(--wash) 70%);
}

.sp__poke {
    display: grid;
    place-items: center;
    width: 100%;
    height: 100%;
    padding: 0;
    border: 0;
    background: none;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
}

.sp__poke:focus-visible {
    outline-offset: -6px;
}

.sp__silhouette {
    position: relative;
    display: grid;
    place-items: center;
    width: 100%;
    height: 100%;
}

.sp__silhouette img {
    width: 82%;
    height: auto;
    filter: brightness(0);
    opacity: 0.72;
    user-select: none;
    pointer-events: none;
}

.sp__qmark {
    position: absolute;
    top: 8%;
    right: 12%;
    font-family: var(--font-title);
    font-weight: 700;
    font-size: 2.4rem;
    line-height: 1;
    color: var(--paper);
    text-shadow:
        2px 0 0 var(--ink),
        -2px 0 0 var(--ink),
        0 2px 0 var(--ink),
        0 -2px 0 var(--ink),
        0 4px 0 var(--ink);
    transform: rotate(12deg);
    animation: sp-float 3.2s ease-in-out infinite;
}

.sp__caption {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    padding: 0.55rem 0.2rem 0;
}

.sp__name {
    font-family: var(--font-handwriting);
    font-weight: 400;
    font-size: 1.7rem;
    line-height: 1;
}

.sp__meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.4rem 0.55rem;
}

.sp__badge {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    padding: 0.05rem 0.55rem 0.1rem;
    border: 2px solid var(--ink);
    border-radius: 999px;
    box-shadow: 0 2px 0 var(--ink);
    font-family: var(--font-title);
    font-weight: 600;
    font-size: 0.82rem;
}

.sp__dot {
    width: 0.55em;
    height: 0.55em;
    border-radius: 50%;
    background: currentColor;
    opacity: 0.55;
}

.sp__badge--unknown {
    background: var(--paper-3);
    color: var(--ink-soft);
}

.sp__diet {
    font-family: var(--font-handwriting);
    font-size: 1.05rem;
    line-height: 1.15;
    color: var(--ink-soft);
}

.sp__fact {
    font-size: 0.88rem;
    line-height: 1.45;
}

.sp__fact--hint {
    font-family: var(--font-handwriting);
    font-size: 1.02rem;
    color: var(--ink-soft);
}

.sp--hidden {
    background: #f7f1e3;
}

.sp__details {
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
}

.sp__more {
    align-self: flex-start;
    padding: 0.05rem 0.55rem;
    border: 2px solid var(--ink);
    border-radius: 999px;
    background: var(--paper);
    box-shadow: 0 2px 0 var(--ink);
    font-family: var(--font-title);
    font-weight: 600;
    font-size: 0.78rem;
    color: var(--ink);
    cursor: pointer;
}

.sp__more:focus-visible {
    outline: 3px solid var(--hint);
    outline-offset: 2px;
}

/* Phones: a small card, two per row. */
.sp--compact {
    padding: 8px 8px 10px;
}

.sp--compact .sp__tape {
    margin-left: -32px;
}

.sp--compact .sp__caption {
    gap: 0.3rem;
    padding: 0.4rem 0.1rem 0;
}

.sp--compact .sp__name {
    font-size: 1.35rem;
}

.sp--compact .sp__badge {
    font-size: 0.74rem;
}

.sp--compact .sp__qmark {
    font-size: 1.8rem;
}

.sp--compact .sp__fact {
    font-size: 0.82rem;
    line-height: 1.35;
}

.sp--compact .sp__diet {
    font-size: 0.98rem;
}

@keyframes sp-wiggle {
    0%,
    80%,
    100% {
        transform: rotate(10deg);
    }
    86% {
        transform: rotate(-4deg) scale(1.08);
    }
    93% {
        transform: rotate(14deg);
    }
}

@keyframes sp-float {
    0%,
    100% {
        transform: rotate(12deg) translateY(0);
    }
    50% {
        transform: rotate(6deg) translateY(-5px);
    }
}

/* The sticker peels off once the card has been seen. */
.sp-new-leave-active {
    transition:
        opacity 320ms ease-in,
        transform 320ms ease-in;
}

.sp-new-leave-to {
    opacity: 0;
    transform: rotate(24deg) translateY(-10px) scale(0.8);
}

@media (prefers-reduced-motion: reduce) {
    .sp-new-leave-to {
        transform: rotate(10deg);
    }

    .sp {
        transition: none;
    }

    .sp:hover,
    .sp:focus-within {
        transform: rotate(var(--tilt));
    }

    .sp__new,
    .sp__qmark {
        animation: none;
    }
}
</style>
