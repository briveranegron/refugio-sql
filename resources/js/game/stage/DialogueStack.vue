<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { characterName, moodToState } from '../characters/catalog';
import { TYPEWRITER_MS_PER_CHAR } from '../characters/useCharacterDirector';
import { useReduced } from '../effects/motion';
import { sfx } from '../effects/sound';
import { gameBus } from '../events';
import type { CharacterState, DialogueLine } from '../types';
import {
    parseInlineCode,
    pauseAfter,
    plainText,
    segmentsLength,
    sliceSegments,
} from './dialogueText';
import type { TextSegment } from './dialogueText';
import DragonSprite from './DragonSprite.vue';

/**
 * Diary of speech bubbles: lines appear one by one (pop + typewriter), each with
 * an animated portrait. Click completes the current line or shows the next one.
 * Lines appended to `lines` (success dialogue) continue the conversation.
 */
const props = withDefaults(
    defineProps<{
        lines: DialogueLine[];
        msPerChar?: number;
        portraitSize?: number;
        /** Pause between one finished line and the next, in ms. */
        gapMs?: number;
        /** Emit `dialogue:line` / `dialogue:end` on gameBus. */
        emitEvents?: boolean;
        /** Lines already read before (a remount): shown at once, no typing. */
        settled?: number;
    }>(),
    {
        msPerChar: TYPEWRITER_MS_PER_CHAR,
        portraitSize: 64,
        gapMs: 350,
        emitEvents: true,
        settled: 0,
    },
);

const emit = defineEmits<{
    line: [index: number];
    done: [];
    /** New lines were added at the end (index of the first one). */
    appended: [index: number];
}>();

const reduced = useReduced();
/** How many lines are on the page (the last one may still be typing). */
const revealed = ref(0);
/** Characters typed of the last revealed line. */
const shown = ref(0);
const finished = ref(false);

let typeTimer: ReturnType<typeof setTimeout> | null = null;
let gapTimer: ReturnType<typeof setTimeout> | null = null;
let known: DialogueLine[] = [];

const parsed = computed<TextSegment[][]>(() =>
    props.lines.map((line) => parseInlineCode(line.text)),
);
const currentIndex = computed(() => revealed.value - 1);
const currentTotal = computed(() =>
    currentIndex.value >= 0
        ? segmentsLength(parsed.value[currentIndex.value] ?? [])
        : 0,
);
const typing = computed(
    () => currentIndex.value >= 0 && shown.value < currentTotal.value,
);
const hasMore = computed(() => revealed.value < props.lines.length);

const bubbles = computed(() =>
    props.lines.slice(0, revealed.value).map((line, index) => {
        const segments = parsed.value[index] ?? [];
        const isCurrent = index === currentIndex.value;
        const isGuide = line.speaker === 'lumo';
        const state: CharacterState =
            isCurrent && typing.value ? 'talking' : moodToState(line.mood);

        return {
            key: `${index}-${line.speaker}`,
            line,
            // The dragon's own name ("Cerilla"); the species goes in a chip.
            name: line.name ?? characterName(line.speaker),
            species:
                line.name && !isGuide
                    ? characterName(line.speaker).toLowerCase()
                    : null,
            visible: isCurrent
                ? sliceSegments(segments, shown.value)
                : segments,
            full: plainText(segments),
            typing: isCurrent && typing.value,
            side: isGuide ? 'left' : 'right',
            state,
            // Older portraits rest: fewer animations running at once.
            paused: index < currentIndex.value - 2,
        };
    }),
);

function clearTimers(): void {
    if (typeTimer !== null) {
        clearTimeout(typeTimer);
        typeTimer = null;
    }

    if (gapTimer !== null) {
        clearTimeout(gapTimer);
        gapTimer = null;
    }
}

function tick(): void {
    shown.value += 1;

    if (!typing.value) {
        typeTimer = null;
        lineFinished();

        return;
    }

    const visible = sliceSegments(
        parsed.value[currentIndex.value] ?? [],
        shown.value,
    );
    typeTimer = setTimeout(
        tick,
        props.msPerChar * pauseAfter(plainText(visible).at(-1)),
    );
}

function lineFinished(): void {
    if (hasMore.value) {
        gapTimer = setTimeout(() => {
            gapTimer = null;
            showNext();
        }, props.gapMs);

        return;
    }

    if (!finished.value) {
        finished.value = true;

        if (props.emitEvents) {
            gameBus.emit('dialogue:end');
        }

        emit('done');
    }
}

