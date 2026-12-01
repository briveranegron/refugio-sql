<script setup lang="ts">
// "Respuesta del refugio": the rows of the last call, ink header, rows that
// slide in one after another, row count. Pictures of dragons show inline.
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import type { RunResult } from '../types';
import GameIcon from '../ui/GameIcon.vue';
import RichText from '../ui/RichText.vue';
import { dragonImage, rowsWord } from './levelText';

const props = defineProps<{
    result: RunResult;
    /** Changes on every call: replays the entrance. */
    runKey: number;
}>();

/** Only the first rows get a stagger; the rest arrive together. */
const MAX_STAGGER = 14;

const countLabel = computed(() => {
    const base = rowsWord(props.result.rows.length);

    return props.result.truncated
        ? `${base} (se muestran solo las primeras)`
        : base;
});

// Columns hidden to the right (or left) get a soft shadow on that edge.
const scroller = ref<HTMLElement | null>(null);
const moreLeft = ref(false);
const moreRight = ref(false);
let observer: ResizeObserver | null = null;

function updateEdges(): void {
    const el = scroller.value;

    if (!el) {
        moreLeft.value = false;
        moreRight.value = false;

        return;
    }

    moreLeft.value = el.scrollLeft > 2;
    moreRight.value = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
}

watch(scroller, (el) => {
    observer?.disconnect();
    observer = null;

    if (el && typeof ResizeObserver !== 'undefined') {
        observer = new ResizeObserver(updateEdges);
        observer.observe(el);

        if (el.firstElementChild) {
            observer.observe(el.firstElementChild);
        }
    }

    updateEdges();
});

watch(
    () => props.runKey,
    async () => {
        await nextTick();
        updateEdges();
    },
);

onBeforeUnmount(() => observer?.disconnect());

function delay(index: number): string {
    return `${Math.min(index, MAX_STAGGER) * 45}ms`;
}
</script>

<template>
    <section class="rt" aria-labelledby="response-title">
        <header class="rt__head">
            <h3 id="response-title" class="rt__title">
                <GameIcon name="paw" :size="22" />
                Respuesta del refugio
            </h3>
            <span
                v-if="result.ok && result.columns.length > 0"
                class="rt__count rf-hand"
            >
                {{ countLabel }}
            </span>
            <slot name="actions" />
        </header>

        <div v-if="!result.ok" class="rt__error" role="alert">
            <GameIcon name="cross" :size="24" />
            <div>
                <p class="rt__error-title">La consulta no se pudo ejecutar</p>
                <RichText as="p" :text="result.error ?? ''" />
            </div>
        </div>

        <p v-else-if="result.columns.length === 0" class="rt__empty">
            La consulta se ejecutó, pero no devuelve columnas (no es un
            <code class="rf-code">SELECT</code>).
        </p>

        <div
            v-else
            class="rt__frame"
            :class="{ 'has-left': moreLeft, 'has-right': moreRight }"
        >
            <div
                :key="runKey"
                ref="scroller"
                class="rt__scroll"
                tabindex="0"
                role="region"
                :aria-label="`Respuesta del refugio: ${countLabel}`"
                @scroll.passive="updateEdges"
            >
                <table class="rt__table">
                    <caption class="rf-sr-only">
                        {{ `Respuesta del refugio (${countLabel})` }}
                    </caption>
                    <thead>
                        <tr>
                            <th
                                v-for="(column, c) in result.columns"
                                :key="c"
                                scope="col"
                            >
                                {{ column }}
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr
                            v-for="(row, r) in result.rows"
                            :key="r"
                            class="rt__row"
                            :style="{ animationDelay: delay(r) }"
                        >
                            <td v-for="(value, c) in row" :key="c">
                                <span
                                    v-if="value === null"
                                    class="rt__null"
                                    title="NULL: sin valor"
                                    >NULL</span
                                >
                                <span
                                    v-else-if="
                                        dragonImage(
                                            result.columns[c] ?? '',
                                            value,
                                        )
                                    "
                                    class="rt__pic"
                                >
                                    <img
                                        :src="
                                            dragonImage(
                                                result.columns[c] ?? '',
                                                value,
                                            ) ?? ''
                                        "
                                        alt=""
                                        width="36"
                                        height="36"
                                        loading="lazy"
                                    />
                                    <span class="rt__mono">{{ value }}</span>
                                </span>
                                <span
                                    v-else
                                    :class="{
                                        rt__mono: typeof value === 'number',
                                    }"
                                    >{{ value }}</span
                                >
                            </td>
                        </tr>
                        <tr v-if="result.rows.length === 0">
                            <td
                                :colspan="result.columns.length"
                                class="rt__none"
                            >
                                Ninguna fila cumple la consulta: no acude nadie.
                            </td>
                        </tr>
                    </tbody>
                </table>
            </div>
        </div>
    </section>
