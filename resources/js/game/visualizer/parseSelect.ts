// Recognises the single-table SELECT shape the visualizer can animate:
//   SELECT [DISTINCT|ALL] items FROM table [[AS] alias] [WHERE cond]
//          [ORDER BY terms] [LIMIT n [OFFSET m] | LIMIT m, n] [;]
// Anything else (JOIN, GROUP BY, aggregates, subqueries, UNION, WITH, windows…)
// is reported as unsupported instead of being half-understood.

import type { VisualStep } from '../types';
import { tokenize } from './tokenize';
import type { Token } from './tokenize';

export type Span = { start: number; end: number };

export type Fragment = { text: string; span: Span };

export type SortDirection = 'asc' | 'desc';

export type OrderTerm = {
    /** Full term as written, including ASC/DESC/NULLS …: reused in derived SQL. */
    text: string;
    /** Only the expression part, for narration. */
    expression: string;
    direction: SortDirection;
};

export type SelectQuery = {
    distinct: boolean;
    items: Fragment[];
    /** Original text of the whole select list (from first to last item). */
    itemsText: string;
    from: {
        table: string;
        alias: string | null;
        /** `table [AS alias]` exactly as written. */
        text: string;
    };
    where: Fragment | null;
    orderBy: { terms: OrderTerm[]; text: string } | null;
    /** count === null means "no limit" (negative LIMIT in SQLite). */
    limit: { count: number | null; offset: number } | null;
    /** Span of each clause present in the query, for highlighting. */
    spans: Partial<Record<VisualStep, Span>>;
};

export type UnsupportedReason =
    | 'empty'
    | 'syntax'
    | 'not_select'
    | 'multiple_statements'
    | 'cte'
    | 'compound'
    | 'subquery'
    | 'join'
    | 'multiple_tables'
    | 'group_by'
    | 'aggregate'
    | 'window'
    | 'no_from'
    | 'limit_expression'
    | 'other';

export type ParseResult =
    | { ok: true; query: SelectQuery }
    | { ok: false; reason: UnsupportedReason };

const AGGREGATES = new Set([
    'COUNT',
    'SUM',
    'AVG',
    'TOTAL',
    'GROUP_CONCAT',
    'STRING_AGG',
]);
const MIN_MAX = new Set(['MIN', 'MAX']);
const JOIN_WORDS = new Set([
    'JOIN',
    'NATURAL',
    'CROSS',
    'INNER',
    'LEFT',
    'RIGHT',
    'FULL',
    'OUTER',
    'USING',
    'ON',
]);
const NOT_AN_ALIAS = new Set([...JOIN_WORDS, 'INDEXED', 'NOT', 'AS']);

type Clause = 'FROM' | 'WHERE' | 'ORDER' | 'LIMIT';
const CLAUSE_ORDER: Clause[] = ['FROM', 'WHERE', 'ORDER', 'LIMIT'];

const fail = (reason: UnsupportedReason): ParseResult => ({
    ok: false,
    reason,
});

const isWord = (token: Token | undefined, upper: string): boolean =>
    token?.kind === 'word' && token.upper === upper;

const isSymbol = (token: Token | undefined, text: string): boolean =>
    token?.kind === 'symbol' && token.text === text;

