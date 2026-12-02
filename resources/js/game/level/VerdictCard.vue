<script setup lang="ts">
// The refuge's verdict on a submission: green with a drawn check, or red with
// a cross and the explanation (message, friendly error, misconception and the
// row diff with the real counters). When correct: stars filling one by one,
// "+XP" rising and the big "Siguiente encargo" button.
import { computed } from 'vue';
import { play } from '../audio/sfx';
import {
    columnsHeadline,
    describeDiff,
    diffHeadline,
} from '../results/diffSummary';
import type { SubmitResponse } from '../types';
import ChunkyButton from '../ui/ChunkyButton.vue';
import RichText from '../ui/RichText.vue';
import StarMeter from '../ui/StarMeter.vue';
import { levelUrl, mapUrl } from '../ui/urls';

const props = withDefaults(
    defineProps<{
        response: SubmitResponse;
        /** Next level, only when it is unlocked. */
        next: string | null;
        /** The last level of the game, solved: the valley is safe. */
        finale?: boolean;
    }>(),
    { finale: false },
);

/**
 * One title and one explanation: a query that fails to run is explained by
 * the friendly error alone (the generic "No pudimos entender…" would repeat
 * it), and a correct answer needs no "¡Correcto!" under its title.
 */
const title = computed(() => {
    if (props.response.correct) {
        return props.finale
            ? '¡La niebla se fue! El refugio está a salvo'
            : '¡Los dragones responden! Consulta correcta';
    }

    return props.response.error
        ? 'Los dragones no entienden la consulta'
        : 'Todavía no';
});
/** The verdict stays short: a few of the extra rows, then "y N más". */
const EXTRA_SHOWN = 3;

const extraRows = computed(() =>
    (props.response.diff?.extra ?? []).slice(0, EXTRA_SHOWN),
);
const extraHidden = computed(() => {
    const diff = props.response.diff;

    if (!diff) {
        return 0;
    }

    return Math.max(
        0,
        (diff.extraCount ?? diff.extra.length) - extraRows.value.length,
    );
});

/** Sentences about the rows (the columns one goes in the headline). */
const rowLines = computed(() =>
    props.response.diff
        ? describeDiff(props.response.diff, { skipColumns: true })
        : [],
);

/** The diff's own headline: the columns, or "unas faltan y otras sobran". */
const diffTitle = computed(() => {
    const diff = props.response.diff;

    return diff ? (columnsHeadline(diff) ?? diffHeadline(diff)) : null;
});

/**
 * A single row sentence with nothing else to show ("Te faltan 13 filas.")
 * is precise enough to replace the server's generic message: one line, not
 * two that say the same thing.
 */
const rowsAsHeadline = computed(
    () =>
        diffTitle.value === null &&
        rowLines.value.length === 1 &&
        extraRows.value.length === 0,
);

const explanation = computed(() => {
    if (props.response.correct) {
        return null;
    }

    if (props.response.error) {
        return props.response.error;
    }

    if (rowsAsHeadline.value) {
        return rowLines.value[0] ?? props.response.message;
    }

    return diffTitle.value ?? props.response.message;
});

const diffLines = computed(() => (rowsAsHeadline.value ? [] : rowLines.value));
/** The diff box only shows when it adds something (lines or rows). */
const showDiff = computed(
    () => diffLines.value.length > 0 || extraRows.value.length > 0,
);

function leave(): void {
    play('whoosh');
}
</script>

