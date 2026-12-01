// Documented examples for the visualizer's pure functions (there is no JS test
// runner in the project yet). Each case reads as "input → expected".
//
// `checkTraceExamples()` returns the list of failures (empty = all good). It can
// be called from the browser console in dev, e.g.
//   const m = await import('/resources/js/game/visualizer/trace.examples.ts');
//   m.checkTraceExamples();
// or wired into vitest later: `expect(checkTraceExamples()).toEqual([])`.

import type { RunResult, SqlValue, VisualStep } from '../types';
import { buildFrames } from './frames';
import { parseSelect } from './parseSelect';
import type { UnsupportedReason } from './parseSelect';
import { assembleTrace, buildDerivedQueries, matchesRealResult } from './trace';
import type { DerivedResults, TraceStep, Verdict } from './trace';

// ---------------------------------------------------------------------------
// 1. Parsing: which queries the visualizer accepts and how it reads them
// ---------------------------------------------------------------------------

type ParseExample = {
    sql: string;
    /** Logical steps present in the query, in execution order. */
    steps?: VisualStep[];
    distinct?: boolean;
    table?: string;
    alias?: string | null;
    where?: string;
    order?: { expression: string; direction: 'asc' | 'desc' }[];
    limit?: { count: number | null; offset: number };
    unsupported?: UnsupportedReason;
};

export const PARSE_EXAMPLES: ParseExample[] = [
    {
        sql: 'SELECT nombre FROM criaturas WHERE apodo IS NULL;',
        steps: ['from', 'where', 'select'],
        table: 'criaturas',
        alias: null,
        where: 'apodo IS NULL',
    },
    {
        sql: 'select c.nombre from criaturas as c where c.apodo is null',
        steps: ['from', 'where', 'select'],
        alias: 'c',
        where: 'c.apodo is null',
    },
    {
        sql: 'SELECT nombre, edad_meses FROM criaturas ORDER BY edad_meses DESC, nombre LIMIT 3 OFFSET 2',
        steps: ['from', 'select', 'order', 'limit'],
        order: [
            { expression: 'edad_meses', direction: 'desc' },
            { expression: 'nombre', direction: 'asc' },
        ],
        limit: { count: 3, offset: 2 },
    },
    {
        // SQLite's "LIMIT offset, count" form.
        sql: 'SELECT * FROM criaturas LIMIT 2, 5',
        steps: ['from', 'select', 'limit'],
        limit: { count: 5, offset: 2 },
    },
    {
        sql: "SELECT DISTINCT corral FROM criaturas c WHERE nombre LIKE 'B%' -- comentario",
        steps: ['from', 'where', 'select'],
        distinct: true,
        alias: 'c',
        where: "nombre LIKE 'B%'",
    },
    {
        // A string that looks like a clause must not confuse the parser.
        sql: "SELECT nombre FROM criaturas WHERE apodo = 'ORDER BY x' ORDER BY nombre",
        steps: ['from', 'where', 'select', 'order'],
        where: "apodo = 'ORDER BY x'",
    },
    {
        // min(a, b) is a scalar function, not an aggregate.
        sql: 'SELECT nombre, min(salud, 50) AS tope FROM criaturas',
        steps: ['from', 'select'],
    },
    { sql: '', unsupported: 'empty' },
    {
        sql: 'SELECT nombre FROM criaturas; SELECT 1',
        unsupported: 'multiple_statements',
    },
    { sql: 'WITH x AS (SELECT 1) SELECT * FROM x', unsupported: 'cte' },
    { sql: "UPDATE criaturas SET apodo = 'x'", unsupported: 'not_select' },
    {
        sql: 'SELECT c.nombre, e.elemento FROM criaturas c JOIN especies e ON e.especie = c.especie',
        unsupported: 'join',
    },
    {
        sql: 'SELECT * FROM criaturas, especies',
        unsupported: 'multiple_tables',
    },
    {
        sql: 'SELECT corral FROM criaturas GROUP BY corral',
        unsupported: 'group_by',
    },
    { sql: 'SELECT COUNT(*) FROM criaturas', unsupported: 'aggregate' },
    { sql: 'SELECT max(salud) FROM criaturas', unsupported: 'aggregate' },
    {
        sql: 'SELECT nombre FROM criaturas WHERE salud > (SELECT AVG(salud) FROM criaturas)',
        unsupported: 'subquery',
    },
    {
        sql: 'SELECT nombre FROM criaturas UNION SELECT nombre FROM especies',
        unsupported: 'compound',
    },
    { sql: 'SELECT 1 + 1', unsupported: 'no_from' },
    {
        sql: 'SELECT nombre FROM criaturas LIMIT 1 + 1',
        unsupported: 'limit_expression',
    },
    {
        sql: "SELECT nombre FROM criaturas WHERE apodo = 'sin cerrar",
        unsupported: 'syntax',
    },
];

