// Game URLs (see routes/play.php). Kept as plain strings so the frontend
// does not depend on Wayfinder output for routes another agent is creating.

export const mapUrl = '/refugio';

export const levelUrl = (slug: string): string =>
    `/niveles/${encodeURIComponent(slug)}`;

export const submitUrl = (slug: string): string => `${levelUrl(slug)}/entregas`;

export const hintUrl = (slug: string): string => `${levelUrl(slug)}/pistas`;

export const homeUrl = '/';

export const manualUrl = '/manual';

export const bestiaryUrl = '/bestiario';
