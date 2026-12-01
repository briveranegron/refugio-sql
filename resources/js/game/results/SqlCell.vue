<script setup lang="ts">
import { computed } from 'vue';
import type { SqlValue } from '../types';

const props = defineProps<{ column: string; value: SqlValue }>();

const creatureImage = computed(
    () =>
        props.column.toLowerCase() === 'imagen' &&
        typeof props.value === 'string' &&
        props.value.startsWith('/criaturas/'),
);

const creatureName = computed(() =>
    typeof props.value === 'string'
        ? (props.value.split('/').pop() ?? '').replace(/\.\w+$/, '')
        : '',
);
</script>

<template>
    <span
        v-if="value === null"
        class="inline-block rounded-md border border-dashed border-rf-null px-1.5 font-mono text-xs font-semibold tracking-wide text-rf-null italic"
        title="NULL: sin valor"
        >NULL</span
    >
    <span v-else-if="creatureImage" class="inline-flex items-center gap-2">
        <img
            :src="String(value)"
            :alt="`Dibujo de ${creatureName}`"
            width="40"
            height="40"
            loading="lazy"
            class="size-10 rounded-lg bg-rf-surface-2 object-contain"
        />
        <span class="font-mono text-xs text-rf-ink-soft">{{ value }}</span>
    </span>
    <span
        v-else
        :class="{ 'font-mono tabular-nums': typeof value === 'number' }"
        >{{ value }}</span
    >
</template>
