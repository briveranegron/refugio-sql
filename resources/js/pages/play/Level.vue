<script setup lang="ts">
import { Head } from '@inertiajs/vue3';
import { useMediaQuery } from '@vueuse/core';
import {
    computed,
    nextTick,
    onBeforeUnmount,
    onMounted,
    ref,
    watch,
} from 'vue';
import { characterName } from '@/game/characters/catalog';
import { isSafeSlug, SPECIES_SLUGS } from '@/game/characters/catalog';
import CriaderoNest from '@/game/level/CriaderoNest.vue';
import DiscoveryPopup from '@/game/level/DiscoveryPopup.vue';
import FoldSection from '@/game/level/FoldSection.vue';
import HintNotes from '@/game/level/HintNotes.vue';
import { isLessonExample } from '@/game/level/lessonText';
import { BRIEFING_MAX_LINES, levelNarration } from '@/game/level/levelText';
import LumoTip from '@/game/level/LumoTip.vue';
import NotebookEditor from '@/game/level/NotebookEditor.vue';
import PredictCard from '@/game/level/PredictCard.vue';
import ResponseTable from '@/game/level/ResponseTable.vue';
import SchemaCards from '@/game/level/SchemaCards.vue';
import TaskNote from '@/game/level/TaskNote.vue';
import { useHints } from '@/game/level/useHints';
import { useLevelPlay } from '@/game/level/useLevelPlay';
import VerdictCard from '@/game/level/VerdictCard.vue';
import VisualizerDrawer from '@/game/level/VisualizerDrawer.vue';
import { sqlClient } from '@/game/sql/client';
import DialogueStack from '@/game/stage/DialogueStack.vue';
import LiveScene from '@/game/stage/LiveScene.vue';
import SceneBubble from '@/game/stage/SceneBubble.vue';
import type { DialogueLine, LevelProps, SpeciesCard } from '@/game/types';
import ChunkyButton from '@/game/ui/ChunkyButton.vue';
import GameIcon from '@/game/ui/GameIcon.vue';
import { setGameChrome } from '@/game/ui/gameChrome';
import { prefersReducedMotion } from '@/game/ui/motion';
import NotebookSpread from '@/game/ui/NotebookSpread.vue';
import { levelUrl, manualUrl, mapUrl } from '@/game/ui/urls';

const props = defineProps<LevelProps>();

function configureChrome(): void {
    setGameChrome({
        title: props.level.title,
        kicker: `${props.level.chapter.title} · ${props.level.position}`,
        backHref: mapUrl,
        backLabel: 'Volver al mapa',
        tagColor: props.level.zone === 'niebla' ? 'mist' : 'paper',
    });
}

configureChrome();
watch(() => props.level.slug, configureChrome);

const play = useLevelPlay(props);
const {
    sql,
    lastRun,
    phase,
    busy,
    feedback,
    practice,
    submitError,
    prediction,
    needsPrediction,
    isPredict,
    solved,
    stars,
    status,
    successLines,
} = play;
const hints = useHints(props);
const {
    unlocked: unlockedHints,
    remaining: hintsLeft,
    confirming: hintConfirming,
    loading: hintLoading,
    error: hintError,
    fresh: freshHint,
} = hints;

const editor = ref<InstanceType<typeof NotebookEditor> | null>(null);
const verdictEl = ref<HTMLElement | null>(null);
const dialogueBox = ref<HTMLElement | null>(null);
const showSteps = ref(false);
/** Below 900 px the pages stack: diary and table cards fold away. */
const compact = useMediaQuery('(max-width: 899px)');
/** Touch screens have no Ctrl + Enter: the shortcut line is hidden. */
const touchOnly = useMediaQuery('(hover: none) and (pointer: coarse)');
const discovered = ref<SpeciesCard[]>([]);
let discoveryTimer: number | undefined;

// ---------- the scene ----------

