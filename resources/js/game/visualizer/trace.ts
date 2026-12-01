// Builds an execution trace of a simple single-table SELECT, in LOGICAL order:
//   FROM → WHERE → SELECT → ORDER BY → LIMIT
//
// The trace is computed by running small derived queries against the same
// in-browser SQLite (`SqlClient`), each one tagging rows with their rowid
// (`__rid`). The final step is then checked against the real result of the
// player's query (the ORACLE): if they disagree we show nothing rather than
// something false.
//
// Everything except `traceQuery` is pure and can be exercised from
// `trace.examples.ts`.

import type { RunResult, SqlClient, SqlValue } from '../types';
import { parseSelect } from './parseSelect';
import type { OrderTerm, SelectQuery, UnsupportedReason } from './parseSelect';
import { tokenize } from './tokenize';

export const RID = '__rid';
const PASS = '__pass';

export type Verdict = 'pass' | 'fail' | 'unknown';

/** A projected column; `source` is the table column it shows unchanged, if any. */
export type ProjectedColumn = { label: string; source: number | null };

export type TraceFromStep = { kind: 'from'; output: number[] };

export type TraceWhereStep = {
    kind: 'where';
    input: number[];
    verdicts: Record<number, Verdict>;
    output: number[];
    /** Indexes of table columns mentioned in the condition. */
    conditionColumns: number[];
};

export type TraceSelectStep = {
    kind: 'select';
    distinct: boolean;
    columns: ProjectedColumn[];
    /** Projected values per rid (only rows that reached SELECT). */
    values: Record<number, SqlValue[]>;
    input: number[];
    output: number[];
    /** DISTINCT only: removed rid → rid of the row it merged into. */
    duplicateOf: Record<number, number>;
};

export type TraceOrderStep = {
    kind: 'order';
    terms: OrderTerm[];
    input: number[];
    output: number[];
};

export type TraceLimitStep = {
    kind: 'limit';
    count: number | null;
    offset: number;
    input: number[];
    output: number[];
};

export type TraceStep =
    | TraceFromStep
    | TraceWhereStep
    | TraceSelectStep
    | TraceOrderStep
    | TraceLimitStep;

export type TraceTable = { columns: string[]; rows: SqlValue[][] };

export type Trace = {
    table: string;
    tableColumns: string[];
    /** Every table row by rid, in table-column order. */
    rows: Record<number, SqlValue[]>;
    /** Every logical step present in the query, in execution order. */
    steps: TraceStep[];
    query: SelectQuery;
    /** What the trace says the query returns. */
    result: TraceTable;
    /** Whether row order is part of the result (ORDER BY or LIMIT present). */
    ordered: boolean;
};

// ---------------------------------------------------------------------------
// Derived queries
// ---------------------------------------------------------------------------

export type DerivedQueries = {
    from: string;
    where: string | null;
    projection: string;
    distinctOrder: string | null;
};

export function buildDerivedQueries(query: SelectQuery): DerivedQueries {
    const from = query.from.text;
    const where = query.where ? ` WHERE ${query.where.text}` : '';
    const order = query.orderBy ? ` ORDER BY ${query.orderBy.text}` : '';
    const condition = query.where?.text ?? '';

    return {
        from: `SELECT rowid AS ${RID}, * FROM ${from}`,
        where: query.where
            ? `SELECT rowid AS ${RID}, CASE WHEN (${condition}) THEN 1 WHEN NOT (${condition}) THEN 0 ELSE NULL END AS ${PASS} FROM ${from}`
            : null,
        // __rid goes LAST so ORDER BY ordinals (ORDER BY 2) keep their meaning.
        projection: `SELECT ${query.itemsText}, rowid AS ${RID} FROM ${from}${where}${query.distinct ? '' : order}`,
        distinctOrder: query.distinct
            ? `SELECT DISTINCT ${query.itemsText} FROM ${from}${where}${order}`
            : null,
    };
}

// ---------------------------------------------------------------------------
// Assembly (pure)
// ---------------------------------------------------------------------------

export type DerivedResults = {
    from: RunResult;
    where: RunResult | null;
    projection: RunResult;
    distinctOrder: RunResult | null;
};

export type AssembleFailure =
    | 'derived_error'
    | 'too_many_rows'
    | 'inconsistent';

export type AssembleResult =
    | { ok: true; trace: Trace }
    | { ok: false; reason: AssembleFailure };

const rowKey = (values: SqlValue[]): string => JSON.stringify(values);

