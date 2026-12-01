<script setup lang="ts">
import { ArrowDown } from '@lucide/vue';
import { usePreferredReducedMotion } from '@vueuse/core';
import { computed, nextTick, reactive, ref, shallowRef, watch } from 'vue';
import { castFromResult } from '../stage/sceneActors';
import type { LookupRow } from '../stage/sceneActors';
import type { SqlClient, SqlValue, VisualStep } from '../types';
import { animateFrame, transitionTo } from './animations';
import type { StageHost } from './animations';
import { buildFrames, MAX_VISIBLE_ROWS } from './frames';
import type { Snapshot } from './frames';
import {
    NULL_NOTE,
    UNAVAILABLE_TITLE,
    unavailableMessage,
    unsupportedMessage,
} from './messages';
import { traceQuery } from './trace';
import type { TraceOutcome, Verdict, VisualizerStatus } from './trace';
import { isCancelled, useStepRunner } from './useStepRunner';
import type { TaskHandle } from './useStepRunner';
import VisualizerControls from './VisualizerControls.vue';
import VisualizerRow from './VisualizerRow.vue';
import VisualizerSql from './VisualizerSql.vue';
import VisualizerStepBar from './VisualizerStepBar.vue';

const props = withDefaults(
    defineProps<{
        setupSql: string;
        sql: string;
        steps: VisualStep[];
        client: SqlClient;
        /** Start playing as soon as the trace is ready. */
        autoplay?: boolean;
        /** Draw its own card (false inside a drawer that already is one). */
        framed?: boolean;
        /** Show the first step (FROM: every row) as soon as it is ready. */
        startOnFirst?: boolean;
        /** Visible dragons, to draw each row's dragon next to it. */
        lookup?: readonly LookupRow[];
    }>(),
    { autoplay: false, framed: true, startOnFirst: false, lookup: () => [] },
);

const emit = defineEmits<{ status: [status: VisualizerStatus] }>();

const HOLD_BETWEEN_STEPS = 1.1;
const INTRO =
    'Pulsa ▶︎ para ver tu consulta en el orden en que la ejecuta la base de datos.';

// ---- Trace ----------------------------------------------------------------

const outcome = shallowRef<TraceOutcome | null>(null);
let request = 0;

watch(
    () => [props.sql, props.setupSql, props.client] as const,
    async ([sql, setupSql, client]) => {
        const id = ++request;
        outcome.value = null;
        let result: TraceOutcome;

        try {
            result = await traceQuery(client, setupSql, sql);
        } catch {
            result = { status: 'unavailable', reason: 'derived_error' };
        }

        if (id === request) {
            outcome.value = result;
        }
    },
    { immediate: true },
);

const status = computed<VisualizerStatus>(
    () => outcome.value?.status ?? 'loading',
);

watch(status, (value) => emit('status', value), { immediate: true });

const message = computed(() => {
    const o = outcome.value;

    if (o?.status === 'unsupported') {
        return unsupportedMessage(o.reason);
    }

    if (o?.status === 'unavailable') {
        return unavailableMessage(o.reason);
    }

    return '';
});

// Keyed by content so a parent passing a fresh array literal does not reset playback.
const stepsKey = computed(() => props.steps.join(','));
const plan = computed(() =>
    outcome.value?.status === 'ready'
        ? buildFrames(
              outcome.value.trace,
              stepsKey.value.split(',') as VisualStep[],
          )
        : null,
);
const frames = computed(() => plan.value?.frames ?? []);
const lastIndex = computed(() => frames.value.length - 1);

// ---- Stage state ----------------------------------------------------------

const speed = ref(1);
const runner = useStepRunner(speed);
const reducedPreference = usePreferredReducedMotion();
const reduced = computed(() => reducedPreference.value === 'reduce');

const display = shallowRef<Snapshot | null>(null);
const position = ref(-1); // last completed frame
const target = ref<number | null>(null); // frame being animated
const playing = ref(false);
const live = reactive<Record<number, Verdict>>({});

const root = ref<HTMLElement | null>(null);
const rowsEl = ref<HTMLElement | null>(null);
const scannerEl = ref<HTMLElement | null>(null);
const cutLineEl = ref<HTMLElement | null>(null);

function clearLive(): void {
    for (const key of Object.keys(live)) {
        delete live[Number(key)];
    }
}

function required(el: HTMLElement | null): HTMLElement {
    if (!el) {
        throw new Error('visualizer stage is not mounted');
    }

    return el;
}

