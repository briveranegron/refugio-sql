<script setup lang="ts">
// Predict levels: a sticky note with the question and a number field. Once
// fixed (locally, then by the server on the first submission) it stays pinned.
import { ref, watch } from 'vue';
import ChunkyButton from '../ui/ChunkyButton.vue';
import PaperCard from '../ui/PaperCard.vue';
import RichText from '../ui/RichText.vue';
import { parsePrediction, rowsWord } from './levelText';

const props = defineProps<{
    question: string;
    locked: number | null;
    /** Rows of the last run, to say whether the prediction matched. */
    actual: number | null;
}>();
const emit = defineEmits<{ lock: [value: number] }>();

// v-model.number on a number input gives a number ('' while empty).
const draft = ref<number | string | null>(props.locked);
const error = ref<string | null>(null);

watch(
    () => props.locked,
    (value) => {
        draft.value = value;
    },
);

function submit(): void {
    const value = parsePrediction(draft.value);

    if (value === null) {
        error.value = 'Escribe un número entero (0 o más).';

        return;
    }

    error.value = null;
    emit('lock', value);
}
</script>

<template>
    <PaperCard
        variant="note"
        tape="corner"
        tape-color="lilac"
        :tilt="1"
        class="pr"
        aria-label="Tu predicción"
    >
        <form v-if="locked === null" class="pr__form" @submit.prevent="submit">
            <label for="prediction" class="pr__question">
                <RichText :text="question" />
            </label>
            <p class="pr__help rf-hand">
                Responde antes de llamar a los dragones: si aciertas, ganas una
                estrella extra.
            </p>
            <div class="pr__row">
                <input
                    id="prediction"
                    v-model.number="draft"
                    type="number"
                    inputmode="numeric"
                    min="0"
                    step="1"
                    class="pr__input"
                    :aria-invalid="error ? 'true' : undefined"
                    aria-describedby="prediction-error"
                />
                <span class="pr__unit rf-hand">filas</span>
                <ChunkyButton type="submit" size="sm" variant="primary">
                    Fijar predicción
                </ChunkyButton>
            </div>
            <p id="prediction-error" class="pr__error" role="alert">
                {{ error }}
            </p>
        </form>

        <div v-else class="pr__locked">
            <span class="pr__pin" aria-hidden="true" />
            <p>
                <span class="rf-hand pr__label">Mi predicción:</span>
                <strong class="pr__value">{{ rowsWord(locked) }}</strong>
            </p>
            <p
                v-if="actual !== null"
                class="pr__match"
                :class="actual === locked ? 'is-ok' : 'is-off'"
                role="status"
            >
                {{
                    actual === locked
                        ? '¡Acertaste!'
                        : `Salieron ${rowsWord(actual)}.`
                }}
            </p>
            <p v-else class="pr__help rf-hand">
                Ahora llama a los dragones para comprobarlo.
            </p>
        </div>
    </PaperCard>
</template>

<style scoped>
.pr__form {
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
}

.pr__question {
    font-family: var(--font-title);
    font-weight: 600;
    font-size: 1.1rem;
}

.pr__help {
    font-size: 1rem;
    color: var(--ink-soft);
}

.pr__row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
}

.pr__input {
    width: 6rem;
    height: 2.75rem;
    padding: 0 0.6rem;
    border: 2.5px solid var(--ink);
    border-radius: 10px;
    background: #fffdf6;
    font-family: var(--font-code);
    font-size: 1.2rem;
    font-weight: 600;
    color: var(--ink);
}

.pr__unit {
    font-size: 1.1rem;
}

.pr__error {
    min-height: 1.2em;
    font-size: 0.9rem;
    font-weight: 700;
    color: var(--bad);
}

.pr__locked {
    position: relative;
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0.35rem 0.9rem;
    padding-left: 1.4rem;
}

.pr__pin {
    position: absolute;
    top: 0.15rem;
    left: 0;
    width: 14px;
    height: 14px;
    border-radius: 50%;
    background: var(--ember);
    box-shadow:
        0 0 0 2px var(--ink),
        inset -2px -2px 0 rgba(0, 0, 0, 0.2);
}

.pr__label {
    font-size: 1.1rem;
    margin-right: 0.35rem;
}

.pr__value {
    font-family: var(--font-code);
    font-size: 1.15rem;
}

.pr__match {
    font-family: var(--font-title);
    font-weight: 600;
}

.pr__match.is-ok {
    color: var(--ok);
}

.pr__match.is-off {
    color: var(--ink-soft);
}
</style>
