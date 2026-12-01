<script setup lang="ts">
// A short SQL snippet on a strip of paper, with gentle colouring.
import { computed } from 'vue';
import { tokenizeSql } from './sqlTokens';

const props = withDefaults(
    defineProps<{
        sql: string;
        /** 'formula' = how it is written; 'example' = real query on the dataset. */
        tone?: 'formula' | 'example';
    }>(),
    { tone: 'example' },
);

const tokens = computed(() => tokenizeSql(props.sql));
</script>

<template>
    <pre class="ss" :class="`ss--${tone}`"><code><span
        v-for="(token, i) in tokens"
        :key="i"
        :class="`ss__${token.kind}`"
    >{{ token.value }}</span></code></pre>
</template>

<style scoped>
.ss {
    margin: 0;
    padding: 0.55rem 0.75rem;
    overflow-x: auto;
    border-radius: 10px;
    font-family: var(--font-code);
    font-size: 0.86rem;
    line-height: 1.5;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    color: var(--ink);
}

.ss--formula {
    border: 2px solid var(--ink);
    background: #fffdf6;
    box-shadow: 0 2px 0 var(--ink);
}

.ss--example {
    border: 2px dashed rgba(43, 37, 64, 0.3);
    background: rgba(226, 240, 250, 0.7);
}

.ss__keyword {
    font-weight: 700;
    color: #6a4bb3;
}

.ss__function {
    font-weight: 700;
    color: #2f86c2;
}

.ss__string {
    color: #b2502f;
}

.ss__number {
    color: #2e7a4a;
    font-weight: 600;
}

.ss__comment {
    color: var(--ink-soft);
    font-style: italic;
}

.ss__punct {
    color: var(--ink-soft);
}
</style>
