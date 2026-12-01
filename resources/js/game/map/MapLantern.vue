<script setup lang="ts">
// A lantern milestone on the valley trail (one per level).
//   solved    → lit lantern with a warm halo + its stars
//   available → lantern that pulses (Lumo hovers over the current one)
//   locked    → unlit lantern wrapped in a little mist, with a lock
// Renders an Inertia <Link> when playable and an aria-disabled <button>
// otherwise (locked levels redirect to the map on the server anyway).
import { Link } from '@inertiajs/vue3';
import { computed, useId } from 'vue';
import { play } from '../audio/sfx';
import type { LevelStatus } from '../types';
import GameIcon from '../ui/GameIcon.vue';
import StarMeter from '../ui/StarMeter.vue';

const props = withDefaults(
    defineProps<{
        status: LevelStatus;
        /** Global number along the trail (1-based), drawn on the lantern. */
        number: number;
        stars: number;
        href: string | null;
        /** Accessible name (title, chapter, state). */
        label: string;
        /** Lantern width in px (height is 1.25×). */
        size?: number;
        /** The next level to play: stronger pulse. */
        current?: boolean;
        /** Roving tabindex from the map. */
        tabbable?: boolean;
        /** Plays the "nope" wiggle once when this number changes. */
        nudge?: number;
    }>(),
    { size: 46, current: false, tabbable: false, nudge: 0 },
);

const emit = defineEmits<{
    activate: [];
    deactivate: [];
    blocked: [];
    keydown: [event: KeyboardEvent];
}>();

const uid = useId();
const gradBody = `lant-body-${uid}`;
const gradGlow = `lant-glow-${uid}`;

const lit = computed(() => props.status !== 'locked');
const playable = computed(() => props.href !== null && lit.value);

const palette = computed(() =>
    lit.value
        ? {
              light: '#fff1b8',
              base: '#ffc65a',
              shade: '#f29a3a',
              rib: '#e08a2a',
          }
        : {
              light: '#d6cfe6',
              base: '#a99fc2',
              shade: '#7f7699',
              rib: '#6d6488',
          },
);

function onClick(event: MouseEvent): void {
    if (!playable.value) {
        event.preventDefault();
        play('bonk');
        emit('blocked');

        return;
    }

    play('whoosh');
}
</script>

<template>
    <component
        :is="playable ? Link : 'button'"
        :href="playable ? href! : undefined"
        :type="playable ? undefined : 'button'"
        :aria-disabled="playable ? undefined : 'true'"
        :aria-label="label"
        :aria-current="current ? 'step' : undefined"
        :tabindex="tabbable ? 0 : -1"
        class="ml"
        :class="[`ml--${status}`, { 'ml--current': current }]"
        :style="{ '--ml-size': `${size}px` }"
        @click="onClick"
        @mouseenter="emit('activate')"
        @mouseleave="emit('deactivate')"
        @focus="emit('activate')"
        @blur="emit('deactivate')"
        @keydown="emit('keydown', $event)"
    >
        <span v-if="lit" class="ml__halo" aria-hidden="true" />
        <!-- The next level: amber ripples on the ground under the lantern. -->
        <template v-if="current">
            <span class="ml__beacon" aria-hidden="true" />
            <span class="ml__beacon ml__beacon--late" aria-hidden="true" />
        </template>

        <span
            :key="nudge"
            class="ml__body"
            :class="{ 'ml__body--nope': nudge > 0 }"
        >
            <svg
                class="ml__svg"
                viewBox="0 0 64 80"
                aria-hidden="true"
                focusable="false"
            >
                <defs>
                    <radialGradient
                        :id="gradBody"
                        gradientUnits="userSpaceOnUse"
                        cx="24"
                        cy="34"
                        r="30"
                    >
                        <stop offset="0" :stop-color="palette.light" />
                        <stop offset=".5" :stop-color="palette.base" />
                        <stop offset="1" :stop-color="palette.shade" />
                    </radialGradient>
                    <radialGradient :id="gradGlow" cx=".5" cy=".5" r=".5">
                        <stop offset="0" stop-color="#fffbe0" />
                        <stop
                            offset=".6"
                            stop-color="#ffe08a"
                            stop-opacity=".7"
                        />
                        <stop
                            offset="1"
                            stop-color="#ffc65a"
                            stop-opacity="0"
                        />
                    </radialGradient>
                </defs>

                <!-- handle -->
                <path
                    d="M24 12Q32 1 40 12"
                    fill="none"
                    stroke="#2b2540"
                    stroke-width="3"
                    stroke-linecap="round"
                />
                <!-- cap -->
                <path
                    d="M21 12h22l3 7H18z"
                    fill="#5d4a78"
                    stroke="#2b2540"
                    stroke-width="3"
                    stroke-linejoin="round"
                />
                <!-- body -->
                <ellipse
                    cx="32"
                    cy="42"
                    rx="21"
                    ry="23"
                    :fill="`url(#${gradBody})`"
                    stroke="#2b2540"
                    stroke-width="3.2"
                />
                <ellipse
                    v-if="lit"
                    class="ml__flame"
                    cx="32"
                    cy="44"
                    rx="11"
                    ry="13"
                    :fill="`url(#${gradGlow})`"
                />
                <path
                    d="M24 21.5Q18 42 24 62.5M40 21.5Q46 42 40 62.5"
                    fill="none"
                    :stroke="palette.rib"
                    stroke-width="2"
                    stroke-linecap="round"
                    opacity=".85"
                />
                <!-- bottom cap + tassel -->
                <path
                    d="M23 64h18l-2 6H25z"
                    fill="#5d4a78"
                    stroke="#2b2540"
                    stroke-width="3"
                    stroke-linejoin="round"
                />
                <path
                    d="M32 70v6"
                    stroke="#2b2540"
                    stroke-width="2.6"
                    stroke-linecap="round"
                />
                <!-- highlight -->
                <path
                    d="M18.5 35q1.2-6 5.5-9"
                    fill="none"
                    stroke="#ffffff"
                    stroke-opacity=".75"
                    stroke-width="3"
                    stroke-linecap="round"
                />
            </svg>
            <span class="ml__num" aria-hidden="true">{{ number }}</span>
            <span
                v-if="status === 'locked'"
                class="ml__lock"
                aria-hidden="true"
            >
                <GameIcon name="lock" :size="Math.round(size * 0.42)" />
            </span>
        </span>

        <span v-if="status === 'locked'" class="ml__mist" aria-hidden="true">
            <span class="ml__puff ml__puff--a" />
            <span class="ml__puff ml__puff--b" />
        </span>

        <span v-if="status === 'solved'" class="ml__stars" aria-hidden="true">
            <StarMeter
                :value="stars"
                :size="Math.max(11, Math.round(size * 0.3))"
            />
        </span>
    </component>
