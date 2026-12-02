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
import { carryDiscoveries, takeDiscoveries } from '@/game/level/discoveryQueue';
import FoldSection from '@/game/level/FoldSection.vue';
import HintNotes from '@/game/level/HintNotes.vue';
import { isLessonExample } from '@/game/level/lessonText';
import { BRIEFING_MAX_LINES } from '@/game/level/levelText';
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
import type {
    DialogueLine,
    LevelProps,
    SpeciesCard,
    SubmitResponse,
} from '@/game/types';
import ChunkyButton from '@/game/ui/ChunkyButton.vue';
import GameIcon from '@/game/ui/GameIcon.vue';
import { setGameChrome } from '@/game/ui/gameChrome';
import { prefersReducedMotion } from '@/game/ui/motion';
import NotebookSpread from '@/game/ui/NotebookSpread.vue';
import { levelUrl, mapUrl } from '@/game/ui/urls';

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
/**
 * Desktop with room enough: the level fills the window exactly (scene on
 * top, both pages scroll inside), so the page itself never scrolls and the
 * scene's reaction is always on screen.
 */
const fit = useMediaQuery('(min-width: 900px) and (min-height: 600px)');
/** Touch screens have no Ctrl + Enter: the shortcut line is hidden. */
const touchOnly = useMediaQuery('(hover: none) and (pointer: coarse)');
const discovered = ref<SpeciesCard[]>([]);
/** Species found by the last answer, waiting for the celebration to end. */
let pendingDiscovery: SpeciesCard[] = [];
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

/** The tables this level is about; the other cards fold away. */
const focusTables = computed(() => {
    const names = props.dataset.tables.map((t) => t.name);
    const focus = (props.dataset.focusTables ?? []).filter((name) =>
        names.includes(name),
    );

    return focus.length > 0 ? focus : names;
});

/**
 * Two lines in a row of the same character become one bubble (one portrait,
 * one name): the diary reads as a conversation, not a list.
 */
function mergeSpeakers(lines: readonly DialogueLine[]): DialogueLine[] {
    const merged: DialogueLine[] = [];

    for (const line of lines) {
        const last = merged.at(-1);

        if (last && last.speaker === line.speaker && last.name === line.name) {
            merged[merged.length - 1] = {
                ...last,
                mood: line.mood,
                text: `${last.text} ${line.text}`,
            };
        } else {
            merged.push(line);
        }
    }

    return merged;
}

/** At most two briefing bubbles: the diary is not a wall of text. */
const briefing = computed(() =>
    mergeSpeakers(props.level.briefing.slice(0, BRIEFING_MAX_LINES)),
);

/** Briefing, then the success line appended when the level is solved. */
const diaryLines = computed(() => [
    ...briefing.value,
    ...mergeSpeakers(successLines.value),
]);

/** Teaser of the folded table cards (phone). */
const schemaSummary = computed(() => {
    const others = props.dataset.tables.length - focusTables.value.length;

    return (
        focusTables.value.join(', ') +
        (others > 0 ? ` (+${others} ${others === 1 ? 'otra' : 'otras'})` : '')
    );
});

const dialogue = ref<InstanceType<typeof DialogueStack> | null>(null);
/** Lines already shown once: a remount shows them at once. */
const seenLines = ref(0);
/**
 * The diary shows only its newest bubble ("Ver conversación" opens the
 * whole talk): always on the phone, so the task and the editor fit on the
 * first screen, and on every screen once the level is solved, so the
 * reaction does not push the briefing out of sight.
 */
const diaryExpanded = ref(false);
const diaryFolds = computed(
    () =>
        diaryLines.value.length > 1 &&
        (compact.value || successLines.value.length > 0),
);
const diaryCollapsed = computed(() => diaryFolds.value && !diaryExpanded.value);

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
    // A pending "¿Pedir una pista?" is moot once the dragons are called.
    hints.cancel();
    void play.callDragons();
}

