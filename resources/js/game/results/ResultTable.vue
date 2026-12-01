<script setup lang="ts">
import { computed } from 'vue';
import type { SqlValue } from '../types';
import SqlCell from './SqlCell.vue';

const props = withDefaults(
    defineProps<{
        columns: string[];
        rows: SqlValue[][];
        truncated?: boolean;
        caption?: string;
    }>(),
    { truncated: false, caption: 'Resultado de tu consulta' },
);

const countLabel = computed(() => {
    const n = props.rows.length;
    const base = n === 1 ? '1 fila' : `${n} filas`;

    return props.truncated ? `${base} (se muestran solo las primeras)` : base;
});
</script>

<template>
    <div class="flex flex-col gap-2">
        <p v-if="columns.length === 0" class="text-sm text-rf-ink-soft">
            La consulta se ejecutó, pero no devuelve columnas (no es un
            <code class="rf-code">SELECT</code>).
        </p>
        <div
            v-else
            class="max-h-80 overflow-auto rounded-xl border-2 border-rf-line bg-rf-surface"
            tabindex="0"
            role="region"
            :aria-label="`${caption}: ${countLabel}`"
        >
            <table class="w-full border-collapse text-left text-sm">
                <caption class="rf-sr-only">
                    {{ `${caption} (${countLabel})` }}
                </caption>
                <thead class="sticky top-0 z-10 bg-rf-surface-2">
                    <tr>
                        <th
                            v-for="(column, c) in columns"
                            :key="c"
                            scope="col"
                            class="border-b-2 border-rf-line px-3 py-2 font-mono text-xs font-semibold tracking-wide whitespace-nowrap text-rf-ink-soft"
                        >
                            {{ column }}
                        </th>
                    </tr>
                </thead>
                <tbody>
                    <tr
                        v-for="(row, r) in rows"
                        :key="r"
                        class="odd:bg-rf-surface even:bg-rf-bg/60"
                    >
                        <td
                            v-for="(value, c) in row"
                            :key="c"
                            class="border-b border-rf-line/70 px-3 py-1.5 align-middle"
                        >
                            <SqlCell
                                :column="columns[c] ?? ''"
                                :value="value"
                            />
                        </td>
                    </tr>
                    <tr v-if="rows.length === 0">
                        <td
                            :colspan="columns.length"
                            class="px-3 py-4 text-center text-rf-ink-soft italic"
                        >
                            Ninguna fila cumple la consulta.
                        </td>
                    </tr>
                </tbody>
            </table>
        </div>
        <p
            v-if="columns.length > 0"
            class="text-xs text-rf-ink-soft"
            aria-hidden="true"
        >
            {{ countLabel }}
        </p>
    </div>
</template>