// ---------------------------------------------------------------------------
// 2. Derived queries generated for one query
// ---------------------------------------------------------------------------

export const DERIVED_EXAMPLE = {
    sql: 'SELECT c.nombre FROM criaturas AS c WHERE c.apodo IS NULL ORDER BY c.edad_meses',
    expected: {
        from: 'SELECT rowid AS __rid, * FROM criaturas AS c',
        where: 'SELECT rowid AS __rid, CASE WHEN (c.apodo IS NULL) THEN 1 WHEN NOT (c.apodo IS NULL) THEN 0 ELSE NULL END AS __pass FROM criaturas AS c',
        projection:
            'SELECT c.nombre, rowid AS __rid FROM criaturas AS c WHERE c.apodo IS NULL ORDER BY c.edad_meses',
        distinctOrder: null,
    },
};

// ---------------------------------------------------------------------------
// 3. Assembling a trace from (fake) derived results
// ---------------------------------------------------------------------------
//
// Table used by every case (rowid = id):
//   id | nombre  | apodo | edad_meses
//    1 | Bruma   | 'Bru' | 14
//    2 | Tizón   | NULL  | 30
//    3 | Lumi    | 'Lu'  | 8
//    4 | Rocalla | NULL  | 52

const ok = (columns: string[], rows: SqlValue[][]): RunResult => ({
    ok: true,
    error: null,
    columns,
    rows,
    truncated: false,
    ms: 0,
});

const FROM_RESULT = ok(
    ['__rid', 'id', 'nombre', 'apodo', 'edad_meses'],
    [
        [1, 1, 'Bruma', 'Bru', 14],
        [2, 2, 'Tizón', null, 30],
        [3, 3, 'Lumi', 'Lu', 8],
        [4, 4, 'Rocalla', null, 52],
    ],
);

type StepSummary =
    | { kind: 'from'; output: number[] }
    | { kind: 'where'; verdicts: Record<number, Verdict>; output: number[] }
    | {
          kind: 'select';
          columns: string[];
          output: number[];
          duplicateOf?: Record<number, number>;
      }
    | { kind: 'order'; output: number[] }
    | { kind: 'limit'; output: number[] };

type AssembleExample = {
    title: string;
    sql: string;
    results: Omit<DerivedResults, 'from'>;
    /** Result the real query returns (what the oracle compares with). */
    real: RunResult;
    steps: StepSummary[];
    /** Narration of the WHERE frame, when there is one. */
    whereNarration?: string;
};

