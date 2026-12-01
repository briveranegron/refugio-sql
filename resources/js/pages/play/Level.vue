<script setup lang="ts">
import { Head } from '@inertiajs/vue3';
import { Play, RotateCcw, Send } from '@lucide/vue';
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { characterName } from '@/game/characters/catalog';
import SqlEditor from '@/game/editor/SqlEditor.vue';
import { gameBus } from '@/game/events';
import HintPanel from '@/game/hints/HintPanel.vue';
import ResultTable from '@/game/results/ResultTable.vue';
import { sqlClient } from '@/game/sql/client';
import CharacterStage from '@/game/stage/CharacterStage.vue';
import DialogueBox from '@/game/stage/DialogueBox.vue';
import SceneBackdrop from '@/game/stage/SceneBackdrop.vue';
import type { LevelProps } from '@/game/types';
import { zoneFromChapterSlug } from '@/game/ui/labels';
import FeedbackPanel from '@/game/ui/level/FeedbackPanel.vue';
import LevelNav from '@/game/ui/level/LevelNav.vue';
import PredictPrompt from '@/game/ui/level/PredictPrompt.vue';
import SchemaPanel from '@/game/ui/level/SchemaPanel.vue';
import SuccessDialog from '@/game/ui/level/SuccessDialog.vue';
import TaskCard from '@/game/ui/level/TaskCard.vue';
import { useLevelPlay } from '@/game/ui/level/useLevelPlay';
import { prefersReducedMotion } from '@/game/ui/motion';
import RichText from '@/game/ui/RichText.vue';
import ExecutionVisualizer from '@/game/visualizer/ExecutionVisualizer.vue';

const props = defineProps<LevelProps>();

const play = useLevelPlay(props);
const {
    sql,
    lastRun,
    running,
    submitting,
    busy,
    feedback,
    submitError,
    prediction,
    needsPrediction,
    isPredict,
    stars,
    status,
} = play;

const editor = ref<InstanceType<typeof SqlEditor> | null>(null);
const showSuccess = ref(false);
const showVisualizer = ref(true);
let successTimer: number | undefined;

const zone = computed(() => zoneFromChapterSlug(props.level.chapter.slug));
const solved = computed(
    () =>
        props.progress.status === 'solved' || feedback.value?.correct === true,
);
const dialogueLines = computed(() =>
    feedback.value?.correct && feedback.value.success.length > 0
        ? feedback.value.success
        : props.level.briefing,
);
const dialogueKey = computed(
    () =>
        `${props.level.slug}:${feedback.value?.correct ? 'success' : 'briefing'}`,
);
const characterLabel = computed(() => characterName(props.level.character));
// The next level only opens once this one is solved (the server would bounce a
// locked level back to the map without a word).
const nextSlug = computed(() =>
    solved.value ? (feedback.value?.next ?? props.nav.next) : null,
);
const canVisualize = computed(
    () =>
        props.level.visualize.length > 0 &&
        lastRun.value !== null &&
        lastRun.value.result.ok,
);

// Choreography: the character reacts first, then the celebration dialog.
watch(feedback, (response) => {
    window.clearTimeout(successTimer);

    if (response?.correct) {
        successTimer = window.setTimeout(
            () => (showSuccess.value = true),
            prefersReducedMotion() ? 0 : 900,
        );
    }
});

watch(
    () => props.level.slug,
    () => {
        showSuccess.value = false;
        showVisualizer.value = true;
    },
);

onMounted(() => sqlClient.warmUp());
onBeforeUnmount(() => window.clearTimeout(successTimer));

function insertIntoEditor(text: string): void {
    editor.value?.insert(text);
}

// Keyboard activation of the wrapper button. Pointer clicks are handled by
// CharacterStage itself (it emits the poke and stops propagation here).
function poke(): void {
    gameBus.emit('character:poke', { character: props.level.character });
}

// The dialogue box unmounts its own content when it ends: keep focus useful.
function onDialogueDone(): void {
    const active = document.activeElement;

    if (active === null || active === document.body) {
        editor.value?.focus();
    }
}
</script>