</template>

<style scoped>
.ml {
    position: relative;
    display: block;
    width: var(--ml-size);
    height: calc(var(--ml-size) * 1.25);
    padding: 0;
    border: 0;
    border-radius: 40% 40% 30% 30%;
    background: none;
    color: var(--ink);
    cursor: pointer;
    text-decoration: none;
    -webkit-tap-highlight-color: transparent;
}

.ml[aria-disabled='true'] {
    cursor: help;
}

.ml__body {
    position: absolute;
    inset: 0;
    display: block;
    transform-origin: 50% 0;
    transition: transform 160ms cubic-bezier(0.3, 1.5, 0.6, 1);
}

.ml:hover .ml__body,
.ml:focus-visible .ml__body {
    transform: translateY(-4px) scale(1.08);
}

.ml__svg {
    display: block;
    width: 100%;
    height: 100%;
    overflow: visible;
    filter: drop-shadow(0 3px 0 rgba(43, 37, 64, 0.35));
}

.ml__num {
    position: absolute;
    left: 0;
    right: 0;
    top: 46%;
    font-family: var(--font-title);
    font-weight: 700;
    font-size: calc(var(--ml-size) * 0.32);
    line-height: 1;
    text-align: center;
    color: var(--ink);
    pointer-events: none;
}

.ml--locked .ml__num {
    color: rgba(43, 37, 64, 0.55);
    top: 40%;
}

.ml__lock {
    position: absolute;
    right: -18%;
    bottom: 2%;
    display: grid;
    place-items: center;
    padding: 2px;
    border: 2px solid var(--ink);
    border-radius: 999px;
    background: var(--paper);
}

/* Warm halo behind lit lanterns (opacity / transform only). */
.ml__halo {
    position: absolute;
    left: 50%;
    top: 55%;
    width: calc(var(--ml-size) * 2.6);
    height: calc(var(--ml-size) * 2.6);
    margin: calc(var(--ml-size) * -1.3) 0 0 calc(var(--ml-size) * -1.3);
    border-radius: 50%;
    background: radial-gradient(
        circle,
        rgba(255, 230, 150, 0.75) 0%,
        rgba(255, 198, 90, 0.35) 35%,
        rgba(255, 198, 90, 0) 70%
    );
    pointer-events: none;
    animation: ml-flicker 3.2s ease-in-out infinite;
}

.ml__flame {
    animation: ml-flame 2.4s ease-in-out infinite;
    transform-box: fill-box;
    transform-origin: 50% 80%;
}

