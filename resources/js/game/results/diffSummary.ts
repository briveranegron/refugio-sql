import { DIFF_ROW_LIMIT, HIDDEN_COLUMN } from '../types';
import type { ResultDiff, SqlValue } from '../types';

const rowsWord = (n: number): string => (n === 1 ? '1 fila' : `${n} filas`);

const columnsWord = (n: number): string =>
    n === 1 ? '1 columna' : `${n} columnas`;

const codeList = (names: string[]): string =>
    names.map((name) => `\`${name}\``).join(', ');

/** Columns where every row is NULL (or every row is not NULL). */
function nullPattern(columns: string[], rows: SqlValue[][]): string | null {
    if (rows.length < 2) {
        return null;
    }

    const allNull = columns.find((_, c) =>
        rows.every((row) => row[c] === null),
    );

    return allNull ? `todas tienen \`${allNull}\` vacío (NULL)` : null;
}

/** Same columns in any order; hidden expected names match any column. */
function sameColumns(actual: string[], expected: string[]): boolean {
    if (actual.length !== expected.length) {
        return false;
    }

    const remaining = actual.map((name) => name.toLowerCase());

    return expected
        .filter((name) => name !== HIDDEN_COLUMN)
        .every((name) => {
            const at = remaining.indexOf(name.toLowerCase());

            if (at === -1) {
                return false;
            }

            remaining.splice(at, 1);

            return true;
        });
}

function describeColumns(diff: ResultDiff): string {
    const named = diff.expectedColumns.filter((name) => name !== HIDDEN_COLUMN);
    const hidden = diff.expectedColumns.length - named.length;
    const total = columnsWord(diff.expectedColumns.length);
    const got = codeList(diff.columns) || 'ninguna';

    if (named.length === 0) {
        return `Esperábamos ${total} y tu consulta devolvió ${columnsWord(diff.columns.length)}: ${got}.`;
    }

    const more = hidden > 0 ? ` y ${hidden} más` : '';

    return `Esperábamos ${total} (${codeList(named)}${more}) y tu consulta devolvió ${got}.`;
}

/** "50 filas" or "al menos 50 filas" when the server cut the list. */
function rowCount(count: number | undefined, sent: number): string {
    if (count !== undefined) {
        return rowsWord(count);
    }

    return sent >= DIFF_ROW_LIMIT
        ? `al menos ${rowsWord(sent)}`
        : rowsWord(sent);
}

/** Natural-language explanation of a result diff, in Spanish. */
export function describeDiff(diff: ResultDiff): string[] {
    const sentences: string[] = [];

    if (!sameColumns(diff.columns, diff.expectedColumns)) {
        sentences.push(describeColumns(diff));
    }

    const missing = diff.missingCount ?? diff.missing.length;

    if (missing > 0) {
        const pattern = nullPattern(diff.expectedColumns, diff.missing);
        sentences.push(
            `Te ${missing === 1 ? 'falta' : 'faltan'} ${rowsWord(missing)}${pattern ? `: ${pattern}` : ''}.`,
        );
    }

    const extra = diff.extraCount ?? diff.extra.length;

    if (extra > 0) {
        const pattern = nullPattern(diff.columns, diff.extra);
        const shown =
            extra > diff.extra.length && diff.extra.length > 0
                ? ` (abajo van las primeras ${diff.extra.length})`
                : '';
        sentences.push(
            `Te ${extra === 1 ? 'sobra' : 'sobran'} ${rowCount(diff.extraCount, diff.extra.length)}${shown}${pattern ? `: ${pattern}` : ''}.`,
        );
    }

    if (sentences.length === 0) {
        sentences.push(
            'Las filas coinciden, pero algo más no encaja (¿el orden?).',
        );
    }

    return sentences;
}
