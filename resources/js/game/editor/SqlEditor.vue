<script setup lang="ts">
import {
    autocompletion,
    closeBrackets,
    closeBracketsKeymap,
    closeCompletion,
    completionKeymap,
} from '@codemirror/autocomplete';
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
import { bracketMatching, indentOnInput } from '@codemirror/language';
import { SQLite, sql } from '@codemirror/lang-sql';
import type { SQLNamespace } from '@codemirror/lang-sql';
import { Compartment, EditorState, Prec } from '@codemirror/state';
import {
    drawSelection,
    EditorView,
    highlightActiveLine,
    highlightActiveLineGutter,
    keymap,
    lineNumbers,
    placeholder as placeholderExt,
} from '@codemirror/view';
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import type { TableInfo } from '../types';
import { refugioEditorTheme } from './theme';

const props = withDefaults(
    defineProps<{
        tables?: TableInfo[];
        disabled?: boolean;
        label?: string;
        placeholder?: string;
    }>(),
    {
        tables: () => [],
        disabled: false,
        label: 'Editor de SQL',
        placeholder: 'Escribe tu consulta aquí… (Ctrl + Enter para ejecutar)',
    },
);

const model = defineModel<string>({ default: '' });
const emit = defineEmits<{ run: [] }>();

const host = ref<HTMLDivElement | null>(null);
let view: EditorView | null = null;
let resizeObserver: ResizeObserver | null = null;
let lastWidth = 0;
const language = new Compartment();
const editable = new Compartment();

function schemaFor(tables: TableInfo[]): SQLNamespace {
    return Object.fromEntries(
        tables.map((table) => [
            table.name,
            table.columns.map((column) => ({
                label: column.name,
                type: 'property',
                detail: column.type.toLowerCase(),
            })),
        ]),
    );
}

function languageFor(tables: TableInfo[]) {
    return sql({
        dialect: SQLite,
        schema: schemaFor(tables),
        upperCaseKeywords: true,
    });
}

function editableFor(disabled: boolean) {
    return [
        EditorView.editable.of(!disabled),
        EditorState.readOnly.of(disabled),
    ];
}

const runKeymap = Prec.highest(
    keymap.of([
        {
            key: 'Mod-Enter',
            run: (target) => {
                closeCompletion(target);
                emit('run');

                return true;
            },
        },
    ]),
);

onMounted(() => {
    if (!host.value) {
        return;
    }

    view = new EditorView({
        parent: host.value,
        state: EditorState.create({
            doc: model.value,
            // A restored draft or starter SQL: chips clicked before the first
            // click inside add to the end, not glued to the first word.
            selection: { anchor: model.value.length },
            extensions: [
                runKeymap,
                lineNumbers(),
                highlightActiveLineGutter(),
                highlightActiveLine(),
                history(),
                drawSelection(),
                indentOnInput(),
                bracketMatching(),
                closeBrackets(),
                autocompletion({ icons: false }),
                keymap.of([
                    ...closeBracketsKeymap,
                    ...defaultKeymap,
                    ...historyKeymap,
                    ...completionKeymap,
                ]),
                language.of(languageFor(props.tables)),
                editable.of(editableFor(props.disabled)),
                placeholderExt(props.placeholder),
                EditorView.lineWrapping,
                // A completion that opens just as focus leaves (fast typing,
                // then a click on "Llamar") must not stay floating.
                EditorView.domEventHandlers({
                    blur: (_event, target) => {
                        window.setTimeout(() => {
                            if (!target.hasFocus) {
                                closeCompletion(target);
                            }
                        }, 150);

                        return false;
                    },
                }),
                EditorView.contentAttributes.of({
                    'aria-label': props.label,
                    'aria-multiline': 'true',
                    spellcheck: 'false',
                    autocapitalize: 'off',
                    autocorrect: 'off',
                }),
                refugioEditorTheme,
                EditorView.updateListener.of((update) => {
                    if (update.docChanged) {
                        model.value = update.state.doc.toString();
                    }
                }),
            ],
        }),
    });
});

/**
 * Asks CodeMirror to measure itself again. It caches line heights: measured
 * while the page was still settling (almost no width, web fonts not loaded),
 * the placeholder wraps letter by letter and the editor stays ~1800 px tall.
 */
function remeasure(): void {
    view?.requestMeasure();
}

onMounted(() => {
    if (!host.value) {
        return;
    }

    if (typeof ResizeObserver !== 'undefined') {
        resizeObserver = new ResizeObserver((entries) => {
            const width = entries[0]?.contentRect.width ?? 0;

            // Only width changes matter (height follows the content).
            if (Math.abs(width - lastWidth) > 0.5) {
                lastWidth = width;
                remeasure();
            }
        });
        resizeObserver.observe(host.value);
    }

    document.fonts?.ready.then(remeasure).catch(() => undefined);
});

// External changes (reset, starter SQL, level navigation).
watch(model, (value) => {
    if (view && value !== view.state.doc.toString()) {
        view.dispatch({
            changes: { from: 0, to: view.state.doc.length, insert: value },
            selection: { anchor: value.length },
        });
    }
});

watch(
    () => props.tables,
    (tables) =>
        view?.dispatch({
            effects: language.reconfigure(languageFor(tables)),
        }),
);

watch(
    () => props.disabled,
    (disabled) =>
        view?.dispatch({
            effects: editable.reconfigure(editableFor(disabled)),
        }),
);

onBeforeUnmount(() => {
    resizeObserver?.disconnect();
    resizeObserver = null;
    view?.destroy();
    view = null;
});

/** Inserts text at the cursor (e.g. a table name clicked in the ER panel). */
function insert(text: string): void {
    if (!view) {
        return;
    }

    const { from, to } = view.state.selection.main;
    const before = from > 0 ? view.state.sliceDoc(from - 1, from) : '';
    const after = view.state.sliceDoc(to, to + 1);
    const lead = (before && !/[\s(,.]/.test(before) ? ' ' : '') + text;
    // Never glue the chip to the next word ("AS peso_gFROM").
    const padded = lead + (/[\w*'"]/.test(after) ? ' ' : '');

    view.dispatch({
        changes: { from, to, insert: padded },
        selection: { anchor: from + lead.length },
        scrollIntoView: true,
    });
    view.focus();
}

function focus(): void {
    view?.focus();
}

defineExpose({ insert, focus, remeasure });
</script>

<template>
    <div
        ref="host"
        class="sql-editor rounded-[0.95rem] border-2 border-rf-line bg-[var(--rf-editor-bg)]"
        :class="{ 'opacity-70': disabled }"
    />
</template>
