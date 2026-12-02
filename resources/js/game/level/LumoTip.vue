<script setup lang="ts">
// "Truco de Lumo": a one-line button under the editor (bulb + title). It
// opens a note floating over the page (it never pushes the main button
// down) with the concept in two lines and an example the player can copy to
// the editor. Starts folded; Esc or a click outside closes it.
import { nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue';
import SqlSnippet from '../manual/SqlSnippet.vue';
import type { LevelLesson } from '../types';
import ChunkyButton from '../ui/ChunkyButton.vue';
import GameIcon from '../ui/GameIcon.vue';
import PaperCard from '../ui/PaperCard.vue';
import RichText from '../ui/RichText.vue';
import { markTipSeen } from './lessonText';

const props = defineProps<{
    slug: string;
    lesson: LevelLesson;
    /** The editor holds other work that copying the example replaces. */
    replaces?: boolean;
}>();

const emit = defineEmits<{ try: [example: string] }>();

const root = ref<HTMLElement | null>(null);
const toggleButton = ref<HTMLButtonElement | null>(null);
const open = ref(false);
const copied = ref(false);
const copiedOver = ref(false);
const bodyId = `lumo-tip-${useId()}`;
let copiedTimer: number | undefined;

function toggle(): void {
    open.value = !open.value;
}

function close(refocus = false): void {
    open.value = false;

    if (refocus) {
        void nextTick(() => toggleButton.value?.focus());
    }
}

function tryExample(): void {
    copiedOver.value = props.replaces === true;
    emit('try', props.lesson.example);
    copied.value = true;
    window.clearTimeout(copiedTimer);
    copiedTimer = window.setTimeout(() => (copied.value = false), 6000);
    // The example is in the editor: the note steps aside.
    close();
}

function onDocumentPointer(event: PointerEvent): void {
    if (open.value && !root.value?.contains(event.target as Node)) {
        close();
    }
}

function onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape' && open.value) {
        event.stopPropagation();
        close(true);
    }
}

watch(
    () => props.slug,
    () => {
        open.value = false;
        copied.value = false;
    },
);

watch(open, (isOpen) => {
    if (isOpen) {
        markTipSeen(props.slug);
    }
});

onMounted(() => {
    if (open.value) {
        markTipSeen(props.slug);
    }

    document.addEventListener('pointerdown', onDocumentPointer);
});
onBeforeUnmount(() => {
    window.clearTimeout(copiedTimer);
    document.removeEventListener('pointerdown', onDocumentPointer);
});
</script>

<template>
    <div
        ref="root"
        class="lt"
        :class="{ 'is-open': open }"
        @keydown="onKeydown"
    >
        <button
            ref="toggleButton"
            type="button"
            class="lt__toggle"
            :aria-expanded="open"
            :aria-controls="bodyId"
            @click="toggle"
        >
            <GameIcon name="hint" :size="20" class="lt__icon" />
            <span class="lt__line">
                <span class="lt__kicker">Truco de Lumo:</span>
                {{ lesson.title }}
            </span>
            <span class="lt__chevron" aria-hidden="true" />
        </button>

        <Transition name="lt-body">
            <PaperCard
                v-if="open"
                :id="bodyId"
                variant="note"
                tape="top"
                tape-color="lilac"
                class="lt__note"
                aria-label="Truco de Lumo"
            >
                <RichText as="p" :text="lesson.text" class="lt__text" />

                <SqlSnippet :sql="lesson.example" tone="example" />

                <div class="lt__actions">
                    <ChunkyButton
                        variant="secondary"
                        size="sm"
                        icon="code"
                        @click="tryExample"
                    >
                        Probar en el editor
                    </ChunkyButton>
                    <ChunkyButton
                        variant="paper"
                        size="sm"
                        @click="close(true)"
                    >
                        Cerrar
                    </ChunkyButton>
                </div>
            </PaperCard>
        </Transition>

        <!-- Stays after the note closes: the example is now in the editor. -->
        <p
            class="lt__copied rf-hand"
            :class="{ 'is-shown': copied }"
            role="status"
            aria-live="polite"
        >
            <template v-if="copied">
                ¡Listo! Llama a los dragones: probarlo no gasta intentos.
                <template v-if="copiedOver">
                    (Ctrl + Z recupera lo que tenías.)
                </template>
            </template>
        </p>
    </div>