function showNext(): void {
    clearTimers();

    if (!hasMore.value) {
        lineFinished();

        return;
    }

    finished.value = false;
    revealed.value += 1;
    shown.value = 0;
    const index = currentIndex.value;
    const line = props.lines[index];
    sfx('pop');

    if (props.emitEvents) {
        gameBus.emit('dialogue:line', line);
    }

    emit('line', index);

    if (reduced.value) {
        shown.value = currentTotal.value;
        lineFinished();

        return;
    }

    // Let the bubble pop before the first letter.
    typeTimer = setTimeout(tick, 180);
}

/** Click: complete the typing line, or jump to the next one. */
function advance(): void {
    if (typing.value) {
        clearTimers();
        shown.value = currentTotal.value;
        lineFinished();

        return;
    }

    if (hasMore.value) {
        showNext();
    }
}

/** Reveals every line at once. */
function skipAll(): void {
    clearTimers();
    revealed.value = props.lines.length;
    shown.value = currentTotal.value;
    lineFinished();
}

/**
 * Completes, without animation, every line up to `count` that is still
 * pending or typing (the player is ready to act: no more waiting).
 */
function completeUpTo(count: number): void {
    const target = Math.min(count, props.lines.length);

    if (
        revealed.value > target ||
        (revealed.value === target && !typing.value)
    ) {
        return;
    }

    clearTimers();
    revealed.value = target;
    shown.value = currentTotal.value;
}

/** The briefing is complete at once (editor focused, dragons called). */
function finishIntro(): void {
    if (finished.value || (!typing.value && !hasMore.value)) {
        return;
    }

    skipAll();
}

function sameLine(
    a: DialogueLine | undefined,
    b: DialogueLine | undefined,
): boolean {
    return (
        !!a &&
        !!b &&
        a.speaker === b.speaker &&
        a.mood === b.mood &&
        a.text === b.text
    );
}

function restart(): void {
    clearTimers();
    revealed.value = 0;
    shown.value = 0;
    finished.value = false;

    const settled = Math.min(props.settled, props.lines.length);

    if (settled > 0) {
        revealed.value = settled;
        shown.value = currentTotal.value;

        if (!hasMore.value) {
            lineFinished();

            return;
        }
    }

    showNext();
}

watch(
    () => props.lines,
    (next) => {
        const appended =
            next.length >= known.length &&
            known.every((line, i) => sameLine(line, next[i]));
        const firstNew = known.length;
        known = [...next];

        if (!appended) {
            restart();

            return;
        }

        if (next.length <= firstNew) {
            return;
        }

        // New lines at the end (the reaction to an attempt): whatever the
        // briefing still had pending appears at once, then the new lines
        // pop and type as usual.
        completeUpTo(firstNew);
        emit('appended', firstNew);

        if (!typing.value && hasMore.value) {
            showNext();
        }
    },
    { deep: true },
);

onMounted(() => {
    known = [...props.lines];
    restart();
});

onBeforeUnmount(clearTimers);

defineExpose({ advance, skipAll, finishIntro });
</script>

<template>
    <div class="dialogue-stack flex flex-col gap-3">
        <ol class="flex flex-col gap-3" role="log" aria-live="polite">
            <li
                v-for="bubble in bubbles"
                :key="bubble.key"
                class="dialogue-stack__row flex items-end gap-2"
                :class="[
                    bubble.side === 'right' ? 'flex-row-reverse' : 'flex-row',
                    reduced ? 'is-fade' : 'is-pop',
                ]"
            >
                <div
                    class="dialogue-stack__portrait shrink-0"
                    :style="{
                        width: `${portraitSize}px`,
                        height: `${portraitSize}px`,
                    }"
                >
                    <DragonSprite
                        :slug="bubble.line.speaker"
                        :size="portraitSize"
                        :state="bubble.state"
                        :flip="bubble.side === 'left'"
                        :paused="bubble.paused"
                        label=""
                    />
                </div>

                <button
                    type="button"
                    class="dialogue-stack__bubble min-w-0 flex-1 text-left"
                    :class="[
                        `is-${bubble.side}`,
                        { 'is-typing': bubble.typing },
                    ]"
                    @click="advance"
                >
                    <span class="dialogue-stack__name">
                        {{ bubble.name }}
                        <span
                            v-if="bubble.species"
                            class="dialogue-stack__species"
                            >· {{ bubble.species }}</span
                        >
                    </span>
                    <!-- Screen readers get the whole line once, not letter by letter. -->
                    <span class="sr-only">{{ bubble.full }}</span>
                    <span class="dialogue-stack__text" aria-hidden="true">
                        <template
                            v-for="(segment, i) in bubble.visible"
                            :key="i"
                        >
                            <code v-if="segment.code">{{ segment.text }}</code>
                            <template v-else>{{ segment.text }}</template>
                        </template>
                        <span v-if="bubble.typing" class="dialogue-stack__caret"
                            >▍</span
                        >
                    </span>
                </button>
            </li>
        </ol>

        <div v-if="hasMore || typing" class="flex justify-end">
            <button type="button" class="dialogue-stack__skip" @click="skipAll">
                Mostrar todo
            </button>
        </div>
    </div>
