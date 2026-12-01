import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import type { Extension } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { tags as t } from '@lezer/highlight';

// Colors come from game.css tokens, so light/dark switch automatically.
const editorTheme = EditorView.theme({
    '&': {
        backgroundColor: 'var(--rf-editor-bg)',
        color: 'var(--rf-ink)',
        fontSize: '1rem',
        borderRadius: '0.85rem',
        minHeight: '7.5rem',
    },
    '&.cm-focused': {
        outline: '3px solid var(--rf-sky)',
        outlineOffset: '2px',
    },
    '.cm-scroller': {
        fontFamily:
            "ui-monospace, 'Cascadia Code', 'Fira Code', Menlo, monospace",
        lineHeight: '1.6',
    },
    '.cm-content': {
        padding: '0.75rem 0',
        caretColor: 'var(--rf-ink)',
    },
    '.cm-cursor, .cm-dropCursor': { borderLeftColor: 'var(--rf-ink)' },
    '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, ::selection':
        {
            backgroundColor:
                'color-mix(in oklab, var(--rf-sky) 28%, transparent)',
        },
    '.cm-gutters': {
        backgroundColor: 'transparent',
        color: 'var(--rf-ink-soft)',
        border: 'none',
        borderTopLeftRadius: '0.85rem',
        borderBottomLeftRadius: '0.85rem',
    },
    '.cm-activeLine': {
        backgroundColor:
            'color-mix(in oklab, var(--rf-lantern) 10%, transparent)',
    },
    '.cm-activeLineGutter': {
        backgroundColor: 'transparent',
        color: 'var(--rf-ink)',
    },
    '.cm-placeholder': { color: 'var(--rf-ink-soft)', fontStyle: 'italic' },
    '.cm-matchingBracket': {
        backgroundColor: 'color-mix(in oklab, var(--rf-moss) 25%, transparent)',
        outline: 'none',
    },
    '.cm-tooltip': {
        backgroundColor: 'var(--rf-surface)',
        color: 'var(--rf-ink)',
        border: '2px solid var(--rf-line)',
        borderRadius: '0.6rem',
        overflow: 'hidden',
    },
    '.cm-tooltip-autocomplete > ul > li[aria-selected]': {
        backgroundColor: 'var(--rf-moss)',
        color: 'var(--rf-on-moss)',
    },
    '.cm-completionDetail': { color: 'inherit', opacity: '0.75' },
});

const highlight = HighlightStyle.define([
    { tag: t.keyword, color: 'var(--rf-plum)', fontWeight: '700' },
    { tag: [t.string, t.special(t.string)], color: 'var(--rf-moss)' },
    { tag: [t.number, t.bool, t.null], color: 'var(--rf-ember)' },
    {
        tag: [t.lineComment, t.blockComment],
        color: 'var(--rf-ink-soft)',
        fontStyle: 'italic',
    },
    { tag: [t.typeName, t.standard(t.name)], color: 'var(--rf-sky)' },
    { tag: [t.operator, t.punctuation], color: 'var(--rf-ink-soft)' },
    { tag: t.special(t.name), color: 'var(--rf-sky)' },
]);

export const refugioEditorTheme: Extension = [
    editorTheme,
    syntaxHighlighting(highlight),
];
