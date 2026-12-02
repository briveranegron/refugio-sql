// Spanish wording of the level screen (pure helpers, no Vue).
import type { LevelType, RunResult, SqlValue } from '../types';

export const levelTypeLabel: Record<LevelType, string> = {
    write: 'Escribe',
    predict: 'Predice',
    debug: 'Arregla',
};

export const levelTypeHelp: Record<LevelType, string> = {
    write: 'Escribe una consulta desde cero.',
    predict: 'Primero adivina cuántas filas saldrán; luego compruébalo.',
    debug: 'Esta consulta está rota: arréglala.',
};

/**
 * Diary line above the dialogue when a level has no `intro` of its own
 * (short: the diary is not a wall of text).
 */
export const levelNarration: Record<LevelType, string> = {
    write: 'Hoy toca escribir la consulta desde la primera palabra.',
    predict: 'La consulta ya está escrita: primero adivino cuántos acudirán.',
    debug: 'Alguien dejó una consulta rota en el cuaderno. Toca arreglarla.',
};

/** The diary shows at most this many briefing bubbles. */
export const BRIEFING_MAX_LINES = 2;

export const rowsWord = (n: number): string =>
    n === 1 ? '1 fila' : `${n} filas`;

/**
 * The player's row-count prediction, from whatever the number field gives
 * (a number with v-model.number, a string, '' or null when empty).
 * Null unless it is a whole number, 0 or more.
 */
export function parsePrediction(
    raw: number | string | null | undefined,
): number | null {
    const text = typeof raw === 'number' ? String(raw) : (raw ?? '').trim();

    if (text === '') {
        return null;
    }

    const value = Number(text);

    return Number.isInteger(value) && value >= 0 ? value : null;
}

export type ColumnKind = 'número' | 'texto' | 'decimal' | 'fecha';

const DATE_NAMES = new Set(['llegada', 'fecha', 'nacimiento']);

/** SQLite declared type → the Spanish word shown on the table cards. */
export function columnKind(name: string, type: string): ColumnKind {
    const t = type.toUpperCase();
    const n = name.toLowerCase();

    if (t.includes('DATE') || t.includes('TIME') || DATE_NAMES.has(n)) {
        return 'fecha';
    }

    if (t.includes('INT')) {
        return 'número';
    }

    if (/REAL|FLOA|DOUB|NUMERIC|DECIMAL/.test(t)) {
        return 'decimal';
    }

    return 'texto';
}

/** Status line after the dragons have been called. */
export function describeRun(
    result: RunResult,
    predicted: number | null,
): string {
    if (!result.ok) {
        return 'La consulta tiene un error y ningún dragón ha podido acudir.';
    }

    const rows = rowsWord(result.rows.length);
    let text = `El refugio responde con ${rows}${result.truncated ? ' (recortado)' : ''}.`;

    if (predicted !== null) {
        text +=
            predicted === result.rows.length
                ? ` ¡Tu predicción (${predicted}) coincide!`
                : ` Tu predicción era ${predicted}.`;
    }

    return text;
}

/** Path of a dragon picture inside a result cell ('/dragones/x.svg'). */
export function dragonImage(column: string, value: SqlValue): string | null {
    if (
        column.toLowerCase() !== 'imagen' ||
        typeof value !== 'string' ||
        !/^\/dragones\/[a-z0-9-]+\.svg$/.test(value)
    ) {
        return null;
    }

    return value;
}