export const ASSEMBLE_EXAMPLES: AssembleExample[] = [
    {
        title: 'IS NULL: solo pasan las criaturas sin apodo',
        sql: 'SELECT nombre FROM criaturas WHERE apodo IS NULL',
        results: {
            where: ok(
                ['__rid', '__pass'],
                [
                    [1, 0],
                    [2, 1],
                    [3, 0],
                    [4, 1],
                ],
            ),
            projection: ok(
                ['nombre', '__rid'],
                [
                    ['Tizón', 2],
                    ['Rocalla', 4],
                ],
            ),
            distinctOrder: null,
        },
        real: ok(['nombre'], [['Tizón'], ['Rocalla']]),
        steps: [
            { kind: 'from', output: [1, 2, 3, 4] },
            {
                kind: 'where',
                verdicts: { 1: 'fail', 2: 'pass', 3: 'fail', 4: 'pass' },
                output: [2, 4],
            },
            { kind: 'select', columns: ['nombre'], output: [2, 4] },
        ],
        whereNarration:
            'WHERE: 2 de 4 filas cumplen; 2 no cumplen. Solo pasan las que cumplen.',
    },
    {
        title: '= NULL: todas las filas quedan DESCONOCIDAS y no pasa ninguna',
        sql: 'SELECT nombre FROM criaturas WHERE apodo = NULL',
        results: {
            where: ok(
                ['__rid', '__pass'],
                [
                    [1, null],
                    [2, null],
                    [3, null],
                    [4, null],
                ],
            ),
            projection: ok(['nombre', '__rid'], []),
            distinctOrder: null,
        },
        real: ok(['nombre'], []),
        steps: [
            { kind: 'from', output: [1, 2, 3, 4] },
            {
                kind: 'where',
                verdicts: {
                    1: 'unknown',
                    2: 'unknown',
                    3: 'unknown',
                    4: 'unknown',
                },
                output: [],
            },
            { kind: 'select', columns: ['nombre'], output: [] },
        ],
        whereNarration:
            'WHERE: 0 de 4 filas cumplen; 4 son desconocidas por NULL. Solo pasan las que cumplen.',
    },
    {
        title: "<> 'Bru': las filas con apodo NULL tampoco pasan",
        sql: "SELECT nombre FROM criaturas WHERE apodo <> 'Bru'",
        results: {
            where: ok(
                ['__rid', '__pass'],
                [
                    [1, 0],
                    [2, null],
                    [3, 1],
                    [4, null],
                ],
            ),
            projection: ok(['nombre', '__rid'], [['Lumi', 3]]),
            distinctOrder: null,
        },
        real: ok(['nombre'], [['Lumi']]),
        steps: [
            { kind: 'from', output: [1, 2, 3, 4] },
            {
                kind: 'where',
                verdicts: { 1: 'fail', 2: 'unknown', 3: 'pass', 4: 'unknown' },
                output: [3],
            },
            { kind: 'select', columns: ['nombre'], output: [3] },
        ],
        whereNarration:
            'WHERE: 1 de 4 filas cumple; 1 no cumple y 2 son desconocidas por NULL. Solo pasan las que cumplen.',
    },
    {
        title: 'ORDER BY DESC + LIMIT: las dos criaturas de más edad',
        sql: 'SELECT nombre, edad_meses FROM criaturas ORDER BY edad_meses DESC LIMIT 2',
        results: {
            where: null,
            projection: ok(
                ['nombre', 'edad_meses', '__rid'],
                [
                    ['Rocalla', 52, 4],
                    ['Tizón', 30, 2],
                    ['Bruma', 14, 1],
                    ['Lumi', 8, 3],
                ],
            ),
            distinctOrder: null,
        },
        real: ok(
            ['nombre', 'edad_meses'],
            [
                ['Rocalla', 52],
                ['Tizón', 30],
            ],
        ),
        steps: [
            { kind: 'from', output: [1, 2, 3, 4] },
            {
                kind: 'select',
                columns: ['nombre', 'edad_meses'],
                output: [1, 2, 3, 4],
            },
            { kind: 'order', output: [4, 2, 1, 3] },
            { kind: 'limit', output: [4, 2] },
        ],
    },
    {
        title: 'DISTINCT sobre una columna calculada: 4 filas se juntan en 2',
        sql: 'SELECT DISTINCT apodo IS NULL AS sin_apodo FROM criaturas',
        results: {
            where: null,
            projection: ok(
                ['sin_apodo', '__rid'],
                [
                    [0, 1],
                    [1, 2],
                    [0, 3],
                    [1, 4],
                ],
            ),
            distinctOrder: null,
        },
        real: ok(['sin_apodo'], [[0], [1]]),
        steps: [
            { kind: 'from', output: [1, 2, 3, 4] },
            {
                kind: 'select',
                columns: ['sin_apodo'],
                output: [1, 2],
                duplicateOf: { 3: 1, 4: 2 },
            },
        ],
    },
];

/** ORACLE: a trace whose final rows differ from the real ones is rejected. */
export const ORACLE_EXAMPLE = {
    traced: {
        columns: ['nombre'],
        rows: [['Tizón'], ['Rocalla']] as SqlValue[][],
    },
    realSameRowsOtherOrder: ok(['nombre'], [['Rocalla'], ['Tizón']]),
    // unordered query → accepted; ordered query (ORDER BY / LIMIT) → rejected
    expected: { unordered: true, ordered: false },
};

// ---------------------------------------------------------------------------
// Self-check
// ---------------------------------------------------------------------------

