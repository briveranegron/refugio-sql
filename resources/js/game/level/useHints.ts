import { router } from '@inertiajs/vue3';
import { computed, ref, watch } from 'vue';
import { gameBus } from '../events';
import type { HintResponse, LevelProps } from '../types';
import { errorText, postJson } from '../ui/http';
import { hintUrl } from '../ui/urls';

/**
 * Hints of the level. The server answers with the hint and its 0-based index;
 * each one is placed at its own index (when every hint is unlocked the server
 * repeats the last one, which must not be appended twice).
 */
export function useHints(props: LevelProps) {
    const unlocked = ref<string[]>([...props.hints]);
    const confirming = ref(false);
    const loading = ref(false);
    const error = ref<string | null>(null);
    /** Index of the hint that just arrived (for its entrance animation). */
    const fresh = ref<number | null>(null);

    watch(
        () => props.level.slug,
        () => {
            unlocked.value = [...props.hints];
            confirming.value = false;
            error.value = null;
            fresh.value = null;
        },
    );

    // A reload ({ only: ['hints'] }) brings the server's truth.
    watch(
        () => props.hints,
        (hints) => {
            if (hints.length !== unlocked.value.length) {
                unlocked.value = [...hints];
            }
        },
    );

    const total = computed(() => props.level.hintsTotal);
    const remaining = computed(() =>
        Math.max(0, total.value - unlocked.value.length),
    );
    const isFirst = computed(() => unlocked.value.length === 0);

    /** First hint (while unsolved) asks for confirmation: it costs a star. */
    function ask(solved: boolean): void {
        if (loading.value || remaining.value === 0) {
            return;
        }

        if (isFirst.value && !solved) {
            confirming.value = true;

            return;
        }

        void reveal();
    }

    function cancel(): void {
        confirming.value = false;
    }

    async function reveal(): Promise<void> {
        confirming.value = false;
        loading.value = true;
        error.value = null;

        try {
            const response = await postJson<HintResponse>(
                hintUrl(props.level.slug),
            );

            if (response.index > unlocked.value.length) {
                // The page was stale (e.g. restored by Back): ask the server.
                router.reload({ only: ['hints', 'progress'] });
            } else {
                place(response);
            }

            fresh.value = response.index;
            gameBus.emit('hint:shown', {
                index: response.index,
                hint: response.hint,
            });
        } catch (e) {
            error.value = errorText(e);
        } finally {
            loading.value = false;
        }
    }

    function place(response: HintResponse): void {
        const next = [...unlocked.value];
        next[response.index] = response.hint;
        unlocked.value = next;

        // Keep the page props, and so the history entry, in step with the server.
        router.replaceProp('hints', next);
        router.replaceProp('progress', (old: unknown) => ({
            ...(old as LevelProps['progress']),
            hintsUsed: response.hintsUsed,
        }));
    }

    return {
        unlocked,
        confirming,
        loading,
        error,
        fresh,
        total,
        remaining,
        isFirst,
        ask,
        cancel,
        reveal,
    };
}