export function assembleTrace(
    query: SelectQuery,
    results: DerivedResults,
): AssembleResult {
    const all = [
        results.from,
        results.where,
        results.projection,
        results.distinctOrder,
    ].filter((r): r is RunResult => r !== null);

    if (all.some((r) => !r.ok)) {
        return { ok: false, reason: 'derived_error' };
    }

    if (all.some((r) => r.truncated)) {
        return { ok: false, reason: 'too_many_rows' };
    }

    // ---- FROM
    const tableColumns = results.from.columns.slice(1);
    const rows: Record<number, SqlValue[]> = {};
    const fromOrder: number[] = [];

    for (const row of results.from.rows) {
        const rid = row[0];

        if (typeof rid !== 'number' || rid in rows) {
            return { ok: false, reason: 'inconsistent' };
        }

        rows[rid] = row.slice(1);
        fromOrder.push(rid);
    }

    const steps: TraceStep[] = [{ kind: 'from', output: fromOrder }];
    let current = fromOrder;

    // ---- WHERE
    if (query.where && results.where) {
        const verdicts: Record<number, Verdict> = {};

        for (const [rid, pass] of results.where.rows) {
            if (typeof rid !== 'number' || !(rid in rows)) {
                return { ok: false, reason: 'inconsistent' };
            }

            verdicts[rid] =
                pass === null
                    ? 'unknown'
                    : Number(pass) === 1
                      ? 'pass'
                      : 'fail';
        }

        if (fromOrder.some((rid) => verdicts[rid] === undefined)) {
            return { ok: false, reason: 'inconsistent' };
        }

        const output = fromOrder.filter((rid) => verdicts[rid] === 'pass');
        steps.push({
            kind: 'where',
            input: current,
            verdicts,
            output,
            conditionColumns: columnsMentioned(query.where.text, tableColumns),
        });
        current = output;
    }

    // ---- SELECT
    const projectedColumns = results.projection.columns.slice(0, -1);
    const values: Record<number, SqlValue[]> = {};
    const projectionOrder: number[] = [];

    for (const row of results.projection.rows) {
        const rid = row[row.length - 1];

        if (typeof rid !== 'number' || rid in values) {
            return { ok: false, reason: 'inconsistent' };
        }

        values[rid] = row.slice(0, -1);
        projectionOrder.push(rid);
    }

    if (
        projectionOrder.length !== current.length ||
        current.some((rid) => values[rid] === undefined)
    ) {
        return { ok: false, reason: 'inconsistent' };
    }

    const duplicateOf: Record<number, number> = {};
    let selectOutput = current;

    if (query.distinct) {
        const seen = new Map<string, number>();
        selectOutput = [];

        for (const rid of current) {
            const key = rowKey(values[rid]);
            const first = seen.get(key);

            if (first === undefined) {
                seen.set(key, rid);
                selectOutput.push(rid);
            } else {
                duplicateOf[rid] = first;
            }
        }
    }

    steps.push({
        kind: 'select',
        distinct: query.distinct,
        columns: matchSourceColumns(
            projectedColumns,
            tableColumns,
            current,
            rows,
            values,
        ),
        values,
        input: current,
        output: selectOutput,
        duplicateOf,
    });
    current = selectOutput;

    // ---- ORDER BY
    if (query.orderBy) {
        let output = projectionOrder;

        if (query.distinct) {
            if (!results.distinctOrder) {
                return { ok: false, reason: 'inconsistent' };
            }

            const byKey = new Map(
                current.map((rid) => [rowKey(values[rid]), rid]),
            );
            output = [];

            for (const row of results.distinctOrder.rows) {
                const rid = byKey.get(rowKey(row));

                if (rid === undefined) {
                    return { ok: false, reason: 'inconsistent' };
                }

                output.push(rid);
            }

            if (output.length !== current.length) {
                return { ok: false, reason: 'inconsistent' };
            }
        }

        steps.push({
            kind: 'order',
            terms: query.orderBy.terms,
            input: current,
            output,
        });
        current = output;
    }

    // ---- LIMIT / OFFSET
    if (query.limit) {
        const { count, offset } = query.limit;
        const output = current.slice(
            offset,
            count === null ? undefined : offset + count,
        );
        steps.push({ kind: 'limit', count, offset, input: current, output });
        current = output;
    }

    return {
        ok: true,
        trace: {
            table: query.from.table,
            tableColumns,
            rows,
            steps,
            query,
            result: {
                columns: projectedColumns,
                rows: current.map((rid) => values[rid]),
            },
            ordered: query.orderBy !== null || query.limit !== null,
        },
    };
}

