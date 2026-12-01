<script setup lang="ts">
import { Table2 } from '@lucide/vue';
import type { TableInfo } from '../../types';

defineProps<{ tables: TableInfo[] }>();
const emit = defineEmits<{ insert: [text: string] }>();
</script>

<template>
    <section
        class="rf-card flex flex-col gap-3 p-4"
        aria-labelledby="schema-title"
    >
        <header>
            <h3 id="schema-title" class="font-display text-lg font-semibold">
                Tablas del refugio
            </h3>
            <p class="text-xs text-rf-ink-soft">
                Pulsa un nombre para escribirlo en el editor.
            </p>
        </header>
        <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            <div
                v-for="table in tables"
                :key="table.name"
                class="overflow-hidden rounded-xl border-2 border-rf-ink/80"
            >
                <button
                    type="button"
                    class="flex w-full items-center gap-2 bg-rf-ink px-3 py-1.5 text-left font-mono text-sm font-semibold text-rf-bg hover:opacity-90"
                    :aria-label="`Insertar la tabla ${table.name} en el editor`"
                    @click="emit('insert', table.name)"
                >
                    <Table2 class="size-4" aria-hidden="true" />
                    {{ table.name }}
                </button>
                <ul class="flex flex-col bg-rf-surface py-1">
                    <li v-for="column in table.columns" :key="column.name">
                        <button
                            type="button"
                            class="flex w-full items-baseline justify-between gap-2 px-3 py-0.5 text-left font-mono text-xs hover:bg-rf-surface-2"
                            :aria-label="`Insertar la columna ${column.name} (${column.type}) en el editor`"
                            @click="emit('insert', column.name)"
                        >
                            <span>{{ column.name }}</span>
                            <span
                                class="text-[0.65rem] text-rf-ink-soft uppercase"
                                >{{ column.type }}</span
                            >
                        </button>
                    </li>
                </ul>
            </div>
        </div>
    </section>
</template>
