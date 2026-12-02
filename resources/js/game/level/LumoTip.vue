<script setup lang="ts">
// "Truco de Lumo": the level's concept in two lines and an example the player
// can copy to the editor. Open the first time a level is visited; after that
// it starts folded (remembered per browser).
import { onBeforeUnmount, onMounted, ref, useId } from 'vue';
import SqlSnippet from '../manual/SqlSnippet.vue';
import type { LevelLesson } from '../types';
import ChunkyButton from '../ui/ChunkyButton.vue';
import GameIcon from '../ui/GameIcon.vue';
import PaperCard from '../ui/PaperCard.vue';
import RichText from '../ui/RichText.vue';
import { markTipSeen, tipSeen } from './lessonText';

const props = defineProps<{
    slug: string;
    lesson: LevelLesson;
    /** The editor holds other work that copying the example replaces. */
    replaces?: boolean;
}>();

const emit = defineEmits<{ try: [example: string] }>();

const open = ref(!tipSeen(props.slug));
const copied = ref(false);
const copiedOver = ref(false);
const bodyId = `lumo-tip-${useId()}`;
let copiedTimer: number | undefined;

function toggle(): void {
    open.value = !open.value;
}

function tryExample(): void {
    copiedOver.value = props.replaces === true;
    emit('try', props.lesson.example);
    copied.value = true;
    window.clearTimeout(copiedTimer);
    copiedTimer = window.setTimeout(() => (copied.value = false), 6000);
}

onMounted(() => markTipSeen(props.slug));
onBeforeUnmount(() => window.clearTimeout(copiedTimer));
</script>

<template>
    <PaperCard
        variant="note"
        tape="corner"
        tape-color="lilac"
        :tilt="0.6"
        class="lt"
        :class="{ 'is-open': open }"
        aria-label="Truco de Lumo"
    >
        <h2 class="lt__heading">
            <button
                type="button"
                class="lt__toggle"
                :aria-expanded="open"
                :aria-controls="bodyId"
                @click="toggle"
            >
                <GameIcon name="hint" :size="28" class="lt__icon" />
                <span class="lt__titles">
                    <span class="lt__kicker">Truco de Lumo</span>
                    <span class="lt__title rf-hand">{{ lesson.title }}</span>
                </span>
                <span class="lt__chevron" aria-hidden="true" />
            </button>
        </h2>

        <Transition name="lt-body">
            <div v-if="open" :id="bodyId" class="lt__body">
                <RichText as="p" :text="lesson.text" class="lt__text" />

                <div class="lt__example">
                    <span class="lt__label rf-hand">Por ejemplo:</span>
                    <SqlSnippet :sql="lesson.example" tone="example" />
                </div>

                <div class="lt__actions">
                    <ChunkyButton
                        variant="secondary"
                        size="sm"
                        icon="code"
                        @click="tryExample"
                    >
                        Probar en el editor
                    </ChunkyButton>
                    <p
                        class="lt__copied rf-hand"
                        :class="{ 'is-shown': copied }"
                        role="status"
                        aria-live="polite"
                    >
                        <template v-if="copied">
                            ¡Listo, ya está en el editor! Llama a los dragones
                            para ver qué responde: probarlo no gasta intentos.
                            <template v-if="copiedOver">
                                (Ctrl + Z recupera lo que tenías.)
                            </template>
                        </template>
                    </p>
                </div>
            </div>
        </Transition>
    </PaperCard>
</template>

<style scoped>
.lt.pc--padded {
    padding-block: 0.55rem;
}

.lt.is-open.pc--padded {
    padding-bottom: 0.9rem;
}

.lt__heading {
    margin: 0;
}

.lt__toggle {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    width: 100%;
    min-height: 2.75rem;
    padding: 0.15rem 0.1rem;
    border-radius: 10px;
    text-align: left;
    color: var(--ink);
    cursor: pointer;
}

.lt__toggle:focus-visible {
    outline: 3px solid var(--hint);
    outline-offset: 2px;
}

.lt__icon {
    transition: transform 220ms ease-out;
}

.lt__toggle:hover .lt__icon {
    transform: rotate(-8deg) scale(1.06);
}

.lt__titles {
    display: flex;
    flex: 1 1 auto;
    flex-wrap: wrap;
    align-items: baseline;
    column-gap: 0.55rem;
    min-width: 0;
}

.lt__kicker {
    font-family: var(--font-title);
    font-weight: 600;
    font-size: 1.1rem;
    line-height: 1.2;
}

.lt__title {
    font-size: 1.08rem;
    color: var(--ink-soft);
}

.lt__chevron {
    flex: none;
    width: 10px;
    height: 10px;
    margin-right: 0.35rem;
    border-right: 3px solid var(--ink);
    border-bottom: 3px solid var(--ink);
    transform: rotate(45deg);
    transition: transform 200ms ease;
}

.lt.is-open .lt__chevron {
    transform: rotate(-135deg);
}

.lt__body {
    display: flex;
    flex-direction: column;
    gap: 0.65rem;
    padding-top: 0.45rem;
}

.lt__text {
    font-size: 1rem;
    line-height: 1.55;
}

.lt__example {
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
    min-width: 0;
}

.lt__label {
    font-size: 1rem;
    color: var(--ink-soft);
}

.lt__actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.4rem 0.75rem;
}

.lt__copied {
    flex: 1 1 12rem;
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

.lt__copied.is-shown {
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
