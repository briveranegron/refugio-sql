<script setup lang="ts">
import { computed } from 'vue';
import type { Span } from './parseSelect';

const props = defineProps<{ sql: string; span: Span | null }>();

const parts = computed(() => {
    const text = props.sql.trim();
    const offset = props.sql.indexOf(text);

    if (!props.span) {
        return { before: text, mark: '', after: '' };
    }

    const start = Math.max(0, props.span.start - offset);
    const end = Math.max(start, props.span.end - offset);

    return {
        before: text.slice(0, start),
        mark: text.slice(start, end),
        after: text.slice(end),
    };
});
</script>

<template>
    <pre
        class="overflow-x-auto rounded-xl bg-rf-code-bg px-3 py-2 font-mono text-sm leading-relaxed whitespace-pre-wrap text-rf-ink-soft"
    ><code>{{ parts.before }}<mark
        v-if="parts.mark"
        class="rounded bg-rf-lantern-soft px-0.5 font-semibold text-rf-ink ring-2 ring-rf-lantern"
    >{{ parts.mark }}</mark>{{ parts.after }}</code></pre>
</template>
