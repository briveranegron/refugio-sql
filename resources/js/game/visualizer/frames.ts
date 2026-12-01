// Turns a Trace into what the stage renders: one Frame per clause of the query,
// each with a `before` and `after` Snapshot. Pure; no DOM, no GSAP.
//
// Every clause the player wrote gets its frame, so the last frame is always the
// real result. `visible` (the level's `visualize`) only marks the steps the level
// teaches: the others say so in their narration.

import type { SqlValue, VisualStep } from '../types';
import { plural } from './messages';
import type { OrderTerm, Span } from './parseSelect';
import type { Trace, TraceSelectStep, TraceStep, Verdict } from './trace';

export const MAX_VISIBLE_ROWS = 24;

export type ColumnView = {
    /** Stable id: `t<i>` for table column i, `p<j>` for a computed column. */
    key: string;
    label: string;
    /** Width in `ch`. */
    width: number;
};

export type Snapshot = {
    columns: ColumnView[];
    /** Every row in this state, in display order (only the first MAX are drawn). */
    rids: number[];
    /** Values per rid, aligned with `columns`. */
    cells: Record<number, SqlValue[]>;
    verdicts: Record<number, Verdict>;
    /** LIMIT/OFFSET: rows with index in [start, end) pass, the rest are dimmed. */
    cut: { start: number; end: number } | null;
};

export type WhereDetail = {
    kind: 'where';
    verdicts: Record<number, Verdict>;
    /** For UNKNOWN rows: keys of the condition columns that hold NULL. */
    nullCells: Record<number, string[]>;
    counts: Record<Verdict, number>;
};

export type FrameDetail =
    | { kind: 'from' }
    | WhereDetail
    | {
          kind: 'select';
          /** Column keys that disappear in the projection. */
          removedKeys: string[];
          /** Projected, before DISTINCT removes duplicates. */
          projected: Snapshot;
          duplicates: number[];
      }
    | { kind: 'order'; terms: OrderTerm[] }
    | { kind: 'limit'; start: number; end: number };

export type Frame = {
    kind: VisualStep;
    label: string;
    span: Span | null;
    narration: string;
    before: Snapshot;
    after: Snapshot;
    detail: FrameDetail;
};

export type FramePlan = {
    /** What the stage shows before the first frame plays. */
    initial: Snapshot;
    frames: Frame[];
    /** State after every logical step (shown when there are no frames). */
    final: Snapshot;
};

const MIN_WIDTH = 4;
const MAX_WIDTH = 24;

export function displayValue(value: SqlValue): string {
    return value === null ? 'NULL' : String(value);
}

function columnWidth(label: string, values: SqlValue[]): number {
    const longest = values.reduce<number>(
        (max, v) => Math.max(max, displayValue(v).length),
        label.length,
    );

    return Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, longest + 2));
}

/** Appended to the narration of a clause the current level does not teach. */
export const NOT_TAUGHT_NOTE =
    ' (Este paso no es el tema del nivel, pero también se aplica.)';

export function buildFrames(trace: Trace, visible: VisualStep[]): FramePlan {
    const allRids = Object.keys(trace.rows).map(Number);
    const tableColumns: ColumnView[] = trace.tableColumns.map((label, i) => ({
        key: `t${i}`,
        label,
        width: columnWidth(
            label,
            allRids.map((rid) => trace.rows[rid][i]),
        ),
    }));

    let state: Snapshot = {
        columns: tableColumns,
        rids: [],
        cells: trace.rows,
        verdicts: {},
        cut: null,
    };
    const initialState = state;
    const frames: Frame[] = [];

    for (const step of trace.steps) {
        const { after, detail } = advance(trace, step, state, tableColumns);

        const note = visible.includes(step.kind) ? '' : NOT_TAUGHT_NOTE;

        frames.push({
            kind: step.kind,
            label: labelFor(trace, step),
            span: trace.query.spans[step.kind] ?? null,
            narration: narrate(trace, step, state) + note,
            before: state,
            after,
            detail,
        });

        state = after;
    }

    return {
        initial: frames[0]?.before ?? initialState,
        frames,
        final: state,
    };
}

function advance(
    trace: Trace,
    step: TraceStep,
    before: Snapshot,
    tableColumns: ColumnView[],
): { after: Snapshot; detail: FrameDetail } {
    switch (step.kind) {
        case 'from':
            return {
                after: { ...before, rids: step.output },
                detail: { kind: 'from' },
            };

        case 'where': {
            const counts: Record<Verdict, number> = {
                pass: 0,
                fail: 0,
                unknown: 0,
            };
            const nullCells: Record<number, string[]> = {};

            for (const rid of step.input) {
                const verdict = step.verdicts[rid];
                counts[verdict]++;

                if (verdict === 'unknown') {
                    nullCells[rid] = step.conditionColumns
                        .filter((i) => trace.rows[rid][i] === null)
                        .map((i) => `t${i}`);
                }
            }

            return {
                after: {
                    ...before,
                    rids: step.output,
                    verdicts: Object.fromEntries(
                        step.output.map((rid) => [rid, 'pass' as const]),
                    ),
                },
                detail: {
                    kind: 'where',
                    verdicts: step.verdicts,
                    nullCells,
                    counts,
                },
            };
        }

        case 'select': {
            const columns = projectedColumns(step, tableColumns);
            const kept = new Set(columns.map((c) => c.key));
            const projected: Snapshot = {
                columns,
                rids: step.input,
                cells: step.values,
                verdicts: {},
                cut: null,
            };

            return {
                after: { ...projected, rids: step.output },
                detail: {
                    kind: 'select',
                    removedKeys: before.columns
                        .map((c) => c.key)
                        .filter((key) => !kept.has(key)),
                    projected,
                    duplicates: Object.keys(step.duplicateOf).map(Number),
                },
            };
        }

        case 'order':
            return {
                after: { ...before, rids: step.output, verdicts: {} },
                detail: { kind: 'order', terms: step.terms },
            };

        case 'limit': {
            const start = Math.min(step.offset, step.input.length);
            const end = start + step.output.length;

            return {
                after: { ...before, verdicts: {}, cut: { start, end } },
                detail: { kind: 'limit', start, end },
            };
        }
    }
}

