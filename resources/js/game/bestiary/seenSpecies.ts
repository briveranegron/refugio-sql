// Which species this browser has already admired in the bestiary, so newly
// discovered ones get a "¡Nueva!" sticker once. Purely cosmetic: storage may
// be missing or throw, and then nothing is marked.

const KEY = 'refugio-sql:bestiary-seen';

function read(): Set<string> | null {
    try {
        const raw = window.localStorage.getItem(KEY);

        if (raw === null) {
            return new Set();
        }

        const parsed: unknown = JSON.parse(raw);

        return Array.isArray(parsed)
            ? new Set(parsed.filter((v): v is string => typeof v === 'string'))
            : new Set();
    } catch {
        return null;
    }
}

/**
 * Returns the discovered slugs not seen before and remembers all of them.
 * Empty when storage is unavailable.
 */
export function takeNewSpecies(discovered: string[]): string[] {
    const seen = read();

    if (seen === null) {
        return [];
    }

    const fresh = discovered.filter((slug) => !seen.has(slug));

    try {
        window.localStorage.setItem(
            KEY,
            JSON.stringify([...new Set([...seen, ...discovered])]),
        );
    } catch {
        // Ignore: the sticker simply shows again next time.
    }

    return fresh;
}