function queryAll(selector: string): HTMLElement[] {
    return root.value
        ? Array.from(root.value.querySelectorAll<HTMLElement>(selector))
        : [];
}

function createHost(task: TaskHandle): StageHost {
    return {
        reduced: reduced.value,
        rows: () => queryAll('.viz-row'),
        cells: () => queryAll('.viz-cell, .viz-head-cell'),
        rowsContainer: () => required(rowsEl.value),
        scanner: () => required(scannerEl.value),
        cutLine: () => required(cutLineEl.value),
        orderArrows: () => queryAll('.viz-order-arrow'),
        async commit(snapshot) {
            task.guard();
            display.value = snapshot;
            clearLive();
            await nextTick();
            task.guard();
        },
        mark(rid, verdict) {
            live[rid] = verdict;
        },
        play: task.play,
    };
}

watch(plan, (value) => {
    runner.cancel();
    playing.value = false;
    target.value = null;
    position.value = -1;
    clearLive();
    display.value = value
        ? value.frames.length > 0
            ? value.initial
            : value.final
        : null;

    if (value && props.autoplay && value.frames.length > 0) {
        void nextTick().then(togglePlay);
    } else if (value && props.startOnFirst && value.frames.length > 0) {
        // No empty table: the first step (all the rows of FROM) right away.
        void nextTick().then(() => startFrame(0).catch(ignoreCancelled));
    }
});

// ---- Playback -------------------------------------------------------------

let current: Promise<void> | null = null;
let looping = false;

const ignoreCancelled = (error: unknown): void => {
    if (!isCancelled(error)) {
        throw error;
    }
};

async function runFrame(index: number): Promise<void> {
    const frame = frames.value[index];
    const scope = root.value;

    if (!frame || !scope) {
        return;
    }

    const task = runner.begin(scope);
    target.value = index;
    await nextTick();
    task.guard();

    const host = createHost(task);

    if (display.value !== frame.before) {
        await transitionTo(host, frame.before);
    }

    await animateFrame(host, frame);

    if (display.value !== frame.after) {
        await host.commit(frame.after);
    }

    position.value = index;
    target.value = null;
    runner.end(task);
}

function startFrame(index: number): Promise<void> {
    const run = runFrame(index);
    current = run;
    const forget = (): void => {
        if (current === run) {
            current = null;
        }
    };
    run.then(forget, forget);

    return run;
}

async function hold(seconds: number): Promise<void> {
    const scope = root.value;

    if (!scope) {
        return;
    }

    const task = runner.begin(scope);
    await task.play((tl) => {
        tl.to({}, { duration: seconds });
    });
    runner.end(task);
}

async function jumpTo(index: number, animate = true): Promise<void> {
    runner.cancel();
    target.value = null;
    clearLive();

    const p = plan.value;

    if (!p) {
        return;
    }

    const snapshot = index < 0 ? p.initial : frames.value[index].after;
    position.value = index;
    const scope = root.value;

    if (!animate || !scope || display.value === snapshot) {
        display.value = snapshot;

        return;
    }

    const task = runner.begin(scope);

    try {
        await transitionTo(createHost(task), snapshot);
        runner.end(task);
    } catch (error) {
        ignoreCancelled(error);
    }
}

async function loop(): Promise<void> {
    if (looping) {
        return;
    }

    looping = true;

    try {
        while (playing.value) {
            if (current) {
                await current;
                continue;
            }

            if (position.value >= lastIndex.value) {
                break;
            }

            await startFrame(position.value + 1);

            if (playing.value && position.value < lastIndex.value) {
                await hold(HOLD_BETWEEN_STEPS);
            }
        }
    } catch (error) {
        ignoreCancelled(error);
    } finally {
        looping = false;

        if (!runner.frozen.value) {
            playing.value = false;
        }
    }
}

function togglePlay(): void {
    if (frames.value.length === 0) {
        return;
    }

    if (playing.value) {
        playing.value = false;
        runner.freeze();

        return;
    }

    playing.value = true;

    if (runner.frozen.value) {
        runner.unfreeze();
    }

    if (looping) {
        return;
    }

    if (current === null && position.value >= lastIndex.value) {
        void jumpTo(-1, false).then(loop);
    } else {
        void loop();
    }
}

function next(): void {
    playing.value = false;

    if (target.value !== null) {
        void jumpTo(target.value, false);

        return;
    }

    if (position.value < lastIndex.value) {
        startFrame(position.value + 1).catch(ignoreCancelled);
    }
}

function prev(): void {
    playing.value = false;
    const to = target.value !== null ? position.value : position.value - 1;
    void jumpTo(Math.max(-1, to));
}