function projectedColumns(
    step: TraceSelectStep,
    tableColumns: ColumnView[],
): ColumnView[] {
    return step.columns.map((column, j) => {
        if (column.source !== null) {
            return { ...tableColumns[column.source], label: column.label };
        }

        return {
            key: `p${j}`,
            label: column.label,
            width: columnWidth(
                column.label,
                step.input.map((rid) => step.values[rid][j]),
            ),
        };
    });
}

function labelFor(trace: Trace, step: TraceStep): string {
    switch (step.kind) {
        case 'from':
            return 'FROM';
        case 'where':
            return 'WHERE';
        case 'select':
            return step.distinct ? 'SELECT DISTINCT' : 'SELECT';
        case 'order':
            return 'ORDER BY';
        case 'limit':
            return trace.query.limit?.offset ? 'LIMIT · OFFSET' : 'LIMIT';
    }
}

function narrate(trace: Trace, step: TraceStep, before: Snapshot): string {
    switch (step.kind) {
        case 'from': {
            const n = step.output.length;
            const verb = n === 1 ? 'se lee' : 'se leen';

            return `FROM: ${verb} ${plural(n, 'fila', 'filas')} de la tabla ${trace.table}.`;
        }

        case 'where': {
            const total = step.input.length;
            const count = (v: Verdict): number =>
                step.input.filter((rid) => step.verdicts[rid] === v).length;
            const pass = count('pass');
            const fail = count('fail');
            const unknown = count('unknown');
            const rest: string[] = [];

            if (fail > 0) {
                rest.push(`${fail} no ${fail === 1 ? 'cumple' : 'cumplen'}`);
            }

            if (unknown > 0) {
                rest.push(
                    `${unknown} ${unknown === 1 ? 'es desconocida' : 'son desconocidas'} por NULL`,
                );
            }

            const head = `WHERE: ${pass} de ${plural(total, 'fila', 'filas')} ${pass === 1 ? 'cumple' : 'cumplen'}`;

            return rest.length > 0
                ? `${head}; ${rest.join(' y ')}. Solo pasan las que cumplen.`
                : `${head}.`;
        }

        case 'select': {
            const labels = step.columns.map((c) => c.label);
            const items = trace.query.items;
            let text =
                items.length === 1 && items[0].text.endsWith('*')
                    ? `SELECT: con * te quedas con todas las columnas (${labels.length}).`
                    : `SELECT: te quedas con ${plural(labels.length, 'columna', 'columnas')}: ${labels.join(', ')}.`;

            if (step.distinct) {
                const removed = step.input.length - step.output.length;
                text +=
                    removed > 0
                        ? ` DISTINCT junta ${plural(removed, 'fila repetida', 'filas repetidas')}.`
                        : ' DISTINCT no encuentra filas repetidas.';
            }

            return text;
        }

        case 'order': {
            const how = step.terms
                .map(
                    (t) =>
                        `${describeSortKey(trace, t.expression)} ${t.direction === 'asc' ? 'de menor a mayor (ASC)' : 'de mayor a menor (DESC)'}`,
                )
                .join(' y, si empatan, por ');

            return `ORDER BY: se ${step.input.length === 1 ? 'ordena' : 'ordenan'} ${plural(step.input.length, 'fila', 'filas')} por ${how}.`;
        }

        case 'limit': {
            const kept = step.output.length;
            const skippedCount = Math.min(step.offset, before.rids.length);
            const skipped =
                step.offset > 0
                    ? `se ${skippedCount === 1 ? 'salta' : 'saltan'} ${skippedCount} (OFFSET) y `
                    : '';

            return `LIMIT: ${skipped}solo ${kept === 1 ? 'pasa' : 'pasan'} ${kept} de ${plural(before.rids.length, 'fila', 'filas')}; el resto se queda fuera.`;
        }
    }
}

/** `ORDER BY 2` means "the 2nd column of the result": say which one. */
function describeSortKey(trace: Trace, expression: string): string {
    if (!/^\d+$/.test(expression)) {
        return expression;
    }

    const select = trace.steps.find(
        (s): s is TraceSelectStep => s.kind === 'select',
    );
    const column = select?.columns[Number(expression) - 1];

    return column
        ? `la columna ${expression} (${column.label})`
        : `la columna ${expression}`;
}