export function parseSelect(sql: string): ParseResult {
    const lexed = tokenize(sql);

    if (!lexed.ok) {
        return fail('syntax');
    }

    const tokens = [...lexed.tokens];

    while (tokens.length > 0 && isSymbol(tokens[tokens.length - 1], ';')) {
        tokens.pop();
    }

    if (tokens.length === 0) {
        return fail('empty');
    }

    if (tokens.some((t) => isSymbol(t, ';'))) {
        return fail('multiple_statements');
    }

    if (isWord(tokens[0], 'WITH')) {
        return fail('cte');
    }

    if (!isWord(tokens[0], 'SELECT')) {
        return fail('not_select');
    }

    const shapeProblem = findUnsupportedShape(tokens);

    if (shapeProblem) {
        return fail(shapeProblem);
    }

    const clauses = findClauses(tokens);

    if (clauses === null) {
        return fail('syntax');
    }

    if (clauses.FROM === undefined) {
        return fail('no_from');
    }

    const present = CLAUSE_ORDER.filter((c) => clauses[c] !== undefined);
    const partEnd = (clause: Clause): number => {
        const next = present[present.indexOf(clause) + 1];

        return next === undefined ? tokens.length : (clauses[next] as number);
    };
    const slice = (from: Token[]): Fragment => ({
        text: sql.slice(from[0].start, from[from.length - 1].end),
        span: { start: from[0].start, end: from[from.length - 1].end },
    });

    // ---- SELECT list
    let listStart = 1;
    let distinct = false;

    if (isWord(tokens[1], 'DISTINCT') || isWord(tokens[1], 'ALL')) {
        distinct = tokens[1].upper === 'DISTINCT';
        listStart = 2;
    }

    const listTokens = tokens.slice(listStart, clauses.FROM);
    const itemGroups = splitTopLevel(listTokens);

    if (listTokens.length === 0 || itemGroups.some((g) => g.length === 0)) {
        return fail('syntax');
    }

    const items = itemGroups.map(slice);
    const spans: Partial<Record<VisualStep, Span>> = {
        select: { start: tokens[0].start, end: listTokens.at(-1)!.end },
    };

    // ---- FROM
    const fromTokens = tokens.slice(clauses.FROM + 1, partEnd('FROM'));
    const from = parseFrom(fromTokens);

    if (!from.ok) {
        return fail(from.reason);
    }

    spans.from = {
        start: tokens[clauses.FROM].start,
        end: fromTokens.at(-1)!.end,
    };

    // ---- WHERE
    let where: Fragment | null = null;

    if (clauses.WHERE !== undefined) {
        const condition = tokens.slice(clauses.WHERE + 1, partEnd('WHERE'));

        if (condition.length === 0) {
            return fail('syntax');
        }

        where = slice(condition);
        spans.where = {
            start: tokens[clauses.WHERE].start,
            end: where.span.end,
        };
    }

    // ---- ORDER BY
    let orderBy: SelectQuery['orderBy'] = null;

    if (clauses.ORDER !== undefined) {
        const termTokens = tokens.slice(clauses.ORDER + 2, partEnd('ORDER'));
        const groups = splitTopLevel(termTokens);

        if (termTokens.length === 0 || groups.some((g) => g.length === 0)) {
            return fail('syntax');
        }

        const terms: OrderTerm[] = [];

        for (const group of groups) {
            const term = parseOrderTerm(sql, group);

            if (term === null) {
                return fail('syntax');
            }

            terms.push(term);
        }

        orderBy = { terms, text: slice(termTokens).text };
        spans.order = {
            start: tokens[clauses.ORDER].start,
            end: termTokens.at(-1)!.end,
        };
    }

    // ---- LIMIT / OFFSET
    let limit: SelectQuery['limit'] = null;

    if (clauses.LIMIT !== undefined) {
        const limitTokens = tokens.slice(clauses.LIMIT + 1);
        const parsed = parseLimit(limitTokens);

        if (!parsed.ok) {
            return fail(parsed.reason);
        }

        limit = parsed.limit;
        spans.limit = {
            start: tokens[clauses.LIMIT].start,
            end: limitTokens.at(-1)!.end,
        };
    }

    return {
        ok: true,
        query: {
            distinct,
            items,
            itemsText: slice(listTokens).text,
            from: {
                table: from.table,
                alias: from.alias,
                text: slice(fromTokens).text,
            },
            where,
            orderBy,
            limit,
            spans,
        },
    };
}

