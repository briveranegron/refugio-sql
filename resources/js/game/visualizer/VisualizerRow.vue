<script setup lang="ts">
import { computed } from 'vue';
import type { SqlValue } from '../types';
import type { ColumnView } from './frames';
import { NULL_NOTE } from './messages';
import type { Verdict } from './trace';

const props = defineProps<{
    rid: number;
    columns: ColumnView[];
    /** Species slug of the dragon in this row (drawn next to it). */
    portrait?: string | null;
    values: SqlValue[];
    verdict: Verdict | null;
    /** Column keys to flag as "this NULL made the condition unknown". */
    nullKeys: string[];
    dimmed: boolean;
    /** Draw the LIMIT cut line under this row / the OFFSET line above it. */
    cutAfter: boolean;
    cutBefore: boolean;
}>();

const BADGES: Record<Verdict, { icon: string; label: string }> = {
    pass: { icon: '✓', label: 'cumple' },
    fail: { icon: '✗', label: 'no cumple' },
    unknown: { icon: '?', label: 'desconocida' },
};

const badge = computed(() => (props.verdict ? BADGES[props.verdict] : null));

const tone = computed(() => {
    switch (props.verdict) {
        case 'pass':
            return 'border-rf-moss/60 bg-rf-moss-soft';
        case 'fail':
            return 'border-rf-ember/60 bg-rf-ember-soft';
        case 'unknown':
            return 'border-dashed border-rf-null bg-rf-surface-2 text-rf-null';
        default:
            return 'border-rf-line bg-rf-surface';
    }
});
</script>

<template>
    <div
        class="viz-row relative"
        role="row"
        :data-rid="rid"
        :data-flip-id="`r${rid}`"
        :class="{
            'opacity-30': dimmed,
            'viz-cut-after': cutAfter,
            'viz-cut-before': cutBefore,
        }"
        :title="verdict === 'unknown' ? NULL_NOTE : undefined"
    >
        <div
            class="viz-row-inner grid grid-cols-(--viz-cols) items-center rounded-lg border-2 py-1 font-mono text-sm shadow-xs transition-colors duration-200"
            :class="tone"
        >
            <span
                class="viz-badge flex items-center justify-center gap-1 text-base font-bold"
                role="cell"
                :class="{
                    'text-rf-moss': verdict === 'pass',
                    'text-rf-ember': verdict === 'fail',
                    'text-rf-null': verdict === 'unknown',
                }"
            >
                <img
                    v-if="portrait"
                    :src="`/dragones/${portrait}.svg`"
                    alt=""
                    width="26"
                    height="26"
                    class="viz-portrait"
                    loading="lazy"
                />
                <template v-if="badge">
                    <span aria-hidden="true">{{ badge.icon }}</span>
                    <span class="sr-only">{{ badge.label }}</span>
                </template>
            </span>
            <span
                v-for="(column, i) in columns"
                :key="column.key"
                class="viz-cell truncate px-2"
                role="cell"
                :data-col="column.key"
                :data-flip-id="`c${rid}:${column.key}`"
            >
                <span
                    v-if="values[i] === null"
                    class="rounded border border-dashed border-rf-null px-1 text-xs text-rf-null italic"
                    :class="{
                        'bg-rf-lantern-soft font-semibold ring-2 ring-rf-null':
                            nullKeys.includes(column.key),
                    }"
                    >NULL</span
                >
                <template v-else>{{ values[i] }}</template>
            </span>
        </div>
    </div>
</template>

<style scoped>
.viz-portrait {
    width: 26px;
    height: 26px;
    object-fit: contain;
}

.viz-cut-after::after,
.viz-cut-before::before {
    content: '';
    position: absolute;
    left: 0;
    right: 0;
    border-top: 2px dashed var(--rf-ember);
    pointer-events: none;
}

.viz-cut-after::after {
    bottom: -0.25rem;
}

.viz-cut-before::before {
    top: -0.25rem;
}
</style>