</template>

<style scoped>
.dialogue-stack__row.is-pop {
    animation: bubble-pop 0.42s cubic-bezier(0.34, 1.56, 0.64, 1) both;
}

.dialogue-stack__row.is-fade {
    animation: bubble-fade 0.3s ease-out both;
}

.dialogue-stack__row.flex-row {
    transform-origin: 0 100%;
}

.dialogue-stack__row.flex-row-reverse {
    transform-origin: 100% 100%;
}

.dialogue-stack__bubble {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 8px 12px 10px;
    border: 2.5px solid var(--ink, #2b2540);
    border-radius: 16px;
    background: var(--paper, #fbf4e4);
    box-shadow: 0 3px 0 var(--ink, #2b2540);
    color: var(--ink, #2b2540);
    cursor: pointer;
}

.dialogue-stack__bubble:focus-visible {
    outline: 3px solid var(--hint, #5aa6d6);
    outline-offset: 2px;
}

/* Little tail pointing at the portrait. */
.dialogue-stack__bubble::before {
    content: '';
    position: absolute;
    bottom: 12px;
    width: 12px;
    height: 12px;
    background: var(--paper, #fbf4e4);
    border: 2.5px solid var(--ink, #2b2540);
    border-top: 0;
    border-right: 0;
}

.dialogue-stack__bubble.is-left::before {
    left: -7.5px;
    transform: rotate(45deg);
}

.dialogue-stack__bubble.is-right::before {
    right: -7.5px;
    transform: rotate(-135deg);
}

.dialogue-stack__name {
    font-family: 'Patrick Hand', 'Nunito', system-ui, sans-serif;
    font-size: 15px;
    line-height: 1.1;
    color: var(--moss-dark, #355a35);
}

.dialogue-stack__species {
    margin-left: 2px;
    padding: 0 6px;
    border-radius: 999px;
    background: rgba(79, 125, 74, 0.14);
    font-size: 13px;
    color: var(--ink-soft, #5b5372);
}

.dialogue-stack__bubble.is-left .dialogue-stack__name {
    /* Dark amber: ≥ 4.5:1 on the paper (the light amber was ~2:1). */
    color: #8a4a06;
}

.dialogue-stack__text {
    min-height: 1.5em;
    font-family: 'Nunito', system-ui, sans-serif;
    font-size: 15px;
    font-weight: 500;
    line-height: 1.5;
    overflow-wrap: anywhere;
}

.dialogue-stack__text code {
    padding: 0 4px;
    border-radius: 5px;
    background: var(--paper-2, #f3e8cf);
    font-family: 'JetBrains Mono', ui-monospace, monospace;
    font-size: 0.9em;
}

.dialogue-stack__caret {
    display: inline-block;
    margin-left: 1px;
    animation: caret-blink 0.9s steps(2, start) infinite;
}

.dialogue-stack__skip {
    padding: 2px 8px;
    border-radius: 8px;
    font-family: 'Patrick Hand', 'Nunito', system-ui, sans-serif;
    font-size: 15px;
    color: var(--ink-soft, #5b5372);
    text-decoration: underline;
    text-underline-offset: 3px;
}

.dialogue-stack__skip:focus-visible {
    outline: 3px solid var(--hint, #5aa6d6);
}

@keyframes bubble-pop {
    0% {
        opacity: 0;
        transform: scale(0.82) translateY(6px);
    }
    60% {
        opacity: 1;
        transform: scale(1.012) translateY(0);
    }
    100% {
        opacity: 1;
        transform: scale(1);
    }
}

@keyframes bubble-fade {
    from {
        opacity: 0;
    }
    to {
        opacity: 1;
    }
}

@keyframes caret-blink {
    to {
        opacity: 0;
    }
}

@media (prefers-reduced-motion: reduce) {
    .dialogue-stack__caret {
        animation: none;
    }
}
</style>
