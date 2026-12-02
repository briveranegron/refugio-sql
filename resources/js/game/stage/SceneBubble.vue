<script setup lang="ts">
// A speech bubble floating over the scene (phone): the newest reaction of
// the diary, said by its character while the player reads the verdict.
// The diary keeps the full conversation; this one is a visual echo.
import { computed } from 'vue';
import { characterName, moodToState } from '../characters/catalog';
import type { DialogueLine } from '../types';
import RichText from '../ui/RichText.vue';
import DragonSprite from './DragonSprite.vue';

const props = defineProps<{ line: DialogueLine | null }>();

defineEmits<{ close: [] }>();

const who = computed(() =>
    props.line ? (props.line.name ?? characterName(props.line.speaker)) : '',
);
</script>

<template>
    <Transition name="scene-bubble">
        <button
            v-if="line"
            :key="line.text"
            type="button"
            class="scene-bubble"
            aria-hidden="true"
            tabindex="-1"
            @click="$emit('close')"
        >
            <span class="scene-bubble__portrait">
                <DragonSprite
                    :slug="line.speaker"
                    :size="36"
                    :state="moodToState(line.mood)"
                    :flip="line.speaker === 'lumo'"
                    label=""
                />
            </span>
            <span class="scene-bubble__body">
                <span class="scene-bubble__name">{{ who }}</span>
                <RichText class="scene-bubble__text" :text="line.text" />
            </span>
        </button>
    </Transition>
</template>

<style scoped>
.scene-bubble {
    position: absolute;
    top: 8px;
    left: 8px;
    right: 8px;
    z-index: 45;
    display: flex;
    align-items: center;
    gap: 6px;
    max-width: 30rem;
    margin-inline: auto;
    text-align: left;
    cursor: pointer;
    transform-origin: 24px 0;
}

.scene-bubble__portrait {
    flex: none;
    width: 36px;
    height: 36px;
}

.scene-bubble__body {
    position: relative;
    display: flex;
    flex: 1 1 auto;
    flex-direction: row;
    align-items: baseline;
    gap: 6px;
    min-width: 0;
    padding: 4px 10px 5px;
    border: 2.5px solid var(--ink, #2b2540);
    border-radius: 14px;
    background: var(--paper, #fbf4e4);
    box-shadow: 0 3px 0 var(--ink, #2b2540);
    color: var(--ink, #2b2540);
}

/* Tail pointing at the portrait. */
.scene-bubble__body::before {
    content: '';
    position: absolute;
    top: 9px;
    left: -7.5px;
    width: 11px;
    height: 11px;
    background: var(--paper, #fbf4e4);
    border: 2.5px solid var(--ink, #2b2540);
    border-top: 0;
    border-right: 0;
    transform: rotate(45deg);
}

.scene-bubble__name {
    flex: none;
    font-family: 'Patrick Hand', 'Nunito', system-ui, sans-serif;
    font-size: 14px;
    line-height: 1.1;
    color: #8a4a06;
}

/* One line: the dragons below stay in sight (the diary has the rest). */
.scene-bubble__text {
    min-width: 0;
    overflow: hidden;
    font-family: 'Nunito', system-ui, sans-serif;
    font-size: 13.5px;
    font-weight: 600;
    line-height: 1.35;
    white-space: nowrap;
    text-overflow: ellipsis;
}

.scene-bubble-enter-active {
    transition:
        transform 380ms cubic-bezier(0.34, 1.56, 0.64, 1),
        opacity 200ms ease-out;
}

.scene-bubble-leave-active {
    transition:
        transform 220ms ease-in,
        opacity 220ms ease-in;
}

.scene-bubble-enter-from {
    opacity: 0;
    transform: translateY(-8px) scale(0.85);
}

.scene-bubble-leave-to {
    opacity: 0;
    transform: translateY(-6px);
}

@media (prefers-reduced-motion: reduce) {
    .scene-bubble-enter-active,
    .scene-bubble-leave-active {
        transition: opacity 200ms linear;
    }

    .scene-bubble-enter-from,
    .scene-bubble-leave-to {
        transform: none;
    }
}
</style>