const same = (a: unknown, b: unknown): boolean =>
    JSON.stringify(a) === JSON.stringify(b);

function summarize(step: TraceStep): StepSummary {
    switch (step.kind) {
        case 'from':
            return { kind: 'from', output: step.output };
        case 'where':
            return {
                kind: 'where',
                verdicts: step.verdicts,
                output: step.output,
            };
        case 'select':
            return Object.keys(step.duplicateOf).length > 0
                ? {
                      kind: 'select',
                      columns: step.columns.map((c) => c.label),
                      output: step.output,
                      duplicateOf: step.duplicateOf,
                  }
                : {
                      kind: 'select',
                      columns: step.columns.map((c) => c.label),
                      output: step.output,
                  };
        case 'order':
            return { kind: 'order', output: step.output };
        case 'limit':
            return { kind: 'limit', output: step.output };
    }
}

export function checkTraceExamples(): string[] {
    const failures: string[] = [];

    for (const example of PARSE_EXAMPLES) {
        const parsed = parseSelect(example.sql);
        const label = `parse «${example.sql}»`;

        if (example.unsupported) {
            if (parsed.ok || parsed.reason !== example.unsupported) {
                failures.push(
                    `${label}: expected ${example.unsupported}, got ${parsed.ok ? 'ok' : parsed.reason}`,
                );
            }

            continue;
        }

        if (!parsed.ok) {
            failures.push(`${label}: unexpected ${parsed.reason}`);
            continue;
        }

        const q = parsed.query;
        const steps = (
            ['from', 'where', 'select', 'order', 'limit'] as const
        ).filter((s) => q.spans[s] !== undefined);
        const checks: [string, unknown, unknown][] = [
            ['steps', example.steps, steps],
            ['distinct', example.distinct, q.distinct],
            ['table', example.table, q.from.table],
            ['alias', example.alias, q.from.alias],
            ['where', example.where, q.where?.text],
            [
                'order',
                example.order,
                q.orderBy?.terms.map((t) => ({
                    expression: t.expression,
                    direction: t.direction,
                })),
            ],
            ['limit', example.limit, q.limit],
        ];

        for (const [name, expected, actual] of checks) {
            if (expected !== undefined && !same(expected, actual)) {
                failures.push(
                    `${label}: ${name} expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`,
                );
            }
        }
    }

    const derivedParse = parseSelect(DERIVED_EXAMPLE.sql);

    if (
        !derivedParse.ok ||
        !same(buildDerivedQueries(derivedParse.query), DERIVED_EXAMPLE.expected)
    ) {
        failures.push('derived queries differ from DERIVED_EXAMPLE.expected');
    }

    for (const example of ASSEMBLE_EXAMPLES) {
        const parsed = parseSelect(example.sql);

        if (!parsed.ok) {
            failures.push(`${example.title}: does not parse`);
            continue;
        }

        const assembled = assembleTrace(parsed.query, {
            from: FROM_RESULT,
            ...example.results,
        });

        if (!assembled.ok) {
            failures.push(
                `${example.title}: assemble failed (${assembled.reason})`,
            );
            continue;
        }

        const { trace } = assembled;
        const summary = trace.steps.map(summarize);

        if (!same(summary, example.steps)) {
            failures.push(
                `${example.title}: steps ${JSON.stringify(summary)} ≠ ${JSON.stringify(example.steps)}`,
            );
        }

        if (!matchesRealResult(trace.result, example.real, trace.ordered)) {
            failures.push(`${example.title}: oracle rejected a correct trace`);
        }

        if (example.whereNarration) {
            const where = buildFrames(trace, ['where']).frames.find(
                (frame) => frame.kind === 'where',
            );

            if (where?.narration !== example.whereNarration) {
                failures.push(
                    `${example.title}: narration «${where?.narration}» ≠ «${example.whereNarration}»`,
                );
            }
        }
    }

    const { traced, realSameRowsOtherOrder, expected } = ORACLE_EXAMPLE;

    if (
        matchesRealResult(traced, realSameRowsOtherOrder, false) !==
            expected.unordered ||
        matchesRealResult(traced, realSameRowsOtherOrder, true) !==
            expected.ordered
    ) {
        failures.push('oracle ordering rules');
    }

    return failures;
}
