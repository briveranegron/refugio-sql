import { router } from '@inertiajs/vue3';
import { refDebounced } from '@vueuse/core';
import { computed, onMounted, ref, watch } from 'vue';
import { play } from '../audio/sfx';
import { gameBus } from '../events';
import { saveContinue } from '../map/continueStore';
import { sqlClient } from '../sql/client';
import type {
    LevelProps,
    RunResult,
    SubmitRequest,
    SubmitResponse,
} from '../types';
import { errorText, postJson } from '../ui/http';
import { currentPlayer } from '../ui/playerStore';
import { submitUrl } from '../ui/urls';
import { clearDraft, loadDraft, saveDraft } from './draftStorage';
import { isLessonExample } from './lessonText';
import { describeRun } from './levelText';

export type LastRun = { sql: string; result: RunResult; run: number };

/** 'running' = the worker is answering; 'checking' = waiting for the server. */
export type CallPhase = 'idle' | 'running' | 'checking';

type Settled =
    | { ok: true; response: SubmitResponse }
    | { ok: false; error: unknown };

/**
 * State and the single main action of the level page: "¡Llamar a los
 * dragones!" runs the query in the browser worker (the scene reacts through
 * 'query:result') and, in the same gesture, submits it to the server (the
 * verdict arrives through 'attempt:result').
 */
