// Per-level SQL drafts in localStorage (a per-viewer convenience only).

const key = (slug: string): string => `refugio:draft:${slug}`;

export function loadDraft(slug: string): string | null {
    try {
        return window.localStorage.getItem(key(slug));
    } catch {
        return null;
    }
}

export function saveDraft(slug: string, sql: string): void {
    try {
        window.localStorage.setItem(key(slug), sql);
    } catch {
        // storage unavailable (private mode, quota): ignore
    }
}

export function clearDraft(slug: string): void {
    try {
        window.localStorage.removeItem(key(slug));
    } catch {
        // ignore
    }
}