/** Which projected columns are just a table column shown unchanged. */
function matchSourceColumns(
    projected: string[],
    tableColumns: string[],
    rids: number[],
    rows: Record<number, SqlValue[]>,
    values: Record<number, SqlValue[]>,
): ProjectedColumn[] {
    const used = new Set<number>();

    return projected.map((label, j) => {
        const source = tableColumns.findIndex(
            (name, i) =>
                !used.has(i) &&
                name.toLowerCase() === label.toLowerCase() &&
                rids.every((rid) => rows[rid][i] === values[rid][j]),
        );

        if (source === -1) {
            return { label, source: null };
        }

        used.add(source);

        return { label, source };
    });
}

/** Table columns named in an expression (best effort, used only for hints). */
export function columnsMentioned(
    expression: string,
    tableColumns: string[],
): number[] {
    const lexed = tokenize(expression);

    if (!lexed.ok) {
        return [];
    }

    const lower = tableColumns.map((c) => c.toLowerCase());
    const found = new Set<number>();

    lexed.tokens.forEach((token, i) => {
        const next = lexed.tokens[i + 1];

        if (token.kind !== 'word' && token.kind !== 'ident') {
            return;
        }

        if (
            next?.kind === 'symbol' &&
            (next.text === '(' || next.text === '.')
        ) {
            return;
        }

        const name =
            token.kind === 'ident' ? token.text.slice(1, -1) : token.text;
        const index = lower.indexOf(name.toLowerCase());

        if (index !== -1) {
            found.add(index);
        }
    });

    return [...found].sort((a, b) => a - b);
}

// ---------------------------------------------------------------------------
// Oracle (pure)
// ---------------------------------------------------------------------------

/** True when the trace's final table is exactly what SQLite returned. */
export function matchesRealResult(
    traced: TraceTable,
    real: RunResult,
    ordered: boolean,
): boolean {
    if (!real.ok || real.truncated) {
        return false;
    }

    if (
        traced.columns.length !== real.columns.length ||
        traced.columns.some((c, i) => c !== real.columns[i])
    ) {
        return false;
    }

    if (traced.rows.length !== real.rows.length) {
        return false;
    }

    const a = traced.rows.map(rowKey);
    const b = real.rows.map(rowKey);

    if (!ordered) {
        a.sort();
        b.sort();
    }

    return a.every((key, i) => key === b[i]);
}

// ---------------------------------------------------------------------------
// Orchestration (talks to the SqlClient)
// ---------------------------------------------------------------------------

export type UnavailableReason =
    | 'query_error'
    | 'too_many_rows'
    | 'derived_error'
    | 'inconsistent'
    | 'mismatch';

export type TraceOutcome =
    | { status: 'ready'; trace: Trace }
    | { status: 'unsupported'; reason: UnsupportedReason }
    | { status: 'unavailable'; reason: UnavailableReason };

export type VisualizerStatus = 'loading' | TraceOutcome['status'];

export async function traceQuery(
    client: SqlClient,
    setupSql: string,
    sql: string,
): Promise<TraceOutcome> {
    const parsed = parseSelect(sql);

    if (!parsed.ok) {
        return { status: 'unsupported', reason: parsed.reason };
    }

    const real = await client.run(setupSql, sql);

    if (!real.ok) {
        return { status: 'unavailable', reason: 'query_error' };
    }

    if (real.truncated) {
        return { status: 'unavailable', reason: 'too_many_rows' };
    }

    const derived = buildDerivedQueries(parsed.query);
    // Sequential on purpose: the worker runs one query at a time anyway.
    const results: DerivedResults = {
        from: await client.run(setupSql, derived.from),
        where: derived.where ? await client.run(setupSql, derived.where) : null,
        projection: await client.run(setupSql, derived.projection),
        distinctOrder: derived.distinctOrder
            ? await client.run(setupSql, derived.distinctOrder)
            : null,
    };

    const assembled = assembleTrace(parsed.query, results);

    if (!assembled.ok) {
        return { status: 'unavailable', reason: assembled.reason };
    }

    if (
        !matchesRealResult(
            assembled.trace.result,
            real,
            assembled.trace.ordered,
        )
    ) {
        return { status: 'unavailable', reason: 'mismatch' };
    }

    return { status: 'ready', trace: assembled.trace };
}