<template>
    <Head :title="level.title" />

    <div class="mx-auto flex max-w-7xl flex-col gap-4 px-3 py-4 sm:px-6">
        <LevelNav
            :prev="nav.prev"
            :next="nextSlug"
            label="Navegación entre niveles"
        />

        <!-- Scene: backdrop, character and briefing -->
        <section
            class="relative overflow-hidden rounded-[1.75rem] border-2 border-rf-line bg-rf-surface-2"
            aria-label="Escena"
        >
            <SceneBackdrop :zone="zone">
                <div
                    class="flex flex-col gap-3 p-3 sm:min-h-64 sm:flex-row sm:items-end sm:p-4"
                >
                    <button
                        type="button"
                        class="mx-auto w-32 shrink-0 rounded-3xl sm:mx-0 sm:w-44"
                        :aria-label="`Saludar a ${characterLabel}`"
                        @click="poke"
                    >
                        <CharacterStage
                            :character="level.character"
                            :size="176"
                            fluid
                            listen
                            @click.stop
                        />
                    </button>
                    <div class="min-w-0 flex-1">
                        <DialogueBox
                            :key="dialogueKey"
                            :lines="dialogueLines"
                            @done="onDialogueDone"
                        />
                    </div>
                </div>
            </SceneBackdrop>
        </section>

        <div
            class="grid items-start gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]"
        >
            <div class="flex flex-col gap-4">
                <TaskCard :level="level" :stars="stars" />
                <SchemaPanel
                    :tables="dataset.tables"
                    @insert="insertIntoEditor"
                />
                <HintPanel
                    :slug="level.slug"
                    :hints="hints"
                    :hints-total="level.hintsTotal"
                    :solved="solved"
                />
            </div>

            <div class="flex flex-col gap-4">
                <section
                    class="rf-card flex flex-col gap-3 p-4"
                    aria-labelledby="editor-title"
                >
                    <h2
                        id="editor-title"
                        class="font-display text-lg font-semibold"
                    >
                        {{
                            level.type === 'debug'
                                ? 'Arregla la consulta'
                                : 'Tu consulta'
                        }}
                    </h2>

                    <PredictPrompt
                        v-if="isPredict && level.predict"
                        :key="level.slug"
                        :question="level.predict.question"
                        :locked="prediction"
                        @lock="prediction = $event"
                    />

                    <SqlEditor
                        ref="editor"
                        v-model="sql"
                        :tables="dataset.tables"
                        label="Editor de SQL de la misión"
                        @run="play.run"
                    />

                    <div class="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            class="rf-btn"
                            :disabled="busy || needsPrediction"
                            :aria-busy="running"
                            aria-keyshortcuts="Control+Enter Meta+Enter"
                            @click="play.run"
                        >
                            <Play class="size-4" aria-hidden="true" />
                            {{ running ? 'Ejecutando…' : 'Ejecutar' }}
                        </button>
                        <button
                            type="button"
                            class="rf-btn rf-btn-primary"
                            :disabled="busy || needsPrediction"
                            :aria-busy="submitting"
                            @click="play.submit"
                        >
                            <Send class="size-4" aria-hidden="true" />
                            {{ submitting ? 'Revisando…' : 'Entregar' }}
                        </button>
                        <button
                            v-if="sql !== level.starterSql"
                            type="button"
                            class="rf-btn rf-btn-ghost ml-auto text-sm"
                            @click="play.restoreStarter"
                        >
                            <RotateCcw class="size-4" aria-hidden="true" />
                            {{ level.starterSql ? 'Restaurar' : 'Borrar' }}
                        </button>
                    </div>
                    <p class="text-xs text-rf-ink-soft">
                        <kbd class="rf-code">Ctrl</kbd> +
                        <kbd class="rf-code">Enter</kbd> ejecuta aquí, sin
                        gastar intentos. «Entregar» lo revisa el refugio.
                        <template v-if="needsPrediction">
                            Primero fija tu predicción.
                        </template>
                    </p>
                    <p
                        role="status"
                        aria-live="polite"
                        class="text-sm font-semibold"
                    >
                        {{ status }}
                    </p>
                </section>

                <section
                    v-if="feedback || submitError"
                    class="flex flex-col gap-3"
                    aria-label="Revisión de tu entrega"
                >
                    <p
                        v-if="submitError"
                        role="alert"
                        class="rounded-2xl border-2 border-rf-ember bg-rf-ember-soft p-4 text-sm"
                    >
                        {{ submitError }}
                    </p>
                    <FeedbackPanel v-if="feedback" :response="feedback" />
                </section>

                <section
                    v-if="lastRun"
                    class="rf-card flex flex-col gap-3 p-4"
                    aria-labelledby="result-title"
                >
                    <h2
                        id="result-title"
                        class="font-display text-lg font-semibold"
                    >
                        Resultado
                    </h2>
                    <ResultTable
                        v-if="lastRun.result.ok"
                        :columns="lastRun.result.columns"
                        :rows="lastRun.result.rows"
                        :truncated="lastRun.result.truncated"
                    />
                    <div
                        v-else
                        class="rounded-xl border-2 border-rf-ember bg-rf-ember-soft p-3 text-sm"
                    >
                        <p class="font-semibold">
                            ✗ La consulta no se pudo ejecutar
                        </p>
                        <RichText as="p" :text="lastRun.result.error ?? ''" />
                    </div>
                </section>

                <section
                    v-if="canVisualize && lastRun"
                    class="rf-card flex flex-col gap-3 p-4"
                    aria-labelledby="viz-title"
                >
                    <div class="flex items-center justify-between gap-2">
                        <h2
                            id="viz-title"
                            class="font-display text-lg font-semibold"
                        >
                            Paso a paso
                        </h2>
                        <button
                            type="button"
                            class="rf-btn rf-btn-ghost text-sm"
                            :aria-expanded="showVisualizer"
                            aria-controls="visualizer-body"
                            @click="showVisualizer = !showVisualizer"
                        >
                            {{ showVisualizer ? 'Ocultar' : 'Mostrar' }}
                        </button>
                    </div>
                    <div v-if="showVisualizer" id="visualizer-body">
                        <ExecutionVisualizer
                            :setup-sql="dataset.setupSql"
                            :sql="lastRun.sql"
                            :steps="level.visualize"
                            :client="sqlClient"
                        />
                    </div>
                </section>
            </div>
        </div>

        <LevelNav
            :prev="nav.prev"
            :next="nextSlug"
            label="Navegación entre niveles (abajo)"
        />
    </div>

    <SuccessDialog
        :open="showSuccess"
        :stars="feedback?.stars ?? stars"
        :xp-gained="feedback?.xpGained ?? 0"
        :next="nextSlug"
        @close="showSuccess = false"
    />
</template>
