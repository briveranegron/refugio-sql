<script setup lang="ts">
// Square chunky button with a single icon (back, sound, manual…). The label
// is the accessible name and the hover tooltip.
import { Link } from '@inertiajs/vue3';
import { computed } from 'vue';
import { play } from '../audio/sfx';
import GameIcon from './GameIcon.vue';

const props = withDefaults(
    defineProps<{
        icon: string;
        label: string;
        size?: 'sm' | 'md' | 'lg';
        variant?: 'paper' | 'primary' | 'secondary' | 'hint';
        href?: string;
        /** Toggle buttons: sets aria-pressed. */
        pressed?: boolean;
        disabled?: boolean;
        /** Marks the link as the current page. */
        current?: boolean;
        sound?: boolean;
    }>(),
    {
        size: 'md',
        variant: 'paper',
        href: undefined,
        pressed: undefined,
        disabled: false,
        current: false,
        sound: true,
    },
);

const emit = defineEmits<{ click: [event: MouseEvent] }>();

const asLink = computed(() => Boolean(props.href) && !props.disabled);
const iconSize = computed(() => ({ sm: 20, md: 26, lg: 30 })[props.size]);

function onClick(event: MouseEvent): void {
    if (props.disabled) {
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
        :type="asLink ? undefined : 'button'"
        :disabled="asLink ? undefined : disabled"
        :aria-disabled="disabled ? 'true' : undefined"
        :aria-label="label"
        :aria-pressed="pressed === undefined ? undefined : String(pressed)"
        :aria-current="current ? 'page' : undefined"
        :title="label"
        class="ib"
        :class="[`ib--${size}`, `ib--${variant}`, { 'ib--current': current }]"
        @click="onClick"
    >
        <GameIcon :name="icon" :size="iconSize" />
    </component>
</template>

<style scoped>
.ib {
    --ib-bg: var(--paper);
    --ib-bg-hover: #fffaf0;
    --ib-depth: 4px;
    --ib-size: 44px;

    position: relative;
    display: inline-flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: var(--ib-size);
    height: var(--ib-size);
    border: 3px solid var(--ink);
    border-radius: 13px;
    background-color: var(--ib-bg);
    color: var(--ink);
    cursor: pointer;
    box-shadow: 0 var(--ib-depth) 0 var(--ink);
    transform: translateY(0);
    transition:
        transform 90ms ease-out,
        box-shadow 90ms ease-out,
        background-color 120ms ease;
    -webkit-tap-highlight-color: transparent;
    touch-action: manipulation;
}

.ib::before {
    content: '';
    position: absolute;
    top: 3px;
    left: 5px;
    right: 5px;
    height: 34%;
    border-radius: 7px 7px 10px 10px;
    background: linear-gradient(
        rgba(255, 255, 255, 0.6),
        rgba(255, 255, 255, 0)
    );
    pointer-events: none;
}

.ib:hover:not([aria-disabled='true']) {
    background-color: var(--ib-bg-hover);
    transform: translateY(-1px);
    box-shadow: 0 calc(var(--ib-depth) + 1px) 0 var(--ink);
}

.ib:active:not([aria-disabled='true']),
.ib[aria-pressed='false'] {
    transform: translateY(calc(var(--ib-depth) - 1px));
    box-shadow: 0 1px 0 var(--ink);
}

.ib:active:not([aria-disabled='true']) {
    transition-duration: 40ms;
}

.ib[aria-pressed='false'] {
    --ib-bg: var(--paper-3);
    --ib-bg-hover: var(--paper-2);
}

.ib--current {
    --ib-bg: var(--lantern);
    --ib-bg-hover: #ffd47e;
}

.ib[aria-disabled='true'] {
    cursor: not-allowed;
    opacity: 0.55;
}

.ib--primary {
    --ib-bg: var(--lantern);
    --ib-bg-hover: #ffd47e;
}

.ib--secondary {
    --ib-bg: var(--sky-btn);
    --ib-bg-hover: #d2eafa;
}

.ib--hint {
    --ib-bg: var(--hint);
    --ib-bg-hover: #6db4e0;
    color: #ffffff;
}

.ib--sm {
    --ib-size: 36px;
    --ib-depth: 3px;
    border-radius: 11px;
}

.ib--lg {
    --ib-size: 52px;
    --ib-depth: 5px;
    border-radius: 15px;
}

@media (prefers-reduced-motion: reduce) {
    .ib {
        transition: background-color 120ms ease;
    }

    .ib:hover:not([aria-disabled='true']) {
        transform: none;
        box-shadow: 0 var(--ib-depth) 0 var(--ink);
    }
}
</style>
