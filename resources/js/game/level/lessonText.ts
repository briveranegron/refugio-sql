// "Truco de Lumo" and the task's new columns (pure helpers, no Vue).
import type { LevelLesson, NewColumn } from '../types';
import { parseRichText } from '../ui/richText';

/**
 * Same comparison as the server (ProgressService::isLessonExample): spacing,
 * case and a final ";" do not matter.
 */
export function normalizeSql(sql: string): string {
    return sql
        .trim()
        .replace(/[;\s]+$/, '')
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase();
}

/** Whether a query is the lesson example (practice: no failed attempt). */
export function isLessonExample(
    sql: string,
    lesson: LevelLesson | null,
): boolean {
    return (
        lesson !== null &&
        lesson.example.trim() !== '' &&
        normalizeSql(sql) === normalizeSql(lesson.example)
    );
}

/** "la creas tú con AS" / "la creas tú con COALESCE y AS". */
export function newColumnHow(column: NewColumn): string {
    const how = column.how.trim();

    return !how || how.toUpperCase() === 'AS'
        ? 'la creas tú con AS'
        : `la creas tú con ${how} y AS`;
}

/**
 * How a new column is computed, in real SQL (`peso_kg * 1000`). Older
 * content may still write "×": SQL needs "*".
 */
export function newColumnFrom(column: NewColumn): string {
    return column.from.replace(/\s*×\s*/g, ' * ').trim();
}

export type TaskSegment =
    | { kind: 'text'; value: string }
    | { kind: 'code'; value: string }
    | { kind: 'new-column'; value: string };

/**
 * The task split into text and `code`, where the code that names a new
 * column (one the player creates) gets its own kind.
 */
export function taskSegments(
    task: string,
    newColumns: NewColumn[],
): TaskSegment[] {
    const names = new Set(newColumns.map((c) => c.name.toLowerCase()));

    return parseRichText(task).map((segment) =>
        segment.kind === 'code' && names.has(segment.value.trim().toLowerCase())
            ? { kind: 'new-column', value: segment.value }
            : segment,
    );
}

// ---------- the tip card's memory (a per-viewer convenience) ----------

const seenKey = (slug: string): string => `refugio:tip-seen:${slug}`;

/** Whether this browser already showed the open tip of a level. */
export function tipSeen(slug: string): boolean {
    try {
        return window.localStorage.getItem(seenKey(slug)) === '1';
    } catch {
        return false;
    }
}

export function markTipSeen(slug: string): void {
    try {
        window.localStorage.setItem(seenKey(slug), '1');
    } catch {
        // storage unavailable (private mode, quota): ignore
    }
}
