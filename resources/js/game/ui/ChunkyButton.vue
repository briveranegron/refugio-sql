<script setup lang="ts">
// Thick "toy" button: 3 px ink border, hard bottom shadow, sinks when pressed.
// Renders an Inertia <Link> when `href` is given, a <button> otherwise.
import { Link } from '@inertiajs/vue3';
import { computed } from 'vue';
import { play } from '../audio/sfx';
import GameIcon from './GameIcon.vue';

export type ChunkyVariant = 'primary' | 'secondary' | 'hint' | 'paper';
export type ChunkySize = 'sm' | 'md' | 'lg';

const props = withDefaults(
    defineProps<{
        variant?: ChunkyVariant;
        size?: ChunkySize;
        /** Icon name from public/ui (shown before the label). */
        icon?: string;
        /** Icon after the label (e.g. an arrow). */
        iconRight?: string;
        loading?: boolean;
        disabled?: boolean;
        href?: string;
        type?: 'button' | 'submit' | 'reset';
        block?: boolean;
        /** Play the click sound (on by default). */
        sound?: boolean;
    }>(),
    {
        variant: 'primary',
        size: 'md',
        icon: undefined,
        iconRight: undefined,
        loading: false,
        disabled: false,
        href: undefined,
        type: 'button',
        block: false,
        sound: true,
    },
);

const emit = defineEmits<{ click: [event: MouseEvent] }>();

const inactive = computed(() => props.disabled || props.loading);
const asLink = computed(() => Boolean(props.href) && !inactive.value);
const iconSize = computed(() => ({ sm: 18, md: 22, lg: 28 })[props.size] ?? 22);

function onClick(event: MouseEvent): void {
    if (inactive.value) {
        event.preventDefault();

        return;
    }

    if (props.sound) {
        play('click');
    }

    emit('click', event);
}
</script>

<template>
    <component
        :is="asLink ? Link : 'button'"
        :href="asLink ? href : undefined"
        :type="asLink ? undefined : type"
        :disabled="asLink ? undefined : inactive"
        :aria-disabled="inactive ? 'true' : undefined"
        :aria-busy="loading ? 'true' : undefined"
        class="cb"
        :class="[`cb--${variant}`, `cb--${size}`, { 'cb--block': block }]"
        @click="onClick"
    >
        <span v-if="loading" class="cb__spinner" aria-hidden="true" />
        <GameIcon v-else-if="icon" :name="icon" :size="iconSize" />
        <span class="cb__label"><slot /></span>
        <GameIcon v-if="iconRight" :name="iconRight" :size="iconSize" />
    </component>
</template>

<style scoped>
.cb {
    --cb-bg: var(--lantern);
    --cb-bg-hover: #ffd47e;
    --cb-fg: var(--ink);
    --cb-depth: 4px;

    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.5em;
    min-height: 46px;
    padding: 0.45em 1.15em;
    border: 3px solid var(--ink);
    border-radius: var(--radius-btn);
    background-color: var(--cb-bg);
    color: var(--cb-fg);
    font-family: var(--font-title);
    font-weight: 600;
    font-size: 1.0625rem;
    line-height: 1.1;
    text-align: center;
    text-decoration: none;
    white-space: nowrap;
    cursor: pointer;
    user-select: none;
    touch-action: manipulation;
    box-shadow: 0 var(--cb-depth) 0 var(--ink);
    transform: translateY(0);
    transition:
        transform 90ms ease-out,
        box-shadow 90ms ease-out,
        background-color 120ms ease;
    -webkit-tap-highlight-color: transparent;
}

/* Glossy highlight on the top half: the "toy" look. */
.cb::before {
    content: '';
    position: absolute;
    top: 3px;
    left: 8px;
    right: 8px;
    height: 36%;
    border-radius: 9px 9px 14px 14px;
    background: linear-gradient(
        rgba(255, 255, 255, 0.55),
        rgba(255, 255, 255, 0)
    );
    pointer-events: none;
}

.cb:hover:not([aria-disabled='true']) {
    background-color: var(--cb-bg-hover);
    transform: translateY(-1px);
    box-shadow: 0 calc(var(--cb-depth) + 1px) 0 var(--ink);
}

.cb:active:not([aria-disabled='true']) {
    transform: translateY(calc(var(--cb-depth) - 1px));
    box-shadow: 0 1px 0 var(--ink);
    transition-duration: 40ms;
}

.cb[aria-disabled='true'] {
    cursor: not-allowed;
    background-color: var(--paper-3);
    color: var(--ink-soft);
    box-shadow: 0 2px 0 var(--ink-faint);
    border-color: var(--ink-faint);
}

.cb[aria-busy='true'] {
    cursor: progress;
    background-color: var(--cb-bg);
    color: var(--cb-fg);
    border-color: var(--ink);
}

.cb__label {
    position: relative;
}

.cb--block {
    display: flex;
    width: 100%;
}

/* Variants */
.cb--secondary {
    --cb-bg: var(--sky-btn);
    --cb-bg-hover: #d2eafa;
}

.cb--hint {
    --cb-bg: var(--hint);
    --cb-bg-hover: #6db4e0;
    --cb-fg: #ffffff;
    text-shadow: 0 1.5px 0 rgba(43, 37, 64, 0.35);
}

.cb--paper {
    --cb-bg: var(--paper);
    --cb-bg-hover: #fffaf0;
}

/* Sizes */
.cb--sm {
    --cb-depth: 3px;
    min-height: 36px;
    padding: 0.3em 0.8em;
    border-radius: 12px;
    font-size: 0.9375rem;
}

.cb--sm::before {
    left: 6px;
    right: 6px;
    border-radius: 7px 7px 12px 12px;
}

.cb--lg {
    --cb-depth: 5px;
    min-height: 58px;
    padding: 0.5em 1.5em;
    border-radius: 16px;
    font-size: 1.3125rem;
}

.cb__spinner {
    width: 1em;
    height: 1em;
    border-radius: 50%;
    border: 3px solid currentColor;
    border-right-color: transparent;
    animation: rf-spin 0.8s linear infinite;
}

@media (prefers-reduced-motion: reduce) {
    .cb {
        transition: background-color 120ms ease;
    }

    .cb:hover:not([aria-disabled='true']) {
        transform: none;
        box-shadow: 0 var(--cb-depth) 0 var(--ink);
    }

    .cb__spinner {
        animation: none;
        border-right-color: currentColor;
        opacity: 0.6;
    }
}
</style>