/** Species living in the visible dataset, in order of appearance. */
const datasetSpecies = computed(() => {
    const seen = new Set<string>();

    for (const row of props.dataset.lookup ?? []) {
        if (SPECIES_SLUGS.includes(row.especie)) {
            seen.add(row.especie);
        }
    }

    return [...seen];
});

/** The level's own dragon first, then others from the dataset (1–2). */
const idleDragons = computed(() => {
    const list: string[] = [];
    const own = props.level.character;

    if (own !== 'lumo' && isSafeSlug(own) && SPECIES_SLUGS.includes(own)) {
        list.push(own);
    }

    for (const slug of datasetSpecies.value) {
        if (list.length >= 2) {
            break;
        }

        if (!list.includes(slug)) {
            list.push(slug);
        }
    }

    return list;
});

const nestEggs = computed(() => {
    const list = [...idleDragons.value];

    for (const slug of datasetSpecies.value) {
        if (!list.includes(slug)) {
            list.push(slug);
        }
    }

    return list.slice(0, 3);
});

// ---------- the diary ----------

/** The diary's opening line: the level's own intro, or a short default. */
const diaryIntro = computed(
    () => props.level.intro ?? levelNarration[props.level.type],
);

/** At most two briefing bubbles: the diary is not a wall of text. */
const briefing = computed(() =>
    props.level.briefing.slice(0, BRIEFING_MAX_LINES),
);

/** Briefing, then the success lines appended when the level is solved. */
const diaryLines = computed(() => [...briefing.value, ...successLines.value]);

/** Teaser of the folded table cards (phone). */
const schemaSummary = computed(() => {
    const tables = props.dataset.tables;
    const names = tables.map((t) => t.name).join(', ');

    return `${tables.length} ${tables.length === 1 ? 'tabla' : 'tablas'}: ${names}`;
});

/** Lines received while the folded diary was closed (phone). */
const unseenLines = ref(0);
/** On a phone the diary starts open: the briefing is part of the game. */
const diaryOpen = ref(true);
const diaryFold = ref<InstanceType<typeof FoldSection> | null>(null);
const dialogue = ref<InstanceType<typeof DialogueStack> | null>(null);
/** Lines already shown once: a remount (diary reopened) shows them at once. */
const seenLines = ref(0);