/** Ctrl + Enter anywhere on the page (the editor handles its own). */
function onPageKeydown(event: KeyboardEvent): void {
    if (
        event.defaultPrevented ||
        event.key !== 'Enter' ||
        !(event.ctrlKey || event.metaKey) ||
        showSteps.value ||
        discovered.value.length > 0
    ) {
        return;
    }

    event.preventDefault();
    callDragons();
}

/** Predict levels: once fixed, the player goes straight back to the query. */
function lockPrediction(value: number): void {
    play.lockPrediction(value);
    void nextTick(() => editor.value?.focus());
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
/**
 * Without the fitted layout (phone, short windows): once the dragons have
 * been called, the scene docks on top while the result is read.
 */
const sceneDocked = computed(() => !fit.value && lastRun.value !== null);

/** The last level of the game, just solved: the mist lifts for good. */
const finale = computed(
    () =>
        feedback.value?.correct === true &&
        feedback.value.next === null &&
        props.nav.next === null,
);

/** Debug levels: a short title, so the tip's line beside it is not cut. */
const queryTitle = computed(() =>
    props.level.type === 'debug' ? 'Arréglala' : 'Tu consulta',
);

// ---------- fitted desktop: one scroll per page, never two ----------

const queryPage = ref<HTMLElement | null>(null);
/**
 * The query page cannot fit its verdict and a useful table (a long
 * explanation on a short window): the table then shows whole and the page
 * scrolls instead, so there is never a scroll inside a scroll.
 */
const queryTight = ref(false);
let tightObserver: ResizeObserver | null = null;
let tightFrame = 0;

/** Shorter than this, the table's own scroll is useless (≈ 2 rows). */
const MIN_TABLE_PX = 90;

function checkTight(): void {
    cancelAnimationFrame(tightFrame);
    tightFrame = requestAnimationFrame(() => {
        const page = queryPage.value;
        const paper = page?.parentElement;

        if (!fit.value || !page || !paper) {
            queryTight.value = false;

            return;
        }

        // Measure the flexible layout first (the table shrinking to fit).
        page.classList.remove('is-tight');
        const table = page.querySelector<HTMLElement>('.rt__scroll');
        const overflows = paper.scrollHeight > paper.clientHeight + 1;
        const squeezed =
            table !== null &&
            table.clientHeight < MIN_TABLE_PX &&
            table.scrollHeight > table.clientHeight + 1;

        queryTight.value = overflows || squeezed;
        page.classList.toggle('is-tight', queryTight.value);
    });
}

watch(
    [queryPage, fit],
    ([page]) => {
        tightObserver?.disconnect();
        tightObserver = null;

        if (page && typeof ResizeObserver !== 'undefined') {
            tightObserver = new ResizeObserver(checkTight);
            // The page's children change size (verdict, hints, table);
            // the paper changes with the window.
            Array.from(page.children).forEach((child) =>
                tightObserver?.observe(child),
            );

            if (page.parentElement) {
                tightObserver.observe(page.parentElement);
            }
        }

        checkTight();
    },
    { flush: 'post' },
);

// New children (verdict, hint notes) are observed too.
watch([feedback, () => unlockedHints.value.length, lastRun], () =>
    nextTick(() => {
        const page = queryPage.value;

        if (page && tightObserver) {
            Array.from(page.children).forEach((child) =>
                tightObserver?.observe(child),
            );
        }

        checkTight();
    }),
);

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

/** Short line Lumo says over the docked scene after a wrong answer. */
function sceneMessage(response: SubmitResponse): string {
    if (response.error) {
        return '¡Uy! Los dragones no entendieron.';
    }

    return response.message.length <= 40
        ? response.message
        : 'Todavía no: mira la nota de abajo.';
}

// The verdict is the most important feedback: bring it into view.
watch(feedback, async (response) => {
    if (!response) {
        hideSceneLine();

        return;
    }

    hints.cancel();

    if (compact.value) {
        showSceneLine(
            response.correct
                ? (response.success.at(-1) ?? null)
                : practice.value
                  ? { speaker: 'lumo', mood: 'happy', text: PRACTICE_TEXT }
                  : {
                        speaker: 'lumo',
                        mood: 'worried',
                        text: sceneMessage(response),
                    },
        );
    }

    await nextTick();

    // Fitted desktop: only the query page scrolls (if at all), the window
    // never moves, so the scene's reaction stays on screen.
    verdictEl.value?.scrollIntoView({
        block: 'nearest',
        behavior: smoothScroll(),
    });
});

function revealDiscovery(delay: number): void {
    window.clearTimeout(discoveryTimer);
    discoveryTimer = window.setTimeout(() => {
        const list = pendingDiscovery;
        pendingDiscovery = [];

        if (list.length > 0) {
            discovered.value = list;
        }
    }, delay);
}

/** Seconds between the verdict and the egg: the dragons jump first. */
const DISCOVERY_DELAY_MS = 1500;

/**
 * A new species: a short celebration first (dragons jumping, the verdict's
 * stars), then the egg hatches, whether or not the diary is still typing.
 * The player may already be on the next level: the popup then opens there.
 */
watch(feedback, (response) => {
    // A later answer (sent again in a hurry) never cancels a popup on its way.
    if (!response?.correct || response.discovered.length === 0) {
        return;
    }

    const known = new Set(pendingDiscovery.map((species) => species.slug));
    pendingDiscovery = [
        ...pendingDiscovery,
        ...response.discovered.filter((species) => !known.has(species.slug)),
    ];
    revealDiscovery(prefersReducedMotion() ? 400 : DISCOVERY_DELAY_MS);
});

/** A popup still waiting goes with the player to the next level. */
function carryPending(): void {
    window.clearTimeout(discoveryTimer);

    if (pendingDiscovery.length > 0) {
        carryDiscoveries(pendingDiscovery);
        pendingDiscovery = [];
    }
}

/** Species found on the level before, whose popup did not open there. */
function announceCarried(): void {
    const carried = takeDiscoveries();

    if (carried.length > 0) {
        pendingDiscovery = carried;
        revealDiscovery(prefersReducedMotion() ? 200 : 700);
    }
}

watch(
    () => props.level.slug,
    () => {
        showSteps.value = false;
        discovered.value = [];
        carryPending();
        seenLines.value = 0;
        diaryExpanded.value = false;
        hideSceneLine();
        announceCarried();
    },
);

onMounted(() => {
    sqlClient.warmUp();
    window.addEventListener('keydown', onPageKeydown);
    announceCarried();
});
onBeforeUnmount(() => {
    window.removeEventListener('keydown', onPageKeydown);
    carryPending();
    window.clearTimeout(sceneLineTimer);
    dialogueObserver?.disconnect();
    tightObserver?.disconnect();
    cancelAnimationFrame(tightFrame);
});
</script>

<template>
    <Head :title="level.title" />

    <div class="lv" :class="{ 'lv--fit': fit }">
        <h1 class="rf-sr-only">
            {{ level.title }} ({{ level.chapter.title }}, {{ level.position }})
        </h1>

        <!-- The living habitat: the dragons answer the query here. -->
        <div class="lv__scene" :class="{ 'is-docked': sceneDocked }">
            <LiveScene
                :zone="level.zone"
                :lookup="dataset.lookup ?? []"
                :idle-dragons="idleDragons"
                :finale="finale"
            />
            <SceneBubble :line="sceneLine" @close="hideSceneLine" />
            <!-- The level's opening line, as a storybook caption on the scene. -->
            <Transition name="lv-caption">
                <p
                    v-if="level.intro && !lastRun"
                    :key="`caption-${level.slug}`"
                    class="lv__caption rf-hand"
                >
                    {{ level.intro }}
                </p>
            </Transition>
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
                dense
                left-label="Diario"
                :right-label="
                    level.type === 'debug'
                        ? 'Arregla la consulta'
                        : 'Tu consulta'
                "
            >
                <template #left>
                    <div class="lv__page lv__page--diary">
                        <div class="lv__diary">
                            <div
                                ref="dialogueBox"
                                class="lv__dialogue"
                                :class="{ 'is-collapsed': diaryCollapsed }"
                                tabindex="0"
                                role="region"
                                aria-label="Conversación del diario"
                                @scroll.passive="onDialogueScroll"
                            >
                                <DialogueStack
                                    ref="dialogue"
                                    :key="`dialogue-${level.slug}`"
                                    :lines="diaryLines"
                                    :portrait-size="compact ? 44 : 50"
                                    :settled="seenLines"
                                    @line="onDialogueLine"
                                    @done="onDialogueDone"
                                    @appended="onDialogueAppended"
                                />
                            </div>
                            <button
                                v-if="diaryFolds"
                                type="button"
                                class="lv__talk rf-hand"
                                :aria-expanded="diaryExpanded"
                                @click="diaryExpanded = !diaryExpanded"
                            >
                                {{
                                    diaryExpanded
                                        ? 'Ver solo lo último'
                                        : `Ver conversación (${diaryLines.length})`
                                }}
                            </button>
                        </div>

                        <TaskNote
                            :task="level.task"
                            :type="level.type"
                            :new-columns="level.newColumns"
                            @insert="insertIntoEditor"
                        />

                        <SchemaCards
                            v-if="!compact"
                            :tables="dataset.tables"
                            :focus="focusTables"
                            @insert="insertIntoEditor"
                        />
                    </div>
                </template>

                <template #right>
                    <div ref="queryPage" class="lv__page lv__page--query">
                        <header class="lv__qhead">
                            <h2 class="lv__qtitle rf-hand">
                                {{ queryTitle }}
                            </h2>
                            <!-- One line in the header; it opens over the page. -->
                            <LumoTip
                                v-if="level.lesson"
                                class="lv__tip"
                                :slug="level.slug"
                                :lesson="level.lesson"
                                :replaces="tipReplaces"
                                @try="tryExample"
                            />
                            <div class="lv__qtools">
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
                            @lock="lockPrediction"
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
                            v-if="
                                needsPrediction ||
                                (!touchOnly && !(fit && lastRun))
                            "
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
                        <!-- Phone: the table cards fold right under the editor. -->
                        <FoldSection
                            v-if="compact"
                            :fold="true"
                            title="Fichas del refugio"
                            :summary="schemaSummary"
                            icon="table"
                        >
                            <SchemaCards
                                :tables="dataset.tables"
                                :focus="focusTables"
                                bare
                                @insert="insertIntoEditor"
                            />
                        </FoldSection>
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
                                :finale="finale"
                            />
                        </div>

                        <ResponseTable
                            :result="
                                lastRun && showResponse ? lastRun.result : null
                            "
                            :run-key="lastRun?.run ?? 0"
                            :empty-text="
                                lastRun
                                    ? 'Esta vez no acudió nadie.'
                                    : 'Llama a los dragones para ver quién responde.'
                            "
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
    gap: 0.9rem;
    width: 100%;
    max-width: 1320px;
    margin: 0 auto;
    padding: 0.5rem 1rem 2.5rem;
}