</template>

<style scoped>
.lt {
    position: relative;
    display: flex;
    flex-direction: column;
    min-width: 0;
}

.lt__toggle {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    width: 100%;
    min-height: 2.1rem;
    padding: 0.2rem 0.6rem 0.2rem 0.45rem;
    border: 2px dashed rgba(43, 37, 64, 0.35);
    border-radius: 10px;
    background: rgba(255, 246, 214, 0.7);
    text-align: left;
    color: var(--ink);
    cursor: pointer;
}

.lt__toggle:hover {
    border-color: var(--ink);
    background: #fff6d6;
}

.lt__toggle:focus-visible {
    outline: 3px solid var(--hint);
    outline-offset: 2px;
}

.lt__icon {
    flex: none;
    color: var(--lantern-deep);
    transition: transform 220ms ease-out;
}

.lt__toggle:hover .lt__icon {
    transform: rotate(-8deg) scale(1.06);
}

.lt__line {
    flex: 1 1 auto;
    min-width: 0;
    overflow: hidden;
    font-family: var(--font-handwriting);
    font-size: 1.02rem;
    line-height: 1.2;
    color: var(--ink-soft);
    white-space: nowrap;
    text-overflow: ellipsis;
}

.lt__kicker {
    font-family: var(--font-title);
    font-weight: 600;
    font-size: 0.9rem;
    color: var(--ink);
}

.lt__chevron {
    flex: none;
    width: 8px;
    height: 8px;
    margin-right: 0.2rem;
    border-right: 2.5px solid var(--ink);
    border-bottom: 2.5px solid var(--ink);
    transform: rotate(45deg);
    transition: transform 200ms ease;
}

.lt.is-open .lt__chevron {
    transform: rotate(-135deg);
}

/* Floats over what follows (the main button, the result): nothing moves. */
.lt__note {
    position: absolute;
    top: calc(100% + 8px);
    left: 0;
    right: 0;
    z-index: 30;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    box-shadow:
        0 4px 0 rgba(43, 37, 64, 0.35),
        0 18px 30px -12px rgba(30, 18, 60, 0.55);
}

.lt__note.pc--padded {
    padding: 1rem 0.9rem 0.75rem;
}

.lt__text {
    font-size: 0.9375rem;
    line-height: 1.5;
}

.lt__actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.4rem 0.75rem;
}

.lt__copied {
    min-width: 0;
    font-size: 1rem;
    line-height: 1.3;
    color: var(--moss-dark);
    opacity: 0;
    transform: translateY(3px);
    transition:
        opacity 200ms ease-out,
        transform 200ms ease-out;
}

.lt__copied:empty {
    display: none;
}

.lt__copied.is-shown {
    margin-top: 0.3rem;
    opacity: 1;
    transform: none;
}

.lt-body-enter-active,
.lt-body-leave-active {
    transition:
        opacity 220ms ease-out,
        transform 220ms ease-out;
}

.lt-body-enter-from,
.lt-body-leave-to {
    opacity: 0;
    transform: translateY(-6px);
}

@media (prefers-reduced-motion: reduce) {
    .lt__icon,
    .lt__chevron {
        transition: none;
    }

    .lt__toggle:hover .lt__icon {
        transform: none;
    }

    .lt__copied {
        transform: none;
        transition: opacity 150ms linear;
    }

    .lt-body-enter-active,
    .lt-body-leave-active {
        transition: opacity 150ms linear;
    }

    .lt-body-enter-from,
    .lt-body-leave-to {
        transform: none;
    }
}
</style>