</template>

<style scoped>
.rt {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
}

.rt__head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.4rem 0.75rem;
}

.rt__title {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    font-family: var(--font-title);
    font-weight: 600;
    font-size: 1.15rem;
}

.rt__count {
    font-size: 1.1rem;
    color: var(--ink-soft);
}

.rt__head :slotted(*:last-child) {
    margin-left: auto;
}

.rt__frame {
    position: relative;
}

/* Edge shadows: there are more columns that way. */
.rt__frame::before,
.rt__frame::after {
    content: '';
    position: absolute;
    top: 2.5px;
    bottom: 2.5px;
    z-index: 2;
    width: 28px;
    opacity: 0;
    pointer-events: none;
    transition: opacity 200ms ease;
}

.rt__frame::before {
    left: 2.5px;
    border-radius: 10px 0 0 10px;
    background: linear-gradient(90deg, rgba(43, 37, 64, 0.28), transparent);
}

.rt__frame::after {
    right: 2.5px;
    border-radius: 0 10px 10px 0;
    background: linear-gradient(270deg, rgba(43, 37, 64, 0.28), transparent);
}

.rt__frame.has-left::before,
.rt__frame.has-right::after {
    opacity: 1;
}

.rt__scroll {
    max-height: 26rem;
    overscroll-behavior-x: contain;
    overflow: auto;
    border: 2.5px solid var(--ink);
    border-radius: 12px;
    background: #fffdf6;
    box-shadow: 0 3px 0 rgba(43, 37, 64, 0.2);
}

.rt__table {
    width: 100%;
    border-collapse: collapse;
    text-align: left;
    font-size: 0.92rem;
}

.rt__table thead th {
    position: sticky;
    top: 0;
    z-index: 1;
    padding: 0.45rem 0.75rem;
    background: var(--ink);
    color: var(--paper);
    font-family: var(--font-code);
    font-size: 0.8rem;
    font-weight: 600;
    white-space: nowrap;
}

.rt__table td {
    padding: 0.35rem 0.75rem;
    white-space: nowrap;
    border-bottom: 1.5px dashed rgba(43, 37, 64, 0.14);
    vertical-align: middle;
}

.rt__row:nth-child(even) {
    background: rgba(243, 232, 207, 0.55);
}

.rt__row {
    animation: rt-in 380ms cubic-bezier(0.2, 0.9, 0.3, 1.2) both;
}

@keyframes rt-in {
    from {
        opacity: 0;
        transform: translateX(-14px);
    }
    to {
        opacity: 1;
        transform: none;
    }
}

.rt__mono {
    font-family: var(--font-code);
    font-variant-numeric: tabular-nums;
    font-size: 0.86rem;
}

.rt__null {
    display: inline-block;
    padding: 0 0.35rem;
    border: 1.5px dashed #8a829e;
    border-radius: 6px;
    font-family: var(--font-code);
    font-size: 0.75rem;
    font-weight: 600;
    font-style: italic;
    color: #6f6886;
}

.rt__pic {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
}

.rt__pic img {
    width: 36px;
    height: 36px;
    object-fit: contain;
}

.rt__table td.rt__none {
    padding: 1rem;
    white-space: normal;
    text-align: center;
    font-style: italic;
    color: var(--ink-soft);
}

.rt__error {
    display: flex;
    gap: 0.6rem;
    padding: 0.75rem 0.9rem;
    border: 2.5px solid var(--bad);
    border-radius: 12px;
    background: var(--bad-bg);
}

.rt__error-title {
    font-family: var(--font-title);
    font-weight: 600;
}

.rt__empty {
    font-size: 0.95rem;
    color: var(--ink-soft);
}

@media (prefers-reduced-motion: reduce) {
    .rt__row {
        animation-name: rt-fade;
        animation-duration: 200ms;
    }

    @keyframes rt-fade {
        from {
            opacity: 0;
        }
        to {
            opacity: 1;
        }
    }
}
</style>
