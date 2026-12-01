// Small SQLite tokenizer for the execution visualizer.
// It only needs to be good enough to find clause boundaries; comments are dropped,
// every token keeps its [start, end) offsets into the original text.

export type TokenKind =
    | 'word' // unquoted identifier or keyword
    | 'ident' // "quoted", [bracketed] or `backticked` identifier
    | 'string'
    | 'number'
    | 'blob'
    | 'param'
    | 'symbol';

export type Token = {
    kind: TokenKind;
    text: string;
    /** Upper-cased text for words, raw text otherwise. */
    upper: string;
    start: number;
    end: number;
};

export type TokenizeResult =
    | { ok: true; tokens: Token[] }
    | { ok: false; error: string; at: number };

const TWO_CHAR_SYMBOLS = new Set([
    '||',
    '<=',
    '>=',
    '<>',
    '!=',
    '==',
    '<<',
    '>>',
    '->',
]);
const ONE_CHAR_SYMBOLS = new Set('(),;.+-*/%<>=&|~');

const WORD_START = /[\p{L}_]/u;
const WORD_PART = /[\p{L}\p{N}_$]/u;
const DIGIT = /[0-9]/;

export function tokenize(sql: string): TokenizeResult {
    const tokens: Token[] = [];
    let i = 0;

    const push = (kind: TokenKind, start: number, end: number): void => {
        const text = sql.slice(start, end);
        tokens.push({
            kind,
            text,
            upper: kind === 'word' ? text.toUpperCase() : text,
            start,
            end,
        });
    };

    while (i < sql.length) {
        const ch = sql[i];
        const next = sql[i + 1] ?? '';

        if (/\s/.test(ch)) {
            i++;
            continue;
        }

        if (ch === '-' && next === '-') {
            const newline = sql.indexOf('\n', i);
            i = newline === -1 ? sql.length : newline + 1;
            continue;
        }

        if (ch === '/' && next === '*') {
            const close = sql.indexOf('*/', i + 2);
            i = close === -1 ? sql.length : close + 2;
            continue;
        }

        if ((ch === 'x' || ch === 'X') && next === "'") {
            const end = scanQuoted(sql, i + 1, "'");

            if (end === -1) {
                return { ok: false, error: 'unterminated_blob', at: i };
            }

            push('blob', i, end);
            i = end;
            continue;
        }

        if (ch === "'") {
            const end = scanQuoted(sql, i, "'");

            if (end === -1) {
                return { ok: false, error: 'unterminated_string', at: i };
            }

            push('string', i, end);
            i = end;
            continue;
        }

        if (ch === '"' || ch === '`') {
            const end = scanQuoted(sql, i, ch);

            if (end === -1) {
                return { ok: false, error: 'unterminated_identifier', at: i };
            }

            push('ident', i, end);
            i = end;
            continue;
        }

        if (ch === '[') {
            const close = sql.indexOf(']', i + 1);

            if (close === -1) {
                return { ok: false, error: 'unterminated_identifier', at: i };
            }

            push('ident', i, close + 1);
            i = close + 1;
            continue;
        }

        if (DIGIT.test(ch) || (ch === '.' && DIGIT.test(next))) {
            const end = scanNumber(sql, i);
            push('number', i, end);
            i = end;
            continue;
        }

        if (WORD_START.test(ch)) {
            let end = i + 1;

            while (end < sql.length && WORD_PART.test(sql[end])) {
                end++;
            }

            push('word', i, end);
            i = end;
            continue;
        }

        if (ch === '?' || ch === ':' || ch === '@' || ch === '$') {
            let end = i + 1;

            while (end < sql.length && WORD_PART.test(sql[end])) {
                end++;
            }

            push('param', i, end);
            i = end;
            continue;
        }

        const pair = ch + next;

        if (TWO_CHAR_SYMBOLS.has(pair)) {
            push('symbol', i, i + 2);
            i += 2;
            continue;
        }

        if (ONE_CHAR_SYMBOLS.has(ch)) {
            push('symbol', i, i + 1);
            i++;
            continue;
        }

        return { ok: false, error: 'unexpected_character', at: i };
    }

    return { ok: true, tokens };
}

/** Returns the index just after the closing quote, or -1. Doubled quotes escape. */
function scanQuoted(sql: string, openAt: number, quote: string): number {
    let i = openAt + 1;

    while (i < sql.length) {
        if (sql[i] === quote) {
            if (sql[i + 1] === quote) {
                i += 2;
                continue;
            }

            return i + 1;
        }

        i++;
    }

    return -1;
}

function scanNumber(sql: string, start: number): number {
    let i = start;

    if (sql[i] === '0' && (sql[i + 1] === 'x' || sql[i + 1] === 'X')) {
        i += 2;

        while (i < sql.length && /[0-9a-fA-F]/.test(sql[i])) {
            i++;
        }

        return i;
    }

    while (i < sql.length && /[0-9_]/.test(sql[i])) {
        i++;
    }

    if (sql[i] === '.') {
        i++;

        while (i < sql.length && /[0-9_]/.test(sql[i])) {
            i++;
        }
    }

    if (sql[i] === 'e' || sql[i] === 'E') {
        let j = i + 1;

        if (sql[j] === '+' || sql[j] === '-') {
            j++;
        }

        if (DIGIT.test(sql[j] ?? '')) {
            i = j;

            while (i < sql.length && DIGIT.test(sql[i])) {
                i++;
            }
        }
    }

    return i;
}