<template>
    <section
        class="vc"
        :class="response.correct ? 'vc--ok' : 'vc--bad'"
        aria-labelledby="verdict-title"
    >
        <div class="vc__badge" aria-hidden="true">
            <svg v-if="response.correct" viewBox="0 0 48 48" class="vc__mark">
                <circle
                    cx="24"
                    cy="24"
                    r="20"
                    fill="#4fa36b"
                    stroke="#2b2540"
                    stroke-width="3"
                />
                <path
                    d="M14.5 24.5l6.5 6.5 13-14"
                    fill="none"
                    stroke="#fffaf0"
                    stroke-width="5"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                />
            </svg>
            <svg v-else viewBox="0 0 48 48" class="vc__mark">
                <circle
                    cx="24"
                    cy="24"
                    r="20"
                    fill="#d9534f"
                    stroke="#2b2540"
                    stroke-width="3"
                />
                <path
                    d="M17 17l14 14M31 17L17 31"
                    fill="none"
                    stroke="#fffaf0"
                    stroke-width="5"
                    stroke-linecap="round"
                />
            </svg>
        </div>

        <div class="vc__body">
            <h3 id="verdict-title" class="vc__title">{{ title }}</h3>
            <RichText
                v-if="explanation"
                as="p"
                :text="explanation"
                class="vc__message"
            />

            <div v-if="response.misconception" class="vc__idea">
                <p class="vc__idea-title">
                    <span class="rf-hand">Ojo:</span>
                    <RichText :text="response.misconception.title" />
                </p>
                <RichText as="p" :text="response.misconception.text" />
            </div>

            <div v-if="response.diff && showDiff" class="vc__diff">
                <p
                    v-for="(line, i) in diffLines"
                    :key="i"
                    class="vc__diff-line"
                >
                    <RichText :text="line" />
                </p>

                <div v-if="extraRows.length > 0" class="vc__extra">
                    <p class="vc__extra-title rf-hand">
                        {{
                            extraHidden > 0
                                ? 'Algunas de las filas que sobran:'
                                : 'Filas que sobran:'
                        }}
                    </p>
                    <div
                        class="vc__extra-scroll"
                        tabindex="0"
                        role="region"
                        aria-label="Filas que sobran"
                    >
                        <table>
                            <thead>
                                <tr>
                                    <th
                                        v-for="(column, c) in response.diff
                                            .columns"
                                        :key="c"
                                        scope="col"
                                    >
                                        {{ column }}
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                <tr v-for="(row, r) in extraRows" :key="r">
                                    <td v-for="(value, c) in row" :key="c">
                                        <span
                                            v-if="value === null"
                                            class="vc__null"
                                            >NULL</span
                                        >
                                        <template v-else>{{ value }}</template>
                                    </td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                    <p v-if="extraHidden > 0" class="vc__more rf-hand">
                        y {{ extraHidden }} más…
                    </p>
                </div>
            </div>

            <div v-if="response.correct" class="vc__win">
                <div class="vc__reward">
                    <StarMeter
                        :value="response.stars"
                        :size="30"
                        animate
                        sound
                    />
                    <span
                        v-if="response.xpGained > 0"
                        class="vc__xp"
                        :aria-label="`Ganas ${response.xpGained} puntos de experiencia`"
                        >+{{ response.xpGained }} XP</span
                    >
                    <span v-else class="vc__xp-none rf-hand">
                        (ya las tenías)
                    </span>
                </div>

                <div class="vc__next">
                    <ChunkyButton
                        v-if="next"
                        :href="levelUrl(next)"
                        icon-right="arrow-right"
                        @click="leave"
                    >
                        Siguiente encargo
                    </ChunkyButton>
                    <ChunkyButton
                        v-else
                        :href="mapUrl"
                        icon="map"
                        @click="leave"
                    >
                        Volver al mapa
                    </ChunkyButton>
                </div>
            </div>
        </div>
    </section>
</template>

<style scoped>
.vc {
    display: flex;
    gap: 0.75rem;
    padding: 0.75rem 0.9rem;
    border: 3px solid var(--ink);
    border-radius: 14px;
    box-shadow: 0 4px 0 var(--ink);
    animation: vc-in 420ms cubic-bezier(0.3, 1.4, 0.5, 1) both;
}

.vc--ok {
    background: var(--ok-bg);
}

.vc--bad {
    background: var(--bad-bg);
}

@keyframes vc-in {
    from {
        opacity: 0;
        transform: translateY(10px) scale(0.97);
    }
    to {
        opacity: 1;
        transform: none;
    }
}

.vc__badge {
    flex: none;
}