export function useLevelPlay(props: LevelProps) {
    const sql = ref('');
    const lastRun = ref<LastRun | null>(null);
    const phase = ref<CallPhase>('idle');
    const feedback = ref<SubmitResponse | null>(null);
    const submitError = ref<string | null>(null);
    const prediction = ref<number | null>(null);
    const stars = ref(0);
    const status = ref('');
    /** Success lines received in this visit (appended to the diary). */
    const successLines = ref<SubmitResponse['success']>([]);
    /**
     * The last call ran Lumo's example ("Probar en el editor") and it is not
     * the answer: practice, shown without a red verdict (and the server does
     * not count it as a failed attempt).
     */
    const practice = ref(false);

    let generation = 0;
    let runs = 0;

    const isPredict = computed(() => props.level.type === 'predict');
    const needsPrediction = computed(
        () => isPredict.value && prediction.value === null,
    );
    const busy = computed(() => phase.value !== 'idle');
    const solved = computed(
        () =>
            props.progress.status === 'solved' ||
            feedback.value?.correct === true,
    );

    function reset(): void {
        generation += 1;
        sql.value = loadDraft(props.level.slug) ?? props.level.starterSql;
        lastRun.value = null;
        phase.value = 'idle';
        feedback.value = null;
        practice.value = false;
        submitError.value = null;
        successLines.value = [];
        // The server keeps the first prediction for good: show it locked.
        prediction.value = props.progress.predicted ?? null;
        stars.value = props.progress.stars;
        status.value = '';
    }

    reset();
    watch(() => props.level.slug, reset);
    onMounted(bookmarkThis);
    watch(() => props.level.slug, bookmarkThis);

    const debouncedSql = refDebounced(sql, 400);
    watch(debouncedSql, (value) => saveDraft(props.level.slug, value));

    function restoreStarter(): void {
        clearDraft(props.level.slug);
        sql.value = props.level.starterSql;
    }

    function lockPrediction(value: number): void {
        if (prediction.value === null) {
            prediction.value = value;
        }
    }

    async function callDragons(): Promise<void> {
        const query = sql.value;

        if (busy.value) {
            return;
        }

        if (needsPrediction.value) {
            status.value =
                'Primero escribe y fija tu predicción en la ficha de la pregunta.';

            return;
        }

        if (query.trim() === '') {
            status.value =
                'Escribe una consulta antes de llamar a los dragones.';

            return;
        }

        const gen = generation;
        phase.value = 'running';
        submitError.value = null;
        feedback.value = null;
        practice.value = false;
        status.value = 'Llamando a los dragones…';
        gameBus.emit('query:running', { sql: query });

        const body: SubmitRequest = { sql: query };

        if (isPredict.value) {
            body.predicted = prediction.value;
        }

        // Both start now: the worker answers in a few ms, the server decides.
        const submission: Promise<Settled> = postJson<SubmitResponse>(
            submitUrl(props.level.slug),
            body,
        ).then(
            (response) => ({ ok: true, response }),
            (error: unknown) => ({ ok: false, error }),
        );

        gameBus.emit('attempt:submitting', { sql: query });

        let result: RunResult;

        try {
            result = await sqlClient.run(props.dataset.setupSql, query);
        } catch {
            result = {
                ok: false,
                error: 'No se pudo ejecutar la consulta en el navegador. Inténtalo otra vez.',
                columns: [],
                rows: [],
                truncated: false,
                ms: 0,
            };
        }

        if (gen !== generation) {
            return;
        }

        runs += 1;
        lastRun.value = { sql: query, result, run: runs };
        gameBus.emit('query:result', { sql: query, result });
        status.value = describeRun(result, prediction.value);
        phase.value = 'checking';

        const outcome = await submission;

        if (gen !== generation) {
            return;
        }

        phase.value = 'idle';

        if (!outcome.ok) {
            // A stale verdict next to the error would be misleading.
            submitError.value = errorText(outcome.error);
            status.value = submitError.value;
            gameBus.emit('dialogue:end'); // characters stop "thinking"

            return;
        }

        const response = outcome.response;
        const wasSolved = props.progress.status === 'solved';
        practice.value =
            !response.correct && isLessonExample(query, props.level.lesson);
        feedback.value = response;
        stars.value = Math.max(stars.value, response.stars);
        const previousRank =
            currentPlayer.value?.rank.key ?? props.player.rank.key;

        if (response.correct && response.player.rank.key !== previousRank) {
            // A new keeper rank: a short fanfare over the scene's chime.
            play('fanfare', { volume: 0.9 });
        }

        currentPlayer.value = response.player;
        syncPageProps(response, body.predicted ?? null);

        if (response.correct && !wasSolved) {
            bookmarkNext(response);
        }

        if (response.correct && response.success.length > 0) {
            successLines.value = response.success;
        }

        if (practice.value) {
            // No "wrong answer" reaction for a tried example.
            gameBus.emit('dialogue:end');
            status.value =
                'Así responde el ejemplo de Lumo. Ahora adáptalo a tu encargo.';

            return;
        }

        gameBus.emit('attempt:result', response);
        status.value = response.correct
            ? '¡Correcto! Los dragones responden.'
            : `Todavía no. ${response.message}`;
    }

    /**
     * The cover's "Continuar" points at the level after this one as soon as
     * this one is solved (it no longer waits for a visit to the map).
     */
    function bookmarkNext(response: SubmitResponse): void {
        const next = response.next;
        const chapterPrefix = (slug: string) => slug.split('-')[0];
        const sameChapter =
            next !== null &&
            chapterPrefix(next) === chapterPrefix(props.level.slug);

        saveContinue({
            slug: next,
            title: null,
            chapterTitle: sameChapter ? props.level.chapter.title : null,
            position: sameChapter ? props.level.position + 1 : null,
            solved: response.player.solved,
            total: response.player.totalLevels,
        });
    }

    /** Opening an unsolved level makes it the cover's "Continuar". */
    function bookmarkThis(): void {
        if (props.progress.status === 'solved') {
            return;
        }

        saveContinue({
            slug: props.level.slug,
            title: props.level.title,
            chapterTitle: props.level.chapter.title,
            position: props.level.position,
            solved: props.player.solved,
            total: props.player.totalLevels,
        });
    }

    /**
     * Keeps the page props (and so the browser history entry) in step with the
     * server: going Back to this level must not show an outdated state.
     */
    function syncPageProps(
        response: SubmitResponse,
        predicted: number | null,
    ): void {
        router.replaceProp('player', response.player);
        router.replaceProp('progress', (old: unknown) => {
            const progress = old as LevelProps['progress'];

            return {
                ...progress,
                status: response.correct ? 'solved' : progress.status,
                stars: Math.max(progress.stars, response.stars),
                predicted: progress.predicted ?? predicted,
            };
        });
    }

    return {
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
        callDragons,
        restoreStarter,
        lockPrediction,
    };
}