.lv__scene {
    position: relative;
    isolation: isolate;
    /* Shorter than before: the notebook below fits a 860 px tall screen. */
    height: 204px;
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
    gap: 0.75rem;
    min-width: 0;
    font-size: 0.9375rem;
}

/* Less air on the level's cards: they read at a glance. */
.lv__page :deep(.pc--padded) {
    padding: 0.7rem 0.85rem 0.75rem;
}

.lv__page :deep(.pc--padded.pc--taped) {
    padding-top: 0.95rem;
}

.lv__page :deep(.pc__header) {
    margin-bottom: 0.35rem;
}

/* The level's opening line: a storybook caption on the scene, until the
   dragons are called. */
.lv__caption {
    position: absolute;
    top: 10px;
    left: 50%;
    /* Over every layer of the scene (Lumo flies at z 20, effects at 30). */
    z-index: 40;
    max-width: min(34rem, calc(100% - 24px));
    padding: 0.1rem 0.8rem 0.2rem;
    overflow: hidden;
    border: 2px solid var(--ink);
    border-radius: 8px;
    background: rgba(251, 244, 228, 0.92);
    box-shadow: 0 3px 0 rgba(43, 37, 64, 0.55);
    font-size: 1.05rem;
    line-height: 1.25;
    color: var(--ink);
    white-space: nowrap;
    text-overflow: ellipsis;
    pointer-events: none;
    transform: translateX(-50%) rotate(-0.8deg);
}

