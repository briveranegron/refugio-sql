<script setup lang="ts">
import { computed } from 'vue';
import type { ResultDiff } from '../types';
import RichText from '../ui/RichText.vue';
import DiffRows from './DiffRows.vue';
import { describeDiff } from './diffSummary';

const props = defineProps<{ diff: ResultDiff }>();

const summary = computed(() => describeDiff(props.diff));
</script>

<template>
    <section
        class="flex flex-col gap-3"
        aria-label="Diferencias con el resultado esperado"
    >
        <ul class="flex flex-col gap-1 text-sm">
            <li v-for="(sentence, i) in summary" :key="i">
                <RichText :text="sentence" />
            </li>
        </ul>

        <div v-if="diff.missing.length > 0" class="flex flex-col gap-1.5">
            <h4 class="font-display text-sm font-semibold text-rf-sky">
                Filas que deberían aparecer
            </h4>
            <DiffRows
                kind="missing"
                :columns="diff.expectedColumns"
                :rows="diff.missing"
            />
        </div>

        <div v-if="diff.extra.length > 0" class="flex flex-col gap-1.5">
            <h4 class="font-display text-sm font-semibold text-rf-ember">
                Filas que no deberían estar
            </h4>
            <DiffRows kind="extra" :columns="diff.columns" :rows="diff.extra" />
        </div>
    </section>
</template>
