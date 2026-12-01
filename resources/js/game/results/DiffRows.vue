<script setup lang="ts">
import { CircleMinus, CirclePlus } from '@lucide/vue';
import type { SqlValue } from '../types';
import SqlCell from './SqlCell.vue';

defineProps<{
    kind: 'missing' | 'extra';
    columns: string[];
    rows: SqlValue[][];
}>();
</script>

<template>
    <div class="overflow-auto rounded-xl border-2 border-rf-line">
        <table class="w-full border-collapse text-left text-sm">
            <caption class="rf-sr-only">
                {{
                    kind === 'missing'
                        ? 'Filas que faltan en tu resultado'
                        : 'Filas que sobran en tu resultado'
                }}
            </caption>
            <thead class="bg-rf-surface-2">
                <tr>
                    <th scope="col" class="px-3 py-2 text-xs text-rf-ink-soft">
                        Estado
                    </th>
                    <th
                        v-for="(column, c) in columns"
                        :key="c"
                        scope="col"
                        class="px-3 py-2 font-mono text-xs whitespace-nowrap text-rf-ink-soft"
                    >
                        {{ column }}
                    </th>
                </tr>
            </thead>
            <tbody>
                <tr
                    v-for="(row, r) in rows"
                    :key="r"
                    :class="
                        kind === 'missing'
                            ? 'bg-rf-sky-soft/50 text-rf-ink/70 outline-2 -outline-offset-4 outline-rf-sky/40 outline-dashed'
                            : 'bg-rf-ember-soft/60'
                    "
                >
                    <th
                        scope="row"
                        class="px-3 py-1.5 text-xs font-semibold whitespace-nowrap"
                        :class="
                            kind === 'missing' ? 'text-rf-sky' : 'text-rf-ember'
                        "
                    >
                        <span class="inline-flex items-center gap-1">
                            <CirclePlus
                                v-if="kind === 'missing'"
                                class="size-4"
                                aria-hidden="true"
                            />
                            <CircleMinus
                                v-else
                                class="size-4"
                                aria-hidden="true"
                            />
                            {{ kind === 'missing' ? 'Falta' : 'Sobra' }}
                        </span>
                    </th>
                    <td
                        v-for="(value, c) in row"
                        :key="c"
                        class="px-3 py-1.5"
                        :class="{
                            'line-through decoration-rf-ember decoration-2':
                                kind === 'extra',
                            italic: kind === 'missing',
                        }"
                    >
                        <SqlCell :column="columns[c] ?? ''" :value="value" />
                    </td>
                </tr>
            </tbody>
        </table>
    </div>
</template>