/** Rejects constructs the visualizer cannot show honestly. */
function findUnsupportedShape(tokens: Token[]): UnsupportedReason | null {
    let depth = 0;

    for (let i = 0; i < tokens.length; i++) {
        const token = tokens[i];

        if (isSymbol(token, '(')) {
            depth++;
            continue;
        }

        if (isSymbol(token, ')')) {
            depth--;

            if (depth < 0) {
                return 'syntax';
            }

            continue;
        }

        if (token.kind !== 'word') {
            continue;
        }

        switch (token.upper) {
            case 'SELECT':
                if (i > 0) {
                    return 'subquery';
                }

                break;
            case 'VALUES':
                return 'subquery';
            case 'WITH':
                return 'cte';
            case 'UNION':
            case 'INTERSECT':
            case 'EXCEPT':
                return 'compound';
            case 'JOIN':
                return 'join';
            case 'GROUP':
            case 'HAVING':
                return 'group_by';
            case 'OVER':
            case 'WINDOW':
                return 'window';
        }

        if (isSymbol(tokens[i + 1], '(') && isAggregateCall(tokens, i)) {
            return 'aggregate';
        }
    }

    return depth === 0 ? null : 'syntax';
}

function isAggregateCall(tokens: Token[], nameAt: number): boolean {
    const name = tokens[nameAt].upper;

    if (AGGREGATES.has(name)) {
        return true;
    }

    if (!MIN_MAX.has(name)) {
        return false;
    }

    // min(x) / max(x) aggregate; min(a, b) / max(a, b) are scalar.
    let depth = 0;

    for (let i = nameAt + 1; i < tokens.length; i++) {
        if (isSymbol(tokens[i], '(')) {
            depth++;
        } else if (isSymbol(tokens[i], ')')) {
            depth--;

            if (depth === 0) {
                return true;
            }
        } else if (depth === 1 && isSymbol(tokens[i], ',')) {
            return false;
        }
    }

    return true;
}

/** Index of each top-level clause keyword, or null if they are repeated/out of order. */
function findClauses(tokens: Token[]): Partial<Record<Clause, number>> | null {
    const found: Partial<Record<Clause, number>> = {};
    let depth = 0;
    let lastRank = -1;

    for (let i = 1; i < tokens.length; i++) {
        const token = tokens[i];

        if (isSymbol(token, '(')) {
            depth++;
        } else if (isSymbol(token, ')')) {
            depth--;
        }

        if (depth !== 0 || token.kind !== 'word') {
            continue;
        }

        const clause = CLAUSE_ORDER.find((c) => c === token.upper);

        if (clause === undefined) {
            continue;
        }

        if (clause === 'ORDER' && !isWord(tokens[i + 1], 'BY')) {
            return null;
        }

        const rank = CLAUSE_ORDER.indexOf(clause);

        if (found[clause] !== undefined || rank < lastRank) {
            return null;
        }

        found[clause] = i;
        lastRank = rank;
    }

    return found;
}

function splitTopLevel(tokens: Token[]): Token[][] {
    const groups: Token[][] = [[]];
    let depth = 0;

    for (const token of tokens) {
        if (isSymbol(token, '(')) {
            depth++;
        } else if (isSymbol(token, ')')) {
            depth--;
        }

        if (depth === 0 && isSymbol(token, ',')) {
            groups.push([]);
            continue;
        }

        groups[groups.length - 1].push(token);
    }

    return groups;
}

type FromResult =
    | { ok: true; table: string; alias: string | null }
    | { ok: false; reason: UnsupportedReason };