.ml--available .ml__halo {
    animation: ml-pulse 1.6s ease-in-out infinite;
}

.ml--current .ml__halo {
    width: calc(var(--ml-size) * 3.2);
    height: calc(var(--ml-size) * 3.2);
    margin: calc(var(--ml-size) * -1.6) 0 0 calc(var(--ml-size) * -1.6);
}

.ml__beacon {
    position: absolute;
    left: 50%;
    bottom: calc(var(--ml-size) * -0.16);
    width: calc(var(--ml-size) * 1.7);
    height: calc(var(--ml-size) * 0.55);
    margin-left: calc(var(--ml-size) * -0.85);
    border: 3px solid #ffc65a;
    border-radius: 50%;
    background: radial-gradient(
        closest-side,
        rgba(255, 214, 120, 0.55),
        rgba(255, 198, 90, 0)
    );
    box-shadow:
        0 0 10px rgba(255, 198, 90, 0.8),
        inset 0 0 6px rgba(255, 230, 150, 0.7);
    pointer-events: none;
    animation: ml-ripple 2.2s ease-out infinite;
}

.ml__beacon--late {
    background: none;
    animation-delay: 1.1s;
}

@keyframes ml-ripple {
    0% {
        opacity: 0.95;
        transform: scale(0.55);
    }
    70% {
        opacity: 0.35;
    }
    100% {
        opacity: 0;
        transform: scale(1.35);
    }
}

.ml--current .ml__body {
    animation: ml-bob 2.2s ease-in-out infinite;
}

.ml--current:hover .ml__body,
.ml--current:focus-visible .ml__body {
    animation: none;
}

.ml__body--nope {
    animation: ml-nope 420ms ease-in-out 1 !important;
}

.ml__mist {
    position: absolute;
    inset: -20% -45% -10%;
    pointer-events: none;
}

.ml__puff {
    position: absolute;
    border-radius: 50%;
    background: radial-gradient(
        ellipse,
        rgba(238, 228, 248, 0.85) 0%,
        rgba(217, 205, 240, 0.45) 45%,
        rgba(217, 205, 240, 0) 72%
    );
}

.ml__puff--a {
    left: 0;
    bottom: 0;
    width: 70%;
    height: 55%;
    animation: ml-drift 7s ease-in-out infinite alternate;
}

.ml__puff--b {
    right: 0;
    bottom: 18%;
    width: 62%;
    height: 48%;
    animation: ml-drift 9s ease-in-out -3s infinite alternate-reverse;
}

.ml__stars {
    position: absolute;
    left: 50%;
    top: calc(100% + 4px);
    transform: translateX(-50%);
    display: inline-flex;
    padding: 1px 5px 2px;
    border: 2px solid var(--ink);
    border-radius: 999px;
    background: var(--paper);
    box-shadow: 0 2px 0 var(--ink);
    white-space: nowrap;
}

@keyframes ml-flicker {
    0%,
    100% {
        opacity: 0.85;
    }
    40% {
        opacity: 1;
    }
    55% {
        opacity: 0.7;
    }
}

@keyframes ml-flame {
    0%,
    100% {
        opacity: 0.85;
        transform: scale(1);
    }
    50% {
        opacity: 1;
        transform: scale(1.08, 1.12);
    }
}

@keyframes ml-pulse {
    0%,
    100% {
        opacity: 0.55;
        transform: scale(0.85);
    }
    50% {
        opacity: 1;
        transform: scale(1.12);
    }
}

@keyframes ml-bob {
    0%,
    100% {
        transform: translateY(0) rotate(-2deg);
    }
    50% {
        transform: translateY(-4px) rotate(2deg);
    }
}

@keyframes ml-nope {
    0%,
    100% {
        transform: rotate(0);
    }
    20% {
        transform: rotate(-10deg);
    }
    45% {
        transform: rotate(9deg);
    }
    70% {
        transform: rotate(-5deg);
    }
}

@keyframes ml-drift {
    from {
        transform: translateX(-8%);
    }
    to {
        transform: translateX(8%);
    }
}

@media (prefers-reduced-motion: reduce) {
    .ml__halo,
    .ml__flame,
    .ml--available .ml__halo,
    .ml--current .ml__body,
    .ml__puff--a,
    .ml__puff--b,
    .ml__body--nope,
    .ml__beacon {
        animation: none !important;
    }

    .ml__beacon--late {
        display: none;
    }

    .ml__body {
        transition: none;
    }

    .ml:hover .ml__body,
    .ml:focus-visible .ml__body {
        transform: none;
    }
}
</style>
