<script setup lang="ts">
import { usePreferredReducedMotion } from '@vueuse/core';
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { characterName, moodToState } from '../characters/catalog';
import { TYPEWRITER_MS_PER_CHAR } from '../characters/useCharacterDirector';
import { gameBus } from '../events';
import type { CharacterState, DialogueLine } from '../types';
import CharacterStage from './CharacterStage.vue';
import {
    parseInlineCode,
    pauseAfter,
    plainText,
    segmentsLength,
    sliceSegments,
} from './dialogueText';

const props = withDefaults(
    defineProps<{
        lines: DialogueLine[];
        /** Typewriter speed. */
        msPerChar?: number;
        /** Emit `dialogue:line` / `dialogue:end` on gameBus so listening stages react. */
        emitEvents?: boolean;
        /** Focus the continue button when the dialogue starts. */
        autofocus?: boolean;
        portraitSize?: number;
    }>(),
    {
        msPerChar: TYPEWRITER_MS_PER_CHAR,
        emitEvents: true,
        autofocus: true,
        portraitSize: 96,
    },
);

const emit = defineEmits<{
    done: [];
    line: [index: number];
}>();

const index = ref(0);
const shown = ref(0);
const finished = ref(false);
const nextButton = ref<HTMLButtonElement | null>(null);
const reducedMotion = usePreferredReducedMotion();
let timer: ReturnType<typeof setTimeout> | null = null;

const current = computed<DialogueLine | undefined>(
    () => props.lines[index.value],
);
const segments = computed(() => parseInlineCode(current.value?.text ?? ''));
const total = computed(() => segmentsLength(segments.value));
const visible = computed(() => sliceSegments(segments.value, shown.value));
const typing = computed(() => shown.value < total.value);
const isLast = computed(() => index.value >= props.lines.length - 1);
const speakerName = computed(() => characterName(current.value?.speaker ?? ''));
const portraitState = computed<CharacterState>(() =>
    typing.value ? 'talking' : moodToState(current.value?.mood ?? 'idle'),
);
const buttonLabel = computed(() => {
    if (typing.value) {
        return 'Mostrar todo';
    }

    return isLast.value ? 'Terminar' : 'Continuar';
});

function stopTyping(): void {
    if (timer !== null) {
        clearTimeout(timer);
        timer = null;
    }
}

function tick(): void {
    shown.value += 1;

    if (!typing.value) {
        timer = null;

        return;
    }

    const lastChar = plainText(visible.value).at(-1);
    timer = setTimeout(tick, props.msPerChar * pauseAfter(lastChar));
}

function startLine(): void {
    stopTyping();
    const line = current.value;

    if (!line) {
        return;
    }

    if (props.emitEvents) {
        gameBus.emit('dialogue:line', line);
    }

    emit('line', index.value);

    if (reducedMotion.value === 'reduce') {
        shown.value = total.value;

        return;
    }

    shown.value = 0;
    timer = setTimeout(tick, props.msPerChar);
}

function finish(): void {
    stopTyping();

    if (finished.value) {
        return;
    }

    finished.value = true;

    if (props.emitEvents) {
        gameBus.emit('dialogue:end');
    }

    emit('done');
}

/** Click / Enter / Space: complete the line, then go to the next one. */
function advance(): void {
    if (finished.value) {
        return;
    }

    if (typing.value) {
        stopTyping();
        shown.value = total.value;

        return;
    }

    if (isLast.value) {
        finish();

        return;
    }

    index.value += 1;
    startLine();
}

function onKeydown(event: KeyboardEvent): void {
    // Buttons already turn Enter/Space into clicks.
    if (event.target instanceof HTMLButtonElement) {
        return;
    }

    if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        advance();
    }
}

function restart(): void {
    stopTyping();
    index.value = 0;
    finished.value = false;

    if (props.lines.length === 0) {
        finish();

        return;
    }

    startLine();
}

watch(() => props.lines, restart);

onMounted(() => {
    restart();

    if (props.autofocus) {
        nextButton.value?.focus({ preventScroll: true });
    }
});

onBeforeUnmount(stopTyping);
</script>

<template>
    <section
        v-if="current && !finished"
        class="flex cursor-pointer items-start gap-3 rounded-2xl border-[3px] border-[#2b2540] bg-[#fffaf0] p-3 text-[#2b2540] shadow-[0_4px_0_#2b2540] sm:gap-4 sm:p-4 dark:border-[#cfc6ef] dark:bg-[#2b2540] dark:text-[#fbf5ea] dark:shadow-[0_4px_0_#cfc6ef]"
        aria-roledescription="diálogo"
        :aria-label="`Diálogo con ${speakerName}`"
        @click="advance"
        @keydown="onKeydown"
    >
        <div class="shrink-0 rounded-xl bg-[#f3ecff] dark:bg-[#3d3560]">
            <CharacterStage
                :character="current.speaker"
                :size="portraitSize"
                :listen="false"
                :state="portraitState"
            />
        </div>

        <div class="flex min-w-0 flex-1 flex-col gap-2">
            <p
                class="text-sm font-bold tracking-wide text-[#6b4a7a] dark:text-[#ffd27a]"
            >
                {{ speakerName }}
            </p>

            <p
                class="min-h-[3lh] text-base leading-relaxed break-words"
                aria-hidden="true"
            >
                <template v-for="(segment, i) in visible" :key="i">
                    <code
                        v-if="segment.code"
                        class="rounded bg-[#efe6f6] px-1 py-0.5 font-mono text-[0.92em] text-[#4a2f6b] dark:bg-[#3d3560] dark:text-[#e6dcff]"
                        >{{ segment.text }}</code
                    >
                    <template v-else>{{ segment.text }}</template>
                </template>
                <span
                    v-if="typing"
                    class="ml-0.5 inline-block w-2 motion-safe:animate-pulse"
                    >▍</span
                >
            </p>

            <!-- Screen readers get the full line once, not letter by letter. -->
            <p class="sr-only" aria-live="polite">
                {{ speakerName }}: {{ plainText(segments) }}
            </p>

            <div class="flex items-center justify-end gap-2 text-sm">
                <span class="mr-auto text-xs opacity-70" aria-hidden="true"
                    >{{ index + 1 }} / {{ lines.length }}</span
                >
                <button
                    v-if="!isLast"
                    type="button"
                    class="rounded-lg px-2 py-1 underline-offset-2 opacity-80 hover:underline focus-visible:ring-2 focus-visible:ring-[#6b4a7a] focus-visible:outline-none"
                    @click.stop="finish"
                >
                    Saltar
                </button>
                <button
                    ref="nextButton"
                    type="button"
                    class="rounded-lg border-2 border-[#2b2540] bg-[#ffd27a] px-3 py-1 font-semibold text-[#2b2540] hover:bg-[#ffc34f] focus-visible:ring-2 focus-visible:ring-[#6b4a7a] focus-visible:ring-offset-2 focus-visible:outline-none"
                    @click.stop="advance"
                >
                    {{ buttonLabel }}
                    <span
                        v-if="!typing"
                        aria-hidden="true"
                        class="inline-block motion-safe:animate-bounce"
                        >▾</span
                    >
                </button>
            </div>
        </div>
    </section>
</template>