function parseFrom(tokens: Token[]): FromResult {
    const isName = (t: Token | undefined): boolean =>
        t !== undefined && (t.kind === 'word' || t.kind === 'ident');

    if (!isName(tokens[0])) {
        return { ok: false, reason: tokens.length === 0 ? 'syntax' : 'other' };
    }

    let i = 1;
    let table = tokens[0].text;

    if (isSymbol(tokens[1], '.') && isName(tokens[2])) {
        table = `${tokens[0].text}.${tokens[2].text}`;
        i = 3;
    }

    let alias: string | null = null;
    const rest = tokens.slice(i);

    if (rest.length === 2 && isWord(rest[0], 'AS') && isName(rest[1])) {
        alias = rest[1].text;
    } else if (
        rest.length === 1 &&
        isName(rest[0]) &&
        !(rest[0].kind === 'word' && NOT_AN_ALIAS.has(rest[0].upper))
    ) {
        alias = rest[0].text;
    } else if (rest.length > 0) {
        if (rest.some((t) => isSymbol(t, ','))) {
            return { ok: false, reason: 'multiple_tables' };
        }

        if (rest.some((t) => t.kind === 'word' && JOIN_WORDS.has(t.upper))) {
            return { ok: false, reason: 'join' };
        }

        return { ok: false, reason: 'other' };
    }

    return { ok: true, table, alias };
}

function parseOrderTerm(sql: string, tokens: Token[]): OrderTerm | null {
    let end = tokens.length;

    if (
        end >= 3 &&
        isWord(tokens[end - 2], 'NULLS') &&
        (isWord(tokens[end - 1], 'FIRST') || isWord(tokens[end - 1], 'LAST'))
    ) {
        end -= 2;
    }

    let direction: SortDirection = 'asc';

    if (isWord(tokens[end - 1], 'ASC') || isWord(tokens[end - 1], 'DESC')) {
        direction = tokens[end - 1].upper === 'DESC' ? 'desc' : 'asc';
        end -= 1;
    }

    if (end === 0) {
        return null;
    }

    return {
        text: sql.slice(tokens[0].start, tokens[tokens.length - 1].end),
        expression: sql.slice(tokens[0].start, tokens[end - 1].end),
        direction,
    };
}

type LimitResult =
    | { ok: true; limit: { count: number | null; offset: number } }
    | { ok: false; reason: UnsupportedReason };

function parseLimit(tokens: Token[]): LimitResult {
    const offsetAt = tokens.findIndex((t) => isWord(t, 'OFFSET'));
    const commaAt = tokens.findIndex((t) => isSymbol(t, ','));

    let countTokens = tokens;
    let offsetTokens: Token[] = [];

    if (offsetAt !== -1 && commaAt !== -1) {
        return { ok: false, reason: 'syntax' };
    }

    if (offsetAt !== -1) {
        countTokens = tokens.slice(0, offsetAt);
        offsetTokens = tokens.slice(offsetAt + 1);
    } else if (commaAt !== -1) {
        // SQLite: LIMIT <offset>, <count>
        offsetTokens = tokens.slice(0, commaAt);
        countTokens = tokens.slice(commaAt + 1);
    }

    if (
        countTokens.length === 0 ||
        ((offsetAt !== -1 || commaAt !== -1) && offsetTokens.length === 0)
    ) {
        return { ok: false, reason: 'syntax' };
    }

    const count = readInteger(countTokens);
    const offset = offsetTokens.length === 0 ? 0 : readInteger(offsetTokens);

    if (count === null || offset === null) {
        return { ok: false, reason: 'limit_expression' };
    }

    return {
        ok: true,
        limit: { count: count < 0 ? null : count, offset: Math.max(0, offset) },
    };
}

/** Accepts `12`, `+12` or `-1`; anything else is an expression we do not evaluate. */
function readInteger(tokens: Token[]): number | null {
    let sign = 1;
    let rest = tokens;

    if (
        rest.length === 2 &&
        (isSymbol(rest[0], '-') || isSymbol(rest[0], '+'))
    ) {
        sign = rest[0].text === '-' ? -1 : 1;
        rest = rest.slice(1);
    }

    if (rest.length !== 1 || rest[0].kind !== 'number') {
        return null;
    }

    if (!/^\d+$/.test(rest[0].text)) {
        return null;
    }

    return sign * Number.parseInt(rest[0].text, 10);
}