const diaryTeaser = computed(() => {
    const first = briefing.value[0];

    if (!first) {
        return '';
    }

    const who = first.name ?? characterName(first.speaker);

    return `${who}: ${first.text.replace(/`/g, '')}`;
});

watch(successLines, (lines) => {
    // Phone: a folded diary opens by itself to receive the reaction.
    if (lines.length > 0 && compact.value && diaryFold.value) {
        diaryFold.value.open = true;
    }
});

function onDiaryToggle(open: boolean): void {
    diaryOpen.value = open;

    if (open) {
        unseenLines.value = 0;
    }
}

function onDialogueLine(index: number): void {
    seenLines.value = Math.max(seenLines.value, index + 1);
}

function onDialogueDone(): void {
    seenLines.value = Math.max(seenLines.value, diaryLines.value.length);
}

/** The briefing completes at once when the player gets to work. */
function finishIntro(): void {
    dialogue.value?.finishIntro();
}

function callDragons(): void {
    finishIntro();
    void play.callDragons();
}

// The diary keeps a fixed height and scrolls inside: the task card below
// stays in place while bubbles are added. New lines scroll it to the end,
// unless the player scrolled up to reread.
let dialogueObserver: ResizeObserver | null = null;
let stickToEnd = true;

let lastScrollTop = 0;

/**
 * Only scrolling UP (the player rereads) stops the box from following new
 * bubbles: the steps of a smooth scroll down must not count as "away".
 */
function onDialogueScroll(): void {
    const box = dialogueBox.value;

    if (!box) {
        return;
    }

    if (box.scrollHeight - box.scrollTop - box.clientHeight < 48) {
        stickToEnd = true;
    } else if (box.scrollTop < lastScrollTop - 1) {
        stickToEnd = false;
    }

    lastScrollTop = box.scrollTop;
}

function followDialogue(): void {
    const box = dialogueBox.value;

    if (box && stickToEnd) {
        box.scrollTop = box.scrollHeight;
    }
}

/** The reaction arrived: the diary box scrolls to it (not the page). */
async function onDialogueAppended(): Promise<void> {
    stickToEnd = true;
    await nextTick();
    const box = dialogueBox.value;

    box?.scrollTo({ top: box.scrollHeight, behavior: smoothScroll() });
}

watch(dialogueBox, (box) => {
    dialogueObserver?.disconnect();
    dialogueObserver = null;
    stickToEnd = true;
    lastScrollTop = 0;

    const content = box?.firstElementChild;

    if (content && typeof ResizeObserver !== 'undefined') {
        dialogueObserver = new ResizeObserver(followDialogue);
        dialogueObserver.observe(content);
    }
});

// ---------- phone: the reaction floats over the docked scene ----------

const sceneLine = ref<DialogueLine | null>(null);
let sceneLineTimer: number | undefined;

function hideSceneLine(): void {
    window.clearTimeout(sceneLineTimer);
    sceneLine.value = null;
}

function showSceneLine(line: DialogueLine | null): void {
    hideSceneLine();

    if (!line) {
        return;
    }

    sceneLine.value = line;
    sceneLineTimer = window.setTimeout(
        hideSceneLine,
        prefersReducedMotion() ? 6500 : 5000,
    );
}

// ---------- the query page ----------

/** After trying Lumo's example: no red verdict, a nudge back to the task. */
const PRACTICE_TEXT =
    'Así responde mi ejemplo. Ahora cámbialo para que haga lo que pide tu encargo.';

/** Next level, only once this one is solved (a locked level bounces back). */
const nextSlug = computed(() =>
    solved.value ? (feedback.value?.next ?? props.nav.next) : null,
);
const canVisualize = computed(
    () =>
        props.level.visualize.length > 0 &&
        lastRun.value !== null &&
        lastRun.value.result.ok &&
        lastRun.value.result.columns.length > 0,
);
const callLabel = computed(() => {
    switch (phase.value) {
        case 'running':
            return 'Llamando…';
        case 'checking':
            return 'El refugio revisa…';
        default:
            return '¡Llamar a los dragones!';
    }
});
const hintLabel = computed(() =>
    hintsLeft.value > 0
        ? `Pista · quedan ${hintsLeft.value}`
        : 'Sin más pistas',
);
const lastRows = computed(() =>
    lastRun.value?.result.ok ? lastRun.value.result.rows.length : null,
);
/**
 * The rows of the last call. A failed query only shows its own error panel
 * when no verdict explains it (the server could not be reached).
 */
const showResponse = computed(
    () =>
        lastRun.value !== null &&
        (lastRun.value.result.ok || (!busy.value && feedback.value === null)),
);
/** Phone: once the dragons have been called, the scene docks on top. */
const sceneDocked = computed(() => compact.value && lastRun.value !== null);

function smoothScroll(): ScrollBehavior {
    return prefersReducedMotion() ? 'auto' : 'smooth';
}

function insertIntoEditor(text: string): void {
    editor.value?.insert(text);
}

// ---------- Truco de Lumo ----------

/** Copying the example would replace other work (Ctrl + Z brings it back). */
const tipReplaces = computed(
    () =>
        sql.value.trim() !== '' &&
        !isLessonExample(sql.value, props.level.lesson),
);

/** "Probar en el editor": the example replaces the editor's text. */
function tryExample(example: string): void {
    finishIntro();
    sql.value = example;
    // Phone: the editor is further down the page (CodeMirror focuses
    // without scrolling), so bring it on screen first.
    void nextTick(() => {
        editor.value?.reveal(smoothScroll());
        editor.value?.focus();
    });
}

function askHint(): void {
    hints.ask(solved.value);
}

function clearEditor(): void {
    play.restoreStarter();
    editor.value?.focus();
}

// The verdict is the most important feedback: bring it into view.
watch(feedback, async (response) => {
    if (!response) {
        hideSceneLine();

        return;
    }

    if (compact.value) {
        showSceneLine(
            response.correct
                ? (response.success.at(-1) ?? null)
                : practice.value
                  ? { speaker: 'lumo', mood: 'happy', text: PRACTICE_TEXT }
                  : {
                        speaker: 'lumo',
                        mood: 'worried',
                        text: response.message,
                    },
        );
    }

    await nextTick();
    verdictEl.value?.scrollIntoView({
        block: 'nearest',
        behavior: smoothScroll(),
    });
});

// A new species: the verdict first, then (a moment later) the egg hatches.
watch(feedback, (response) => {
    window.clearTimeout(discoveryTimer);

    if (!response?.correct || response.discovered.length === 0) {
        return;
    }

    const list = response.discovered;
    discoveryTimer = window.setTimeout(
        () => (discovered.value = list),
        prefersReducedMotion() ? 300 : 1200,
    );
});

watch(
    () => props.level.slug,
    () => {
        showSteps.value = false;
        discovered.value = [];
        seenLines.value = 0;
        hideSceneLine();
    },
);

onMounted(() => sqlClient.warmUp());
onBeforeUnmount(() => {
    window.clearTimeout(discoveryTimer);
    window.clearTimeout(sceneLineTimer);
    dialogueObserver?.disconnect();
});
</script>

<template>
    <Head :title="level.title" />

    <div class="lv">
        <h1 class="rf-sr-only">
            {{ level.title }} ({{ level.chapter.title }}, {{ level.position }})
        </h1>

        <!-- The living habitat: the dragons answer the query here. -->
        <div class="lv__scene" :class="{ 'is-docked': sceneDocked }">
            <LiveScene
                :zone="level.zone"
                :lookup="dataset.lookup ?? []"
                :idle-dragons="idleDragons"
            />
            <SceneBubble :line="sceneLine" @close="hideSceneLine" />
            <CriaderoNest
                v-if="level.zone === 'criadero'"
                :key="`nest-${level.slug}`"
                :lookup="dataset.lookup ?? []"
                :eggs="nestEggs"
            />
        </div>

        <div
            :key="level.slug"
            class="lv__book"
            @animationend.self="editor?.remeasure()"
        >
            <NotebookSpread
                left-label="Diario"
                :right-label="
                    level.type === 'debug'
                        ? 'Arregla la consulta'
                        : 'Tu consulta'
                "
            >
                <template #left>
                    <div class="lv__page">
                        <template v-if="!compact">
                            <p class="lv__eyebrow rf-hand">
                                Diario de campo · {{ level.chapter.title }}
                            </p>
                            <p class="rf-narration lv__narration">
                                {{ diaryIntro }}
                            </p>
                        </template>

                        <FoldSection
                            ref="diaryFold"
                            :fold="compact"
                            title="Conversación del diario"
                            :summary="diaryTeaser"
                            icon="manual"
                            default-open
                            :badge="
                                unseenLines > 0
                                    ? `${unseenLines} ${unseenLines === 1 ? 'nuevo' : 'nuevos'}`
                                    : null
                            "
                            @toggle="onDiaryToggle"
                        >
                            <template #default="{ open }">
                                <p
                                    v-if="compact"
                                    class="rf-narration lv__narration lv__narration--fold"
                                >
                                    {{ diaryIntro }}
                                </p>
                                <div
                                    v-if="open"
                                    ref="dialogueBox"
                                    class="lv__dialogue"
                                    tabindex="0"
                                    role="region"
                                    aria-label="Conversación del diario"
                                    @scroll.passive="onDialogueScroll"
                                >
                                    <DialogueStack
                                        ref="dialogue"
                                        :key="`dialogue-${level.slug}`"
                                        :lines="diaryLines"
                                        :portrait-size="compact ? 48 : 60"
                                        :settled="seenLines"
                                        @line="onDialogueLine"
                                        @done="onDialogueDone"
                                        @appended="onDialogueAppended"
                                    />
                                </div>
                            </template>
                        </FoldSection>

                        <LumoTip
                            v-if="level.lesson"
                            :slug="level.slug"
                            :lesson="level.lesson"
                            :replaces="tipReplaces"
                            @try="tryExample"
                        />

                        <TaskNote
                            :task="level.task"
                            :type="level.type"
                            :stars="stars"
                            :new-columns="level.newColumns"
                        />

                        <FoldSection
                            :fold="compact"
                            title="Fichas del refugio"
                            :summary="schemaSummary"
                            icon="table"
                            :badge="
                                level.newColumns.length > 0
                                    ? `${level.newColumns.length} ${level.newColumns.length === 1 ? 'columna nueva' : 'columnas nuevas'}`
                                    : null
                            "
                        >
                            <SchemaCards
                                :tables="dataset.tables"
                                :new-columns="level.newColumns"
                                @insert="insertIntoEditor"
                            />
                        </FoldSection>
                    </div>
                </template>

                <template #right>
                    <div class="lv__page">
                        <header class="lv__qhead">
                            <h2 class="lv__qtitle rf-hand">
                                {{
                                    level.type === 'debug'
                                        ? 'Arregla la consulta'
                                        : 'Tu consulta'
                                }}
                            </h2>
                            <div class="lv__qtools">
                                <ChunkyButton
                                    :href="manualUrl"
                                    variant="paper"
                                    size="sm"
                                    icon="manual"
                                >
                                    Manual
                                </ChunkyButton>
                                <ChunkyButton
                                    variant="paper"
                                    size="sm"
                                    icon="eraser"
                                    :disabled="sql === level.starterSql"
                                    @click="clearEditor"
                                >
                                    {{
                                        level.starterSql
                                            ? 'Restaurar'
                                            : 'Borrar'
                                    }}
                                </ChunkyButton>
                            </div>
                        </header>

                        <PredictCard
                            v-if="isPredict && level.predict"
                            :question="level.predict.question"
                            :locked="prediction"
                            :actual="lastRows"
                            @lock="play.lockPrediction"
                        />

                        <NotebookEditor
                            ref="editor"
                            v-model="sql"
                            :tables="dataset.tables"
                            label="Editor de la consulta"
                            @run="callDragons"
                            @focusin="finishIntro"
                        />

                        <div class="lv__actions">
                            <ChunkyButton
                                size="lg"
                                icon="lantern"
                                class="lv__call"
                                :loading="busy"
                                :disabled="needsPrediction"
                                aria-keyshortcuts="Control+Enter Meta+Enter"
                                @click="callDragons"
                            >
                                {{ callLabel }}
                            </ChunkyButton>
                            <ChunkyButton
                                variant="hint"
                                icon="hint"
                                :disabled="hintsLeft === 0"
                                :loading="hintLoading && !hintConfirming"
                                @click="askHint"
                            >
                                {{ hintLabel }}
                            </ChunkyButton>
                        </div>
                        <p
                            v-if="!touchOnly || needsPrediction"
                            class="lv__shortcut rf-hand"
                        >
                            <span class="lv__keys">
                                Atajo: <kbd class="rf-code">Ctrl</kbd> +
                                <kbd class="rf-code">Enter</kbd>.
                            </span>
                            <template v-if="needsPrediction">
                                Primero fija tu predicción.
                            </template>
                        </p>
                        <!-- Screen readers hear the progress; the eyes get the verdict. -->
                        <p class="rf-sr-only" role="status" aria-live="polite">
                            {{ status }}
                        </p>

                        <HintNotes
                            :hints="unlockedHints"
                            :fresh="freshHint"
                            :confirming="hintConfirming"
                            :loading="hintLoading"
                            :error="hintError"
                            @confirm="hints.reveal"
                            @cancel="hints.cancel"
                        />

                        <p v-if="submitError" role="alert" class="lv__alert">
                            {{ submitError }}
                        </p>

                        <div
                            v-if="feedback"
                            ref="verdictEl"
                            class="lv__verdict"
                        >
                            <p
                                v-if="practice"
                                :key="`practice-${lastRun?.run ?? 0}`"
                                class="lv__practice"
                            >
                                <GameIcon name="hint" :size="26" />
                                <span>
                                    <strong class="lv__practice-title"
                                        >Este es el ejemplo de Lumo.</strong
                                    >
                                    <span class="rf-hand lv__practice-text">
                                        {{ PRACTICE_TEXT }} Probarlo no gasta
                                        intentos.
                                    </span>
                                </span>
                            </p>
                            <VerdictCard
                                v-else
                                :key="`verdict-${lastRun?.run ?? 0}`"
                                :response="feedback"
                                :next="nextSlug"
                            />
                        </div>

                        <ResponseTable
                            v-if="lastRun && showResponse"
                            :result="lastRun.result"
                            :run-key="lastRun.run"
                        >
                            <template #actions>
                                <ChunkyButton
                                    v-if="canVisualize"
                                    variant="secondary"
                                    size="sm"
                                    icon="steps"
                                    aria-haspopup="dialog"
                                    @click="showSteps = true"
                                >
                                    Ver paso a paso
                                </ChunkyButton>
                            </template>
                        </ResponseTable>

                        <div
                            v-if="
                                !feedback &&
                                progress.status === 'solved' &&
                                !busy
                            "
                            class="lv__solved"
                        >
                            <span class="rf-hand"
                                >Este encargo ya está resuelto.</span
                            >
                            <ChunkyButton
                                v-if="nextSlug"
                                :href="levelUrl(nextSlug)"
                                variant="paper"
                                size="sm"
                                icon-right="arrow-right"
                            >
                                Siguiente encargo
                            </ChunkyButton>
                        </div>
                    </div>
                </template>
            </NotebookSpread>
        </div>

        <VisualizerDrawer
            v-if="lastRun"
            :open="showSteps"
            :sql="lastRun.sql"
            :setup-sql="dataset.setupSql"
            :steps="level.visualize"
            :lookup="dataset.lookup ?? []"
            @close="showSteps = false"
        />

        <DiscoveryPopup :species="discovered" />
    </div>
</template>

<style scoped>
.lv {
    display: flex;
    flex-direction: column;
    gap: 1.25rem;
    width: 100%;
    max-width: 1320px;
    margin: 0 auto;
    padding: 0.5rem 1rem 2.5rem;
}

.lv__scene {
    position: relative;
    isolation: isolate;
    height: 250px;
    margin: 0 -1rem;
    border-block: 3px solid var(--ink);
    overflow: hidden;
    box-shadow: 0 10px 24px -14px rgba(20, 10, 45, 0.8);
}

@media (min-width: 1352px) {
    .lv__scene {
        margin: 0;
        border: 3px solid var(--ink);
        border-radius: 22px;
    }
}

.lv__book {
    animation: lv-page-in 560ms cubic-bezier(0.2, 0.9, 0.3, 1) both;
    transform-origin: 0 50%;
}

@keyframes lv-page-in {
    from {
        opacity: 0;
        transform: translateX(36px);
    }
    to {
        opacity: 1;
        transform: none;
    }
}

.lv__page {
    display: flex;
    flex-direction: column;
    gap: 1.1rem;
    min-width: 0;
}

.lv__eyebrow {
    font-size: 1.05rem;
    color: var(--ink-soft);
}

.lv__narration {
    margin-top: -0.6rem;
    font-size: 1rem;
    line-height: 1.5;
}

.lv__narration--fold {
    margin-top: 0;
    font-size: 0.95rem;
}

.lv__qhead {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
}

.lv__qtitle {
    font-size: 1.9rem;
    line-height: 1;
    color: var(--ink);
}

.lv__qtools {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
}

.lv__actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.75rem;
}

.lv__call {
    flex: 1 1 16rem;
}

.lv__shortcut {
    margin-top: -0.5rem;
    font-size: 1rem;
    color: var(--ink-soft);
}

.lv__dialogue {
    max-height: 340px;
    margin: -0.25rem -0.5rem 0;
    /* Room for the bubbles' pop overshoot: never a horizontal scrollbar. */
    padding: 0.25rem 0.5rem 0.5rem;
    overflow-x: hidden;
    overflow-y: auto;
    overscroll-behavior: contain;
    scrollbar-width: thin;
    /* Older bubbles fade out at the top edge. */
    mask-image: linear-gradient(transparent 0, #000 18px);
}

.lv__dialogue:focus-visible {
    outline: 3px solid var(--hint);
    outline-offset: 2px;
    border-radius: 10px;
}

.lv__verdict {
    scroll-margin: 1rem 0 1.25rem;
}

.lv__practice {
    display: flex;
    align-items: flex-start;
    gap: 0.6rem;
    padding: 0.7rem 0.9rem;
    border: 2.5px dashed var(--hint);
    border-radius: 12px;
    background: var(--hint-bg);
    animation: lv-practice-in 260ms ease-out both;
}

.lv__practice-title {
    display: block;
    font-family: var(--font-title);
    font-weight: 600;
    font-size: 1.05rem;
    line-height: 1.25;
}

.lv__practice-text {
    font-size: 1.05rem;
    line-height: 1.35;
    color: var(--ink-soft);
}

@keyframes lv-practice-in {
    from {
        opacity: 0;
        transform: translateY(6px);
    }
    to {
        opacity: 1;
        transform: none;
    }
}

.lv__alert {
    padding: 0.7rem 0.9rem;
    border: 2.5px solid var(--bad);
    border-radius: 12px;
    background: var(--bad-bg);
    font-weight: 700;
}

.lv__solved {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    padding: 0.6rem 0.8rem;
    border: 2px dashed var(--ok);
    border-radius: 12px;
    background: rgba(230, 244, 227, 0.7);
}

.lv__solved .rf-hand {
    font-size: 1.1rem;
}

@media (max-width: 899px) {
    .lv {
        gap: 1rem;
        padding: 0.25rem 0.75rem 2rem;
    }

    .lv__scene {
        height: 160px;
        margin: 0 -0.75rem;
    }

    .lv__qtitle {
        font-size: 1.6rem;
    }

    .lv__call {
        flex-basis: 100%;
    }

    /* Phone: a short window on the newest bubbles (scroll to reread). */
    .lv__dialogue {
        max-height: 232px;
    }

    /* After the first call the scene stays on top while the result is read. */
    .lv__scene.is-docked {
        position: sticky;
        top: 0;
        z-index: 40;
        height: 140px;
    }

    .lv__verdict {
        scroll-margin-top: 156px;
    }
}

@media (hover: none) and (pointer: coarse) {
    .lv__keys {
        display: none;
    }
}

@media (max-width: 479px) {
    .lv__actions > * {
        flex: 1 1 100%;
        min-width: 0;
    }

    .lv__actions :deep(.cb) {
        white-space: normal;
    }
}

@media (prefers-reduced-motion: reduce) {
    .lv__book,
    .lv__practice {
        animation-name: lv-fade;
        animation-duration: 250ms;
    }

    @keyframes lv-fade {
        from {
            opacity: 0;
        }
        to {
            opacity: 1;
        }
    }
}
</style>
