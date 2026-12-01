<script setup lang="ts">
// Paper tag hanging from a pin on a little cord, swaying gently.
// Used for the level title in the top bar and for zone names on the map.
import { computed } from 'vue';
import GameIcon from './GameIcon.vue';

const props = withDefaults(
    defineProps<{
        text?: string;
        /** Small line above the text (e.g. "Los nidos · 3"). */
        kicker?: string;
        size?: 'sm' | 'md' | 'lg';
        color?: 'paper' | 'lantern' | 'mist' | 'leaf';
        /** Cord length in px (from the pin to the tag). */
        cord?: number;
        swing?: boolean;
        /** Show the pin the cord hangs from. */
        pin?: boolean;
        /** Icon from public/ui before the kicker (e.g. 'lock'). */
        kickerIcon?: string;
    }>(),
    {
        text: '',
        kicker: undefined,
        size: 'md',
        color: 'paper',
        cord: 16,
        swing: true,
        pin: true,
        kickerIcon: undefined,
    },
);

// Each tag gets its own phase so a row of tags never swings in unison.
const delay = computed(() => {
    let hash = 0;

    for (const char of `${props.kicker ?? ''}${props.text}`) {
        hash = (hash * 31 + char.charCodeAt(0)) % 997;
    }

    return `-${(hash % 50) / 10}s`;
});

const cordPath = computed(() => {
    const l = props.cord;

    return `M12 3C7 ${l * 0.45} 8 ${l} 12 ${l + 6}M12 3C17 ${l * 0.45} 16 ${l} 12 ${l + 6}`;
});
</script>

<template>
    <div
        class="ht"
        :class="[`ht--${size}`, `ht--${color}`, { 'ht--swing': swing }]"
        :style="{ '--sway-delay': delay }"
    >
        <svg
            class="ht__cord"
            width="24"
            :height="cord + 8"
            :viewBox="`0 0 24 ${cord + 8}`"
            aria-hidden="true"
        >
            <path
                :d="cordPath"
                fill="none"
                stroke="#8a6a52"
                stroke-width="2"
                stroke-linecap="round"
            />
            <circle
                v-if="pin"
                cx="12"
                cy="3.5"
                r="3"
                fill="#ffc65a"
                stroke="#2b2540"
                stroke-width="1.8"
            />
        </svg>
        <div class="ht__tag">
            <span class="ht__hole" aria-hidden="true" />
            <span v-if="kicker" class="ht__kicker">
                <GameIcon v-if="kickerIcon" :name="kickerIcon" :size="14" />
                {{ kicker }}
            </span>
            <span class="ht__text"><slot>{{ text }}</slot></span>
        </div>
    </div>
</template>

<style scoped>
.ht {
    --tag-bg: #fffaf0;

    display: inline-flex;
    flex-direction: column;
    align-items: center;
    max-width: 100%;
    transform-origin: 50% 0;
}

.ht--swing {
    animation: rf-sway 5.5s ease-in-out infinite;
    animation-delay: var(--sway-delay, 0s);
}

.ht__cord {
    display: block;
    flex: none;
    margin-bottom: -8px;
    position: relative;
    z-index: 1;
}

.ht__tag {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    max-width: 100%;
    min-width: 7rem;
    padding: 1rem 1.1rem 0.45rem;
    border: 2.5px solid var(--ink);
    border-radius: 18px 18px 9px 9px;
    background-color: var(--tag-bg);
    background-image:
        linear-gradient(var(--grid) 1px, transparent 1px),
        linear-gradient(90deg, var(--grid) 1px, transparent 1px);
    background-size: 14px 14px;
    box-shadow:
        0 3px 0 var(--ink),
        0 10px 18px -8px rgba(20, 10, 45, 0.55);
    text-align: center;
}

.ht__hole {
    /* Eyelet on the top edge, where the cord ends: clear of the text. */
    position: absolute;
    top: -2px;
    left: 50%;
    width: 11px;
    height: 11px;
    margin-left: -5.5px;
    border-radius: 50%;
    background: var(--sky-2);
    box-shadow:
        0 0 0 2.5px var(--lantern),
        0 0 0 4px var(--ink);
}

.ht__kicker {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    font-family: var(--font-handwriting);
    font-size: 0.95rem;
    line-height: 1.1;
    color: var(--ink-soft);
    white-space: nowrap;
}

.ht__text {
    display: block;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-family: var(--font-title);
    font-weight: 600;
    font-size: 1.05rem;
    line-height: 1.25;
}

.ht--sm .ht__tag {
    min-width: 5rem;
    padding: 0.95rem 0.8rem 0.3rem;
}

.ht--sm .ht__text {
    font-size: 0.92rem;
}

.ht--lg .ht__tag {
    padding: 1.15rem 1.5rem 0.6rem;
}

.ht--lg .ht__text {
    font-size: 1.35rem;
}

.ht--lantern {
    --tag-bg: #ffe2a3;
}

.ht--mist {
    --tag-bg: #ece4fa;
}

.ht--leaf {
    --tag-bg: #e3f1d6;
}

@media (prefers-reduced-motion: reduce) {
    .ht--swing {
        animation: none;
    }
}
</style>
