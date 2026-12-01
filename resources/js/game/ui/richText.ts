export type RichSegment = { kind: 'text' | 'code'; value: string };

/** Splits "Usa `IS NULL` aquí" into text/code segments (no HTML involved). */
export function parseRichText(text: string): RichSegment[] {
    const segments: RichSegment[] = [];
    const pattern = /`([^`]+)`/g;
    let cursor = 0;

    for (const match of text.matchAll(pattern)) {
        const start = match.index ?? 0;

        if (start > cursor) {
            segments.push({ kind: 'text', value: text.slice(cursor, start) });
        }

        segments.push({ kind: 'code', value: match[1] });
        cursor = start + match[0].length;
    }

    if (cursor < text.length) {
        segments.push({ kind: 'text', value: text.slice(cursor) });
    }

    return segments;
}
