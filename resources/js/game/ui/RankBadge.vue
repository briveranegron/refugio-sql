<script setup lang="ts">
// Round medallion for the player's rank: Semilla → Brote → Farolillo →
// Luz del Valle, each with its own little drawing.
import { computed } from 'vue';
import { rankForXp } from './ranks';
import type { RankInfo, RankKey } from './ranks';

const props = withDefaults(
    defineProps<{
        rank?: RankInfo | null;
        /** Used when `rank` is missing. */
        xp?: number;
        size?: number;
        showTitle?: boolean;
        tone?: 'sky' | 'paper';
    }>(),
    { rank: null, xp: 0, size: 40, showTitle: true, tone: 'sky' },
);

const current = computed(() => props.rank ?? rankForXp(props.xp));

const BG: Record<RankKey, string> = {
    semilla: '#ecdcbc',
    brote: '#d4ecb8',
    farolillo: '#ffe2a3',
    luz: '#fff3c4',
};
</script>

<template>
    <span
        class="rb"
        :class="[`rb--${tone}`, `rb--${current.key}`]"
        role="img"
        :aria-label="`Rango: ${current.title}`"
    >
        <svg
            class="rb__medal"
            :width="size"
            :height="size"
            viewBox="0 0 48 48"
            aria-hidden="true"
        >
            <circle
                v-if="current.key === 'luz'"
                class="rb__glow"
                cx="24"
                cy="24"
                r="23"
                fill="#ffc65a"
                opacity=".45"
            />
            <circle
                cx="24"
                cy="24"
                r="19.5"
                :fill="BG[current.key]"
                stroke="#2b2540"
                stroke-width="3"
            />
            <circle
                cx="24"
                cy="24"
                r="15.5"
                fill="none"
                stroke="#2b2540"
                stroke-opacity=".18"
                stroke-width="1.5"
                stroke-dasharray="2.5 2.5"
            />

            <!-- Semilla: a plump seed -->
            <g
                v-if="current.key === 'semilla'"
                stroke="#2b2540"
                stroke-width="2.2"
                stroke-linejoin="round"
                stroke-linecap="round"
            >
                <path
                    d="M24 13c5.5 3 7.5 8.5 6.5 13.5S26 34 24 35c-2-1-5.5-3.5-6.5-8.5S18.5 16 24 13z"
                    fill="#c48a52"
                />
                <path d="M24 17v15" fill="none" stroke-opacity=".45" />
                <ellipse
                    cx="21"
                    cy="21"
                    rx="1.6"
                    ry="3"
                    fill="#f6d8a8"
                    stroke="none"
                />
            </g>

            <!-- Brote: a sprout with two leaves -->
            <g
                v-else-if="current.key === 'brote'"
                stroke="#2b2540"
                stroke-width="2.2"
                stroke-linejoin="round"
                stroke-linecap="round"
            >
                <path d="M24 35V22" fill="none" />
                <path
                    d="M24 23c-1-5-5-8-10.5-7.5C13.5 21 17.5 24 24 23z"
                    fill="#8fbf6a"
                />
                <path
                    d="M24 20c1.5-5 5.5-7.5 11-6.5-.5 5.5-5 8-11 6.5z"
                    fill="#6fae52"
                />
                <path d="M18 35h12" fill="none" />
            </g>

            <!-- Farolillo: a small lantern -->
            <g
                v-else-if="current.key === 'farolillo'"
                stroke="#2b2540"
                stroke-width="2.2"
                stroke-linejoin="round"
                stroke-linecap="round"
            >
                <path d="M24 10.5v3" fill="none" />
                <path d="M19.5 13.5h9l1.5 3h-12z" fill="#6a4a3a" />
                <path
                    d="M24 16.5c5.5 0 8 3.6 8 8.2s-2.5 8.3-8 8.3-8-3.7-8-8.3 2.5-8.2 8-8.2z"
                    fill="#ffc65a"
                />
                <path d="M20.5 33h7v3h-7z" fill="#6a4a3a" />
                <ellipse
                    cx="21.5"
                    cy="22.5"
                    rx="2"
                    ry="3.2"
                    fill="#fff6c8"
                    stroke="none"
                />
            </g>

            <!-- Luz del Valle: a soft four-point light -->
            <g
                v-else
                stroke="#2b2540"
                stroke-width="2.2"
                stroke-linejoin="round"
                stroke-linecap="round"
            >
                <path
                    d="M24 10c1.4 7 3.6 9.2 10.6 10.6-7 1.4-9.2 3.6-10.6 10.6-1.4-7-3.6-9.2-10.6-10.6C20.4 19.2 22.6 17 24 10z"
                    transform="translate(0 3.4)"
                    fill="#ffc65a"
                />
                <circle cx="34" cy="13" r="2" fill="#fff6c8" />
                <circle cx="14.5" cy="34" r="1.6" fill="#fff6c8" />
            </g>
        </svg>
        <span v-if="showTitle" class="rb__text" aria-hidden="true">
            <span class="rb__kicker">Rango</span>
            <span class="rb__title">{{ current.title }}</span>
        </span>
    </span>
</template>

<style scoped>
.rb {
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
    min-width: 0;
}

.rb__medal {
    display: block;
    flex: none;
    overflow: visible;
    filter: drop-shadow(0 2px 0 rgba(43, 37, 64, 0.55));
}

.rb__glow {
    transform-box: fill-box;
    transform-origin: center;
    animation: rf-twinkle 3.2s ease-in-out infinite;
}

.rb__text {
    display: flex;
    flex-direction: column;
    line-height: 1.05;
    min-width: 0;
}

.rb__kicker {
    font-family: var(--font-handwriting);
    font-size: 0.85rem;
}

.rb__title {
    font-family: var(--font-title);
    font-weight: 600;
    font-size: 1rem;
    white-space: nowrap;
}

.rb--sky .rb__kicker {
    color: var(--mist);
}

.rb--sky .rb__title {
    color: var(--paper);
    text-shadow: 0 2px 0 rgba(43, 37, 64, 0.6);
}

.rb--paper .rb__kicker {
    color: var(--ink-soft);
}

@media (prefers-reduced-motion: reduce) {
    .rb__glow {
        animation: none;
    }
}
</style>