.vc__mark {
    display: block;
    width: 40px;
    height: 40px;
    animation: vc-mark 520ms 120ms cubic-bezier(0.3, 1.7, 0.5, 1) both;
}

@keyframes vc-mark {
    from {
        opacity: 0;
        transform: scale(0.3) rotate(-25deg);
    }
    to {
        opacity: 1;
        transform: none;
    }
}

.vc__body {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    gap: 0.45rem;
    min-width: 0;
}

.vc__title {
    font-family: var(--font-title);
    font-weight: 700;
    font-size: 1.15rem;
    line-height: 1.2;
}

.vc__message {
    font-weight: 600;
}

.vc__idea {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    padding: 0.6rem 0.75rem;
    border: 2px dashed var(--sky-3);
    border-radius: 10px;
    background: #fffdf6;
    font-size: 0.95rem;
}

.vc__idea-title {
    font-family: var(--font-title);
    font-weight: 600;
}

.vc__idea-title .rf-hand {
    margin-right: 0.35rem;
    font-size: 1.1rem;
    color: var(--ember);
}

.vc__diff {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    padding: 0.5rem 0.7rem;
    border-radius: 10px;
    background: rgba(255, 253, 246, 0.85);
    font-size: 0.95rem;
}

.vc__diff-line {
    line-height: 1.4;
}

.vc__extra-title {
    font-size: 1.05rem;
}

/* At most three rows: no inner vertical scroll, only sideways if wide. */
.vc__extra-scroll {
    overflow-x: auto;
    border: 2px solid rgba(43, 37, 64, 0.5);
    border-radius: 8px;
}

.vc__extra table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.85rem;
}

.vc__extra th {
    position: sticky;
    top: 0;
    padding: 0.3rem 0.6rem;
    background: var(--paper-2);
    font-family: var(--font-code);
    font-size: 0.75rem;
    text-align: left;
    white-space: nowrap;
}

.vc__extra td {
    padding: 0.25rem 0.6rem;
    text-decoration: line-through;
    text-decoration-color: var(--bad);
    text-decoration-thickness: 2px;
    background: rgba(251, 227, 223, 0.7);
}

.vc__null {
    font-family: var(--font-code);
    font-size: 0.75rem;
    font-style: italic;
    color: #6f6886;
}

.vc__more {
    color: var(--ink-soft);
}

.vc__reward {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.75rem;
}

.vc__xp {
    display: inline-block;
    padding: 0.15rem 0.7rem;
    border: 2.5px solid var(--ink);
    border-radius: 999px;
    background: var(--lantern);
    font-family: var(--font-title);
    font-weight: 700;
    font-size: 1.1rem;
    box-shadow: 0 3px 0 var(--ink);
    animation: vc-xp 900ms 700ms cubic-bezier(0.2, 1.3, 0.4, 1) both;
}

@keyframes vc-xp {
    0% {
        opacity: 0;
        transform: translateY(18px) scale(0.8);
    }
    60% {
        opacity: 1;
        transform: translateY(-6px) scale(1.08);
    }
    100% {
        opacity: 1;
        transform: none;
    }
}

.vc__xp-none {
    color: var(--ink-soft);
}

/* Stars, XP and the way on, in one row (it wraps when narrow). */
.vc__win {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem 0.75rem;
}

.vc__next {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    margin-left: auto;
}

/* Phone: the mark stays beside the title (no row of its own). */
@media (max-width: 520px) {
    .vc {
        gap: 0.55rem;
        padding: 0.65rem 0.75rem;
    }

    .vc__mark {
        width: 30px;
        height: 30px;
    }

    .vc__title {
        font-size: 1.05rem;
    }

    .vc__next > * {
        width: 100%;
    }
}

@media (prefers-reduced-motion: reduce) {
    .vc,
    .vc__mark,
    .vc__xp {
        animation-name: vc-fade;
    }

    @keyframes vc-fade {
        from {
            opacity: 0;
        }
        to {
            opacity: 1;
        }
    }
}
</style>
