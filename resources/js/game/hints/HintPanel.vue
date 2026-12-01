<script setup lang="ts">
import { router } from '@inertiajs/vue3';
import { Lightbulb } from '@lucide/vue';
import { computed, nextTick, ref, watch } from 'vue';
import { gameBus } from '../events';
import type { HintResponse, LevelProps } from '../types';
import { errorText, postJson } from '../ui/http';
import RichText from '../ui/RichText.vue';
import { hintUrl } from '../ui/urls';

const props = defineProps<{
    slug: string;
    hints: string[];
    hintsTotal: number;
    solved?: boolean;
}>();

const emit = defineEmits<{ revealed: [response: HintResponse] }>();

const unlocked = ref<string[]>([...props.hints]);
const confirming = ref(false);
const loading = ref(false);
const error = ref<string | null>(null);
const list = ref<HTMLOListElement | null>(null);

watch(
    () => [props.slug, props.hints] as const,
    ([, hints]) => {
        unlocked.value = [...hints];
        confirming.value = false;
        error.value = null;
    },
);

const remaining = computed(() => props.hintsTotal - unlocked.value.length);
const firstHint = computed(() => unlocked.value.length === 0);

function ask(): void {
    if (firstHint.value && !props.solved) {
        confirming.value = true;

        return;
    }

    void reveal();
}

async function reveal(): Promise<void> {
    confirming.value = false;
    loading.value = true;
    error.value = null;

    try {
        const response = await postJson<HintResponse>(hintUrl(props.slug));

        if (response.index > unlocked.value.length) {
            // The page was stale (e.g. restored by Back): ask the server for the truth.
            router.reload({ only: ['hints', 'progress'] });
        } else {
            place(response);
        }

        gameBus.emit('hint:shown', {
            index: response.index,
            hint: response.hint,
        });
        emit('revealed', response);
        await nextTick();
        const items = list.value?.querySelectorAll('li');
        items?.[items.length - 1]?.focus();
    } catch (e) {
        error.value = errorText(e);
    } finally {
        loading.value = false;
    }
}
/** Puts the hint at its own index (the server repeats the last one when all are unlocked). */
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
</script>

<template>
    <section
        class="rf-card flex flex-col gap-3 p-4"
        aria-labelledby="hint-panel-title"
    >
        <header class="flex items-center justify-between gap-2">
            <h3
                id="hint-panel-title"
                class="flex items-center gap-2 font-display text-lg font-semibold"
            >
                <Lightbulb class="size-5 text-rf-lantern" aria-hidden="true" />
                Pistas
            </h3>
            <span class="text-xs text-rf-ink-soft">
                {{ unlocked.length }} de {{ hintsTotal }}
            </span>
        </header>

        <ol
            v-if="unlocked.length > 0"
            ref="list"
            class="flex flex-col gap-2"
            aria-live="polite"
        >
            <li
                v-for="(hint, i) in unlocked"
                :key="i"
                tabindex="-1"
                class="rounded-xl bg-rf-lantern-soft px-3 py-2 text-sm"
            >
                <span class="font-semibold">Pista {{ i + 1 }}:</span>
                {{ ' ' }}
                <RichText :text="hint" />
            </li>
        </ol>

        <p v-if="firstHint && !solved" class="text-xs text-rf-ink-soft">
            Las pistas no bloquean nada, pero usar alguna cuesta una estrella
            (la de resolverlo sin ayuda).
        </p>

        <div
            v-if="confirming"
            class="flex flex-col gap-2 rounded-xl border-2 border-dashed border-rf-lantern p-3"
            role="group"
            aria-label="Confirmar pista"
        >
            <p class="text-sm">
                ¿Pedir una pista? Perderás la estrella de «sin pistas».
            </p>
            <div class="flex flex-wrap gap-2">
                <button
                    v-focus
                    type="button"
                    class="rf-btn rf-btn-lantern"
                    @click="reveal"
                >
                    Sí, dame una pista
                </button>
                <button
                    type="button"
                    class="rf-btn rf-btn-ghost"
                    @click="confirming = false"
                >
                    Mejor no
                </button>
            </div>
        </div>

        <button
            v-else-if="remaining > 0"
            type="button"
            class="rf-btn self-start"
            :disabled="loading"
            :aria-busy="loading"
            @click="ask"
        >
            {{
                loading
                    ? 'Buscando pista…'
                    : firstHint
                      ? 'Pedir una pista'
                      : 'Otra pista'
            }}
        </button>
        <p v-else class="text-xs text-rf-ink-soft">
            Ya tienes todas las pistas de este nivel.
        </p>

        <p v-if="error" role="alert" class="text-sm text-rf-ember">
            {{ error }}
        </p>
    </section>
</template>