function selectStep(index: number): void {
    playing.value = false;

    if (target.value === null && index === position.value + 1) {
        startFrame(index).catch(ignoreCancelled);

        return;
    }

    void jumpTo(index - 1, false).then(() =>
        startFrame(index).catch(ignoreCancelled),
    );
}

// ---- View model -----------------------------------------------------------

const activeIndex = computed(() => target.value ?? position.value);
const activeFrame = computed(() => frames.value[activeIndex.value] ?? null);
const labels = computed(() => frames.value.map((f) => f.label));
const narration = computed(() =>
    activeFrame.value
        ? activeFrame.value.narration
        : frames.value.length > 0
          ? INTRO
          : '',
);

const visibleRids = computed(
    () => display.value?.rids.slice(0, MAX_VISIBLE_ROWS) ?? [],
);
const hiddenCount = computed(() =>
    Math.max(0, (display.value?.rids.length ?? 0) - MAX_VISIBLE_ROWS),
);
/** Species of the dragon a row is about (by id, nombre or especie). */
function portraitOf(values: SqlValue[]): string | null {
    const columns = display.value?.columns.map((c) => c.label) ?? [];

    if (props.lookup.length === 0 || columns.length === 0) {
        return null;
    }

    return (
        castFromResult(columns, [values], props.lookup).dragons[0]?.slug ?? null
    );
}

const hasPortraits = computed(() => {
    const snapshot = display.value;

    return (
        snapshot !== null &&
        snapshot.rids.some(
            (rid) => portraitOf(snapshot.cells[rid] ?? []) !== null,
        )
    );
});

const gridColumns = computed(() =>
    [
        hasPortraits.value ? '3.6rem' : '2rem',
        ...(display.value?.columns ?? []).map(
            (c) => `calc(${c.width}ch + 1rem)`,
        ),
    ].join(' '),
);

const whereDetail = computed(() =>
    activeFrame.value?.detail.kind === 'where'
        ? activeFrame.value.detail
        : null,
);
const orderTerms = computed(() =>
    activeFrame.value?.detail.kind === 'order'
        ? activeFrame.value.detail.terms
        : [],
);
const showNullNote = computed(
    () =>
        whereDetail.value !== null &&
        whereDetail.value.counts.unknown > 0 &&
        (target.value === null || Object.values(live).includes('unknown')),
);

function rowView(rid: number, index: number) {
    const snapshot = display.value as Snapshot;
    const verdict = live[rid] ?? snapshot.verdicts[rid] ?? null;
    const cut = snapshot.cut;

    return {
        values: snapshot.cells[rid] ?? [],
        portrait: portraitOf(snapshot.cells[rid] ?? []),
        verdict,
        nullKeys:
            verdict === 'unknown'
                ? (whereDetail.value?.nullCells[rid] ?? [])
                : [],
        dimmed: cut !== null && (index < cut.start || index >= cut.end),
        cutAfter:
            cut !== null &&
            index === cut.end - 1 &&
            cut.end < snapshot.rids.length,
        cutBefore: cut !== null && cut.start > 0 && index === cut.start,
    };
}
</script>

