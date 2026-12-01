// Tiny, dependency-free SQL tokenizer for the manual's formula and example
// snippets: enough to colour keywords, strings, numbers and comments. It is
// rendered as text nodes (never as HTML), so any input is safe.

export type SqlTokenKind =
    | 'keyword'
    | 'function'
    | 'string'
    | 'number'
    | 'comment'
    | 'punct'
    | 'text';

export type SqlToken = { kind: SqlTokenKind; value: string };

const KEYWORDS = new Set([
    'SELECT',
    'FROM',
    'WHERE',
    'AS',
    'AND',
    'OR',
    'NOT',
    'IN',
    'BETWEEN',
    'LIKE',
    'IS',
    'NULL',
    'DISTINCT',
    'ORDER',
    'BY',
    'ASC',
    'DESC',
    'LIMIT',
    'OFFSET',
    'GROUP',
    'HAVING',
    'JOIN',
    'ON',
    'CASE',
    'WHEN',
    'THEN',
    'ELSE',
    'END',
]);

const FUNCTIONS = new Set([
    'COALESCE',
    'COUNT',
    'SUM',
    'AVG',
    'MIN',
    'MAX',
    'ROUND',
    'UPPER',
    'LOWER',
    'LENGTH',
    'IFNULL',
]);

const PATTERN =
    /(--[^\n]*)|('(?:[^']|'')*'?)|(\d+(?:\.\d+)?)|([A-Za-z_áéíóúñÁÉÍÓÚÑ][\wáéíóúñÁÉÍÓÚÑ]*)|([(),;*=<>!+\-/.]+)|(\s+)|(.)/gu;

export function tokenizeSql(source: string): SqlToken[] {
    const tokens: SqlToken[] = [];

    for (const match of source.matchAll(PATTERN)) {
        const [value, comment, string, number, word, punct] = match;
        let kind: SqlTokenKind = 'text';

        if (comment) {
            kind = 'comment';
        } else if (string) {
            kind = 'string';
        } else if (number) {
            kind = 'number';
        } else if (word) {
            const upper = word.toUpperCase();
            kind = KEYWORDS.has(upper)
                ? 'keyword'
                : FUNCTIONS.has(upper)
                  ? 'function'
                  : 'text';
        } else if (punct) {
            kind = 'punct';
        }

        const last = tokens[tokens.length - 1];

        // Merge plain neighbours to keep the DOM small.
        if (last && last.kind === kind && kind === 'text') {
            last.value += value;
        } else {
            tokens.push({ kind, value });
        }
    }

    return tokens;
}
