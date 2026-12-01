// Per-browser bookmark of where the player left off. The map writes it on
// every visit; the cover (Welcome, which gets no player props) reads it to
// offer "Continuar". Browser storage can be missing or throw: every access is
// guarded and the cover works without it.

const KEY = 'refugio-sql:continue';

export type ContinueBookmark = {
    /** Next level to play; null when every level is solved. */
    slug: string | null;
    title: string | null;
    chapterTitle: string | null;
    position: number | null;
    solved: number;
    total: number;
};

function isBookmark(value: unknown): value is ContinueBookmark {
    if (!value || typeof value !== 'object') {
        return false;
    }

    const v = value as Record<string, unknown>;

    return (
        (v.slug === null || typeof v.slug === 'string') &&
        typeof v.solved === 'number' &&
        typeof v.total === 'number'
    );
}

export function saveContinue(bookmark: ContinueBookmark): void {
    try {
        window.localStorage.setItem(KEY, JSON.stringify(bookmark));
    } catch {
        // Private mode or blocked storage: the cover just says "Entrar".
    }
}

export function readContinue(): ContinueBookmark | null {
    try {
        const raw = window.localStorage.getItem(KEY);

        if (!raw) {
            return null;
        }

        const parsed: unknown = JSON.parse(raw);

        if (!isBookmark(parsed)) {
            return null;
        }

        // Only a plain level slug may become a link.
        if (parsed.slug !== null && !/^[a-z0-9-]+$/.test(parsed.slug)) {
            return null;
        }

        return parsed;
    } catch {
        return null;
    }
}
