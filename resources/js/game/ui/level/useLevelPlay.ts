import { router } from '@inertiajs/vue3';
import { refDebounced } from '@vueuse/core';
import { computed, ref, watch } from 'vue';
import { gameBus } from '../../events';
import { sqlClient } from '../../sql/client';
import type {
    LevelProps,
    RunResult,
    SubmitRequest,
    SubmitResponse,
} from '../../types';
import { errorText, postJson } from '../http';
import { currentPlayer } from '../playerStore';
import { submitUrl } from '../urls';
import { clearDraft, loadDraft, saveDraft } from './draftStorage';

export type LastRun = { sql: string; result: RunResult };

/** State and actions of the level page: run in the worker, submit to the server. */
export function useLevelPlay(props: LevelProps) {
    const sql = ref('');
    const lastRun = ref<LastRun | null>(null);
    const running = ref(false);
    const submitting = ref(false);
    const feedback = ref<SubmitResponse | null>(null);
    const submitError = ref<string | null>(null);
    const prediction = ref<number | null>(null);
    const stars = ref(0);
    const status = ref('');

    const isPredict = computed(() => props.level.type === 'predict');
    const needsPrediction = computed(
        () => isPredict.value && prediction.value === null,
    );
    const busy = computed(() => running.value || submitting.value);

    function reset(): void {
        sql.value = loadDraft(props.level.slug) ?? props.level.starterSql;
        lastRun.value = null;
        feedback.value = null;
        submitError.value = null;
        // The server keeps the first prediction for good: show it locked.
        prediction.value = props.progress.predicted ?? null;
        stars.value = props.progress.stars;
        status.value = '';
    }

    reset();
    watch(() => props.level.slug, reset);

    const debouncedSql = refDebounced(sql, 400);
    watch(debouncedSql, (value) => saveDraft(props.level.slug, value));

    function restoreStarter(): void {
        clearDraft(props.level.slug);
        sql.value = props.level.starterSql;
    }

    async function run(): Promise<void> {
        const query = sql.value;

        if (busy.value || needsPrediction.value) {
            return;
        }

        if (query.trim() === '') {
            status.value = 'Escribe una consulta antes de ejecutarla.';

            return;
        }

        running.value = true;
        status.value = 'Ejecutando…';
        gameBus.emit('query:running', { sql: query });

        const result = await sqlClient.run(props.dataset.setupSql, query);

        lastRun.value = { sql: query, result };
        running.value = false;
        gameBus.emit('query:result', { sql: query, result });
        status.value = describeRun(result, prediction.value);
    }

    async function submit(): Promise<void> {
        const query = sql.value;

        if (busy.value || needsPrediction.value) {
            return;
        }

        if (query.trim() === '') {
            status.value = 'Escribe una consulta antes de entregarla.';

            return;
        }

        submitting.value = true;
        submitError.value = null;
        status.value = 'Revisando tu respuesta…';
        gameBus.emit('attempt:submitting', { sql: query });

        const body: SubmitRequest = { sql: query };

        if (isPredict.value) {
            body.predicted = prediction.value;
        }

        try {
            const response = await postJson<SubmitResponse>(
                submitUrl(props.level.slug),
                body,
            );
            feedback.value = response;
            stars.value = Math.max(stars.value, response.stars);
            currentPlayer.value = response.player;
            syncPageProps(response, body.predicted ?? null);
            gameBus.emit('attempt:result', response);
            status.value = response.correct
                ? '¡Correcto! Nivel superado.'
                : `Todavía no. ${response.message}`;
        } catch (e) {
            // A stale verdict next to the error would be misleading.
            feedback.value = null;
            submitError.value = errorText(e);
            status.value = submitError.value;
            gameBus.emit('dialogue:end'); // the character stops "thinking"
        } finally {
            submitting.value = false;
        }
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
        run,
        submit,
        restoreStarter,
    };
}

function describeRun(result: RunResult, predicted: number | null): string {
    if (!result.ok) {
        return `La consulta tiene un error. ${result.error ?? ''}`;
    }

    const n = result.rows.length;
    const rows = n === 1 ? '1 fila' : `${n} filas`;
    let text = `Listo: ${rows}${result.truncated ? ' (recortado)' : ''} en ${result.ms} ms.`;

    if (predicted !== null) {
        text +=
            predicted === n
                ? ` ¡Tu predicción (${predicted}) coincide!`
                : ` Predijiste ${predicted}.`;
    }

    return text;
}