<template>
    <section
        ref="root"
        class="flex flex-col gap-3 text-rf-ink"
        :class="
            framed
                ? 'rounded-(--rf-radius) border-[2.5px] border-rf-ink bg-rf-surface p-4 shadow-(--rf-shadow)'
                : ''
        "
        aria-label="Visualizador de ejecución"
    >
        <header class="flex flex-wrap items-baseline justify-between gap-2">
            <h3 class="font-display text-lg font-semibold">
                Así se ejecuta tu consulta
            </h3>
            <p class="font-hand text-base text-rf-ink-soft">
                Orden de ejecución, no de escritura
            </p>
        </header>

        <p
            v-if="status === 'loading'"
            class="rounded-xl bg-rf-surface-2 px-3 py-6 text-center text-sm text-rf-ink-soft"
            aria-busy="true"
        >
            Preparando la visualización…
        </p>

        <div
            v-else-if="status !== 'ready'"
            class="rounded-xl border border-dashed border-rf-line bg-rf-surface-2 px-4 py-5 text-sm"
            role="status"
        >
            <p class="font-semibold">{{ UNAVAILABLE_TITLE }}</p>
            <p class="mt-1 text-rf-ink-soft">{{ message }}</p>
        </div>

        <template v-else-if="display">
            <VisualizerStepBar
                v-if="labels.length > 0"
                :labels="labels"
                :active="activeIndex"
                :done="position"
                @select="selectStep"
            />

            <VisualizerSql :sql="sql" :span="activeFrame?.span ?? null" />

            <div
                v-if="orderTerms.length > 0"
                class="flex flex-wrap gap-2 text-xs"
            >
                <span
                    v-for="(term, i) in orderTerms"
                    :key="i"
                    class="inline-flex items-center gap-1.5 rounded-full bg-rf-sky-soft px-2.5 py-1 font-mono text-rf-ink"
                >
                    {{ term.expression }}
                    <span
                        class="viz-order-arrow inline-flex text-rf-sky"
                        :data-direction="term.direction"
                        :style="{
                            transform: `rotate(${term.direction === 'desc' ? 180 : 0}deg)`,
                        }"
                        aria-hidden="true"
                    >
                        <ArrowDown class="size-3.5" />
                    </span>
                    <span class="font-semibold">{{
                        term.direction === 'desc'
                            ? 'DESC · de mayor a menor'
                            : 'ASC · de menor a mayor'
                    }}</span>
                </span>
            </div>

            <div
                class="overflow-x-auto rounded-xl border-2 border-rf-ink/25 bg-rf-surface-2 p-2"
                :style="{ '--viz-cols': gridColumns }"
            >
                <div
                    class="flex w-max min-w-full flex-col gap-1.5"
                    role="table"
                    :aria-rowcount="display.rids.length"
                    aria-label="Filas en este paso"
                >
                    <div
                        class="grid grid-cols-(--viz-cols) px-0.5 font-mono text-xs font-semibold text-rf-ink-soft"
                        role="row"
                    >
                        <span role="columnheader"
                            ><span class="sr-only">Resultado</span></span
                        >
                        <span
                            v-for="column in display.columns"
                            :key="column.key"
                            class="viz-head-cell truncate px-2"
                            role="columnheader"
                            :data-col="column.key"
                            :data-flip-id="`h:${column.key}`"
                            >{{ column.label }}</span
                        >
                    </div>

                    <div
                        ref="rowsEl"
                        class="relative flex min-h-24 flex-col gap-1.5"
                    >
                        <div
                            ref="scannerEl"
                            class="pointer-events-none invisible absolute inset-x-0 top-0 z-10 rounded-lg border-2 border-rf-lantern bg-rf-lantern/15 opacity-0"
                            aria-hidden="true"
                        />
                        <div
                            ref="cutLineEl"
                            class="pointer-events-none invisible absolute inset-x-0 top-0 z-10 h-0.5 bg-rf-ember opacity-0"
                            aria-hidden="true"
                        >
                            <span
                                class="absolute -top-2.5 right-1 rounded bg-rf-ember px-1.5 font-mono text-[0.65rem] font-bold text-rf-surface"
                                >LIMIT</span
                            >
                        </div>

                        <VisualizerRow
                            v-for="(rid, i) in visibleRids"
                            :key="rid"
                            :rid="rid"
                            :columns="display.columns"
                            v-bind="rowView(rid, i)"
                        />

                        <p
                            v-if="display.rids.length === 0"
                            class="flex min-h-24 items-center justify-center rounded-lg border-2 border-dashed border-rf-line px-4 text-center text-sm text-rf-ink-soft"
                        >
                            {{
                                activeIndex < 0
                                    ? 'Aquí aparecerán las filas.'
                                    : 'Ninguna fila llega a este paso.'
                            }}
                        </p>
                    </div>

                    <p
                        v-if="hiddenCount > 0"
                        class="px-1 text-xs text-rf-ink-soft"
                    >
                        +{{ hiddenCount }} más
                    </p>
                </div>
            </div>

            <p
                v-if="showNullNote"
                class="rounded-xl border-2 border-dashed border-rf-null bg-rf-surface-2 px-3 py-2 text-sm text-rf-ink"
            >
                <span class="font-mono font-bold text-rf-null">?</span>
                {{ NULL_NOTE }}
            </p>

            <p
                class="min-h-10 text-sm text-rf-ink"
                aria-live="polite"
                aria-atomic="true"
            >
                {{ narration }}
            </p>

            <VisualizerControls
                v-if="frames.length > 0"
                :can-prev="activeIndex >= 0"
                :can-next="target !== null || position < lastIndex"
                :playing="playing"
                :speed="speed"
                :current="activeIndex + 1"
                :total="frames.length"
                @prev="prev"
                @next="next"
                @toggle="togglePlay"
                @speed="speed = $event"
            />
        </template>
    </section>
</template>