.lv-caption-enter-active,
.lv-caption-leave-active {
    transition: opacity 260ms ease-out;
}

.lv-caption-enter-from,
.lv-caption-leave-to {
    opacity: 0;
}

.lv__diary {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
}

/* Phone: only the newest bubble shows ("Ver conversación" opens the rest). */
.lv__dialogue.is-collapsed {
    max-height: none;
    overflow: visible;
    mask-image: none;
}

.lv__dialogue.is-collapsed :deep(.dialogue-stack__row:not(:last-child)) {
    display: none;
}

/* One bubble at a time: a tap on it already completes or advances it. */
.lv__dialogue.is-collapsed :deep(.dialogue-stack__skip) {
    display: none;
}

.lv__talk {
    align-self: flex-start;
    padding: 0 0.4rem;
    border-radius: 6px;
    font-size: 1rem;
    color: var(--ink-soft);
    text-decoration: underline;
    text-underline-offset: 3px;
}

.lv__talk:focus-visible {
    outline: 3px solid var(--hint);
}

.lv__qhead {
    position: relative;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
}

/* The tip's note floats under the whole header (full page width). */
.lv__qhead .lv__tip {
    flex: 1 1 7rem;
    min-width: 0;
    position: static;
}

@media (max-width: 560px) {
    .lv__qhead .lv__tip {
        order: 3;
        flex-basis: 100%;
    }
}

