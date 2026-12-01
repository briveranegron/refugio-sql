// Helpers for dialogue text with `inline code` in backticks.

export type TextSegment = { text: string; code: boolean };

export function parseInlineCode(text: string): TextSegment[] {
    return text
        .split('`')
        .map((part, index) => ({ text: part, code: index % 2 === 1 }))
        .filter((segment) => segment.text.length > 0);
}

export function segmentsLength(segments: TextSegment[]): number {
    return segments.reduce((total, segment) => total + segment.text.length, 0);
}

/** The first `count` visible characters, keeping segment boundaries. */
export function sliceSegments(
    segments: TextSegment[],
    count: number,
): TextSegment[] {
    const result: TextSegment[] = [];
    let left = count;

    for (const segment of segments) {
        if (left <= 0) {
            break;
        }

        result.push({ ...segment, text: segment.text.slice(0, left) });
        left -= segment.text.length;
    }

    return result;
}

/** Text without backticks, for screen readers. */
export function plainText(segments: TextSegment[]): string {
    return segments.map((segment) => segment.text).join('');
}

/** Extra pause after punctuation, in "characters", so lines breathe. */
export function pauseAfter(char: string | undefined): number {
    if (char === undefined) {
        return 1;
    }

    if ('.!?…'.includes(char)) {
        return 5;
    }

    return ',;:'.includes(char) ? 2 : 1;
}
