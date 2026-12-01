<script setup lang="ts">
import { ref } from 'vue';
import RichText from '../RichText.vue';

const props = defineProps<{ question: string; locked: number | null }>();
const emit = defineEmits<{ lock: [value: number] }>();

const draft = ref<string>(props.locked === null ? '' : String(props.locked));
const error = ref<string | null>(null);

function submit(): void {
    const value = Number(draft.value);

    if (draft.value.trim() === '' || !Number.isInteger(value) || value < 0) {
        error.value = 'Escribe un número entero (0 o más).';

        return;
    }

    error.value = null;
    emit('lock', value);
}
</script>

<template>
    <div
        class="flex flex-col gap-2 rounded-2xl border-2 border-dashed border-rf-plum/60 bg-rf-surface p-3"
    >
        <template v-if="locked === null">
            <form class="flex flex-col gap-2" @submit.prevent="submit">
                <label for="prediction" class="text-sm font-semibold">
                    <RichText :text="question" />
                </label>
                <p class="text-xs text-rf-ink-soft">
                    Responde antes de ejecutar: si aciertas, ganas una estrella
                    extra.
                </p>
                <div class="flex flex-wrap items-center gap-2">
                    <input
                        id="prediction"
                        v-model="draft"
                        type="number"
                        inputmode="numeric"
                        min="0"
                        step="1"
                        class="h-11 w-28 rounded-xl border-2 border-rf-ink bg-rf-bg px-3 font-mono text-lg"
                        :aria-invalid="error ? 'true' : undefined"
                        aria-describedby="prediction-error"
                    />
                    <button type="submit" class="rf-btn rf-btn-lantern">
                        Fijar predicción
                    </button>
                </div>
                <p
                    id="prediction-error"
                    class="text-sm text-rf-ember"
                    role="alert"
                >
                    {{ error }}
                </p>
            </form>
        </template>
        <p v-else class="text-sm">
            Tu predicción:
            <strong class="font-mono text-base">{{ locked }}</strong>
            {{ locked === 1 ? 'fila' : 'filas' }}. ¡Ahora compruébalo!
        </p>
    </div>
</template>
