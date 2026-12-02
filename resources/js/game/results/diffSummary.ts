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

/** Expected rows missing and player rows in excess (real counters). */
export function diffCounts(diff: ResultDiff): {
    missing: number;
    extra: number;
} {
    return {
        missing: diff.missingCount ?? diff.missing.length,
        extra: diff.extraCount ?? diff.extra.length,
    };
}

/**
 * Verdict line that matches the case: rows that are both missing and in
 * excess "do not match" (the server's message only names one side).
 */
export function diffHeadline(diff: ResultDiff): string | null {
    const { missing, extra } = diffCounts(diff);

    return missing > 0 && extra > 0
        ? 'Las filas no coinciden: unas faltan y otras sobran.'
        : null;
}

/**
 * One sentence for the verdict's title line when the columns are not the
 * expected ones ("Faltan columnas: esperábamos `nombre`, `especie`."), so the
 * card does not say the same thing twice. Null when the columns match.
 */
export function columnsHeadline(diff: ResultDiff): string | null {
    if (sameColumns(diff.columns, diff.expectedColumns)) {
        return null;
    }

    const named = diff.expectedColumns.filter((name) => name !== HIDDEN_COLUMN);
    const hidden = diff.expectedColumns.length - named.length;
    const expected = diff.expectedColumns.length;
    const got = diff.columns.length;

    if (named.length === 0) {
        return `Esperábamos ${columnsWord(expected)} y tu consulta devolvió ${columnsWord(got)}.`;
    }

    const list = `${codeList(named)}${hidden > 0 ? ` y ${hidden} más` : ''}`;

    if (got < expected) {
        return `Faltan columnas: esperábamos ${list}.`;
    }

    if (got > expected) {
        return `Sobran columnas: esperábamos solo ${list}.`;
    }

    return `Las columnas no coinciden: esperábamos ${list}.`;
}

/**
 * Natural-language explanation of a result diff, in Spanish: at most one
 * sentence about the columns and one about the rows ("4 faltan · 6 sobran").
 * With `skipColumns` the columns sentence is left out (the verdict already
 * says it in its headline, see columnsHeadline).
 */
export function describeDiff(
    diff: ResultDiff,
    options: { skipColumns?: boolean } = {},
): string[] {
    const sentences: string[] = [];
    const columnsDiffer = !sameColumns(diff.columns, diff.expectedColumns);

    if (columnsDiffer && !options.skipColumns) {
        sentences.push(describeColumns(diff));
    }

    const { missing, extra } = diffCounts(diff);
    const missingPattern =
        missing > 0 ? nullPattern(diff.expectedColumns, diff.missing) : null;
    const extraPattern =
        extra > 0 ? nullPattern(diff.columns, diff.extra) : null;

    if (missing > 0 && extra > 0) {
        const extraWord =
            diff.extraCount === undefined && diff.extra.length >= DIFF_ROW_LIMIT
                ? `al menos ${extra}`
                : String(extra);
        const notes = [
            missingPattern ? `las que faltan: ${missingPattern}` : null,
            extraPattern ? `las que sobran: ${extraPattern}` : null,
        ].filter((note): note is string => note !== null);

        sentences.push(
            `Filas: ${missing} ${missing === 1 ? 'falta' : 'faltan'} · ${extraWord} ${extra === 1 ? 'sobra' : 'sobran'}${notes.length > 0 ? ` (${notes.join('; ')})` : ''}.`,
        );
    } else if (missing > 0) {
        sentences.push(
            `Te ${missing === 1 ? 'falta' : 'faltan'} ${rowsWord(missing)}${missingPattern ? `: ${missingPattern}` : ''}.`,
        );
    } else if (extra > 0) {
        sentences.push(
            `Te ${extra === 1 ? 'sobra' : 'sobran'} ${rowCount(diff.extraCount, diff.extra.length)}${extraPattern ? `: ${extraPattern}` : ''}.`,
        );
    }

    if (sentences.length === 0 && !columnsDiffer) {
        sentences.push(
            'Las filas coinciden, pero algo más no encaja (¿el orden?).',
        );
    }

    return sentences;
}
