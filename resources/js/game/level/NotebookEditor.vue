<script setup lang="ts">
// The SQL editor dressed as an index card of the notebook: line numbers live
// in a red-ruled margin, the lines sit on faint blue rules.
import { ref } from 'vue';
import SqlEditor from '../editor/SqlEditor.vue';
import type { TableInfo } from '../types';

withDefaults(
    defineProps<{
        tables: TableInfo[];
        label: string;
        disabled?: boolean;
        placeholder?: string;
    }>(),
    { disabled: false, placeholder: 'SELECT …' },
);

const model = defineModel<string>({ default: '' });
const emit = defineEmits<{ run: [] }>();

const editor = ref<InstanceType<typeof SqlEditor> | null>(null);
const card = ref<HTMLElement | null>(null);

defineExpose({
    /** Brings the whole card on screen (phone: it is far down the page). */
    reveal: (behavior: ScrollBehavior = 'smooth') =>
        card.value?.scrollIntoView({ block: 'center', behavior }),
    insert: (text: string) => editor.value?.insert(text),
    focus: () => editor.value?.focus(),
    remeasure: () => editor.value?.remeasure(),
});
</script>

<template>
    <div ref="card" class="ne">
        <SqlEditor
            ref="editor"
            v-model="model"
            :tables="tables"
            :label="label"
            :disabled="disabled"
            :placeholder="placeholder"
            @run="emit('run')"
        />
    </div>
</template>

<style scoped>
.ne {
    position: relative;
    min-width: 0;
    max-width: 100%;
    border: 2.5px solid var(--ink);
    border-radius: 12px;
    background: #fffdf6;
    box-shadow:
        0 3px 0 rgba(43, 37, 64, 0.25),
        inset 0 0 0 1px rgba(255, 255, 255, 0.6);
    overflow: hidden;
}

.ne :deep(.sql-editor) {
    border: none;
    border-radius: 0;
    background: transparent;
}

.ne :deep(.cm-editor) {
    /* About five ruled lines. */
    min-height: 8rem;
    /* Safety net: a stale measurement must never make a giant editor. */
    max-height: 24rem;
    border-radius: 0;
    background-color: transparent;
    background-image: linear-gradient(
        transparent calc(1.6em - 1px),
        rgba(90, 166, 214, 0.22) calc(1.6em - 1px),
        rgba(90, 166, 214, 0.22) 1.6em
    );
    background-size: 100% 1.6em;
    background-position: 0 0.75rem;
    font-size: 0.97rem;
}

.ne :deep(.cm-scroller) {
    flex: 1 1 auto;
    align-items: stretch !important;
    font-family: var(--font-code);
    overflow: auto;
}

.ne :deep(.cm-placeholder) {
    white-space: normal;
    overflow-wrap: normal;
}

.ne :deep(.cm-gutters) {
    /* CodeMirror sets an inline min-height from its own measurement; a stale
       one (measured with no width) must not stretch the editor. The gutter
       still fills the card because it stretches with the scroller. */
    min-height: 0 !important;
    height: auto !important;
    align-self: stretch;
    min-width: 2.6rem;
    border-right: 2px solid var(--margin-line) !important;
    background: rgba(251, 227, 223, 0.35) !important;
    color: #c06464 !important;
    font-family: var(--font-handwriting);
    font-size: 1.05rem;
    border-radius: 0 !important;
}

.ne :deep(.cm-activeLineGutter) {
    color: var(--bad) !important;
    font-weight: 700;
}

.ne :deep(.cm-editor.cm-focused) {
    outline: none;
}

.ne:focus-within {
    outline: 3px solid var(--hint);
    outline-offset: 3px;
}
</style>