.lv__qtitle {
    font-size: 1.6rem;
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
    margin-top: -0.4rem;
    font-size: 0.95rem;
    color: var(--ink-soft);
}

.lv__dialogue {
    max-height: 236px;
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

/* Without the fitted layout (short windows, phones): after the first call
   the scene stays on top while the result is read. */
.lv__scene.is-docked {
    position: sticky;
    top: 0;
    z-index: 40;
    height: 150px;
}

.lv:not(.lv--fit) .lv__verdict {
    scroll-margin-top: 166px;
}

/* ---------- fitted desktop: the level fills the window exactly ---------- */

:global(.gl:has(.lv--fit)) {
    height: 100dvh;
}

:global(.gl:has(.lv--fit) > .gl__main) {
    display: flex;
    flex-direction: column;
    min-height: 0;
}

.lv--fit {
    flex: 1 1 auto;
    min-height: 0;
    gap: 0.75rem;
    padding-bottom: 0.75rem;
}

.lv--fit .lv__scene {
    flex: none;
}

.lv--fit .lv__page {
    gap: 0.6rem;
}

.lv--fit .lv__book {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    min-height: 0;
}

.lv--fit .lv__book :deep(.nb) {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    min-height: 0;
}

.lv--fit .lv__book :deep(.nb__pages) {
    flex: 1 1 auto;
    min-height: 0;
    grid-template-rows: minmax(0, 1fr);
}

/*
 * Each page is a column exactly as tall as its paper. Only one box scrolls
 * on each: the conversation on the left, the result table on the right.
 * The task, the table cards, the editor and the verdict always show whole.
 * (A page only scrolls as a last resort, when even those do not fit.)
 */
.lv--fit .lv__book :deep(.nb__page) {
    overflow-y: auto;
    overscroll-behavior: contain;
    scrollbar-width: thin;
}

.lv--fit .lv__page {
    height: 100%;
}

.lv--fit .lv__page > * {
    flex-shrink: 0;
}

/* Left: the conversation takes what the task and the cards leave. */
.lv--fit .lv__page--diary > .lv__diary {
    flex: 0 1 auto;
    min-height: 5.5rem;
}

.lv--fit .lv__dialogue {
    flex: 0 1 auto;
    min-height: 0;
    max-height: none;
}

/* Right: the result fills the rest of the page; its rows scroll inside. */
.lv--fit .lv__page--query > :deep(.rt) {
    flex: 1 1 0;
    min-height: 4.5rem;
}

.lv--fit .lv__page--query :deep(.rt__frame) {
    display: flex;
    flex: 0 1 auto;
    flex-direction: column;
    min-height: 0;
}

.lv--fit .lv__page--query :deep(.rt__scroll) {
    flex: 0 1 auto;
    min-height: 0;
    max-height: none;
}

/* Not enough room for the verdict and the table (checkTight): the table
   shows whole and the page scrolls, never both. */
.lv--fit .lv__page--query.is-tight {
    height: auto;
}

.lv--fit .lv__page--query.is-tight > :deep(.rt) {
    flex: none;
}

.lv--fit .lv__page--query.is-tight :deep(.rt__frame),
.lv--fit .lv__page--query.is-tight :deep(.rt__scroll) {
    flex: none;
    max-height: none;
}

/* Before the first call: a ghost table waits where the rows will be. */
.lv--fit .lv__page--query :deep(.rt__waiting) {
    flex: 1 1 auto;
    min-height: 0;
    align-items: flex-start;
    justify-content: center;
    padding-top: 2.6rem;
    background-color: rgba(255, 253, 246, 0.6);
    background-image:
        linear-gradient(rgba(43, 37, 64, 0.1), rgba(43, 37, 64, 0.1)),
        repeating-linear-gradient(
            transparent 0 calc(2.1rem - 1.5px),
            rgba(43, 37, 64, 0.1) calc(2.1rem - 1.5px) 2.1rem
        );
    background-size:
        100% 1.9rem,
        100% 100%;
    background-position:
        0 0,
        0 1.9rem;
    background-repeat: no-repeat;
}

@media (min-width: 900px) and (max-height: 899px) {
    .lv--fit .lv__scene {
        height: 180px;
    }

    .lv--fit :deep(.ne .cm-editor) {
        min-height: 5.4rem;
    }
}

@media (max-width: 899px) {
    .lv {
        gap: 0.75rem;
        padding: 0.25rem 0.75rem 2rem;
    }

    /* Short before the first call: the task, the editor and the big
       button fit the first screen of a phone. */
    .lv__scene {
        height: 120px;
        margin: 0 -0.75rem;
    }

    .lv__page {
        gap: 0.65rem;
    }

    /* Three ruled lines: the editor fits the first screen under the task. */
    .lv :deep(.ne .cm-editor) {
        min-height: 5.2rem;
    }

    .lv__qtitle {
        font-size: 1.4rem;
    }

    .lv__call {
        flex-basis: 100%;
    }

    /* Phone: a short window on the newest bubbles (scroll to reread). */
    .lv__dialogue {
        max-height: 216px;
    }

    .lv__scene.is-docked {
        height: 140px;
    }

    .lv:not(.lv--fit) .lv__verdict {
        scroll-margin-top: 156px;
    }

    .lv__caption {
        top: 8px;
        font-size: 0.98rem;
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

    /* The big button stays on one line (one row less above the fold). */
    .lv__actions .lv__call {
        white-space: nowrap;
        font-size: 1.12rem;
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
