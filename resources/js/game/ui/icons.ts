// Icon loading for GameIcon.vue: fetches public/ui/{name}.svg once, cleans it
// and caches the markup. Built-in fallbacks (same hand-drawn style, 24×24)
// cover the core icons so the UI never shows holes while art is missing.

const INK = '#2b2540';

const stroke = (d: string, width = 2.4): string =>
    `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;

const shape = (d: string, fill: string, width = 2): string =>
    `<path d="${d}" fill="${fill}" stroke="${INK}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;

const STAR =
    'M12 2.8l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.3l-5.2 2.7 1-5.9L3.5 9l5.9-.8z';

const FALLBACKS: Record<string, string> = {
    back: stroke('M14.5 5.5 8 12l6.5 6.5M8.8 12H19', 2.8),
    'sound-on':
        shape('M4 9.3h3.6L12.2 5.4v13.2L7.6 14.7H4z', '#ffc65a') +
        stroke('M15.6 9.2a4 4 0 0 1 0 5.6M18.2 6.6a7.6 7.6 0 0 1 0 10.8'),
    'sound-off':
        shape('M4 9.3h3.6L12.2 5.4v13.2L7.6 14.7H4z', '#e9dcbd') +
        stroke('M15.8 9.6l4.8 4.8M20.6 9.6l-4.8 4.8'),
    manual:
        shape(
            'M3.5 5.6c3-1.1 5.8-.9 8.5 1 2.7-1.9 5.5-2.1 8.5-1v13c-3-1.1-5.8-.9-8.5 1-2.7-1.9-5.5-2.1-8.5-1z',
            '#fbf4e4',
        ) +
        stroke('M12 6.6v13', 2) +
        stroke('M6 9.2c1.4-.3 2.7-.2 3.9.3M14.1 9.5c1.2-.5 2.5-.6 3.9-.3', 1.6),
    bestiary:
        shape(
            'M5 3.6h14a1.6 1.6 0 0 1 1.6 1.6v14.2H3.4V5.2A1.6 1.6 0 0 1 5 3.6z',
            '#fbf4e4',
        ) +
        shape('M6.2 6h11.6v8.6H6.2z', '#9b86c9', 1.6) +
        shape(
            'M12 7.6c1.8 0 2.7 2.2 2.7 3.8a2.7 2.7 0 0 1-5.4 0c0-1.6.9-3.8 2.7-3.8z',
            '#ffc65a',
            1.6,
        ),
    hint:
        shape(
            'M12 3.2a6 6 0 0 0-3.6 10.8c.6.5.9 1 .9 1.8v.7h5.4v-.7c0-.8.3-1.3.9-1.8A6 6 0 0 0 12 3.2z',
            '#ffc65a',
        ) +
        stroke('M9.6 19.2h4.8M10.6 21.6h2.8', 2) +
        stroke('M10 9.2a2.4 2.4 0 0 1 2-1.6', 1.6),
    clipboard:
        shape(
            'M6 4.6h12a1.4 1.4 0 0 1 1.4 1.4v14.6a1.4 1.4 0 0 1-1.4 1.4H6a1.4 1.4 0 0 1-1.4-1.4V6A1.4 1.4 0 0 1 6 4.6z',
            '#f3e8cf',
        ) +
        shape('M9 3h6v3.6H9z', '#ffc65a', 1.8) +
        stroke('M8 11h8M8 14.4h8M8 17.8h5', 1.8),
    check: stroke('M5 12.6l4.4 4.4L19 7.4', 3),
    cross: stroke('M6.6 6.6l10.8 10.8M17.4 6.6 6.6 17.4', 3),
    star: shape(STAR, '#ffc65a'),
    'star-empty': `<path d="${STAR}" fill="rgba(43,37,64,.10)" stroke="${INK}" stroke-opacity=".4" stroke-width="2" stroke-linejoin="round"/>`,
    lantern:
        stroke('M12 2.6v2.2', 2) +
        shape('M9 5h6l1 2H8z', '#6a4a3a', 1.8) +
        shape(
            'M12 7c3.6 0 5.4 2.6 5.4 6s-1.8 6-5.4 6-5.4-2.6-5.4-6S8.4 7 12 7z',
            '#ffc65a',
        ) +
        shape('M9.4 19h5.2v2H9.4z', '#6a4a3a', 1.8) +
        '<ellipse cx="10.4" cy="11" rx="1.4" ry="2.2" fill="#fff6c8"/>',
    lock:
        stroke('M8 10.6V8a4 4 0 0 1 8 0v2.6', 2.4) +
        shape('M5.6 10.6h12.8v9.6H5.6z', '#e9dcbd') +
        '<circle cx="12" cy="14.6" r="1.6" fill="#2b2540"/>' +
        stroke('M12 15.4v2', 2),
    paw: '<g fill="currentColor"><ellipse cx="12" cy="15.6" rx="4.8" ry="4"/><circle cx="6" cy="10.4" r="2.1"/><circle cx="9.6" cy="6.6" r="2.2"/><circle cx="14.4" cy="6.6" r="2.2"/><circle cx="18" cy="10.4" r="2.1"/></g>',
    map:
        shape('M3.6 6.2 9 4.2l6 2 5.4-2v13.6l-5.4 2-6-2-5.4 2z', '#fbf4e4') +
        stroke('M9 4.4v13.4M15 6.2v13.4', 1.8),
    egg: shape(
        'M12 3.2c3.4 0 6 5.2 6 9.4A6 6 0 0 1 6 12.6c0-4.2 2.6-9.4 6-9.4z',
        '#fbf4e4',
    ),
    heart: shape(
        'M12 20s-7.6-4.6-7.6-10.2A4.2 4.2 0 0 1 12 7.4a4.2 4.2 0 0 1 7.6 2.4C19.6 15.4 12 20 12 20z',
        '#ff8fa3',
    ),
    sparkle: shape(
        'M12 2.8c.8 4.6 2.6 6.4 7.2 7.2-4.6.8-6.4 2.6-7.2 7.2-.8-4.6-2.6-6.4-7.2-7.2 4.6-.8 6.4-2.6 7.2-7.2z',
        '#ffc65a',
    ),
    user:
        shape('M12 4.2a3.8 3.8 0 1 1 0 7.6 3.8 3.8 0 0 1 0-7.6z', '#d9cdf0') +
        shape('M4.6 20c.6-4 3.6-6.2 7.4-6.2s6.8 2.2 7.4 6.2z', '#d9cdf0'),
    logout:
        stroke('M13.6 4.6H6.4v14.8h7.2', 2.2) +
        stroke('M10.6 12h9M16.6 8.4 20.2 12l-3.6 3.6', 2.4),
};

export function fallbackIcon(name: string): string | null {
    return FALLBACKS[name] ?? null;
}

const cache = new Map<string, Promise<string | null>>();
const resolved = new Map<string, string | null>();

const NAME = /^[a-z0-9-]+$/;
const BLOCKED_TAGS = ['script', 'foreignObject', 'iframe', 'image'];

/** Cleans third-party-shaped SVG markup before it is inlined. */
function sanitize(markup: string): string | null {
    const doc = new DOMParser().parseFromString(markup, 'image/svg+xml');
    const svg = doc.documentElement;

    if (
        svg.nodeName.toLowerCase() !== 'svg' ||
        doc.getElementsByTagName('parsererror').length > 0
    ) {
        return null;
    }

    BLOCKED_TAGS.forEach((tag) => {
        Array.from(svg.getElementsByTagName(tag)).forEach((el) => el.remove());
    });

    const all = [svg, ...Array.from(svg.querySelectorAll('*'))];

    all.forEach((el) => {
        Array.from(el.attributes).forEach((attr) => {
            const name = attr.name.toLowerCase();
            const value = attr.value.trim().toLowerCase();

            if (
                name.startsWith('on') ||
                ((name === 'href' || name === 'xlink:href') &&
                    !value.startsWith('#'))
            ) {
                el.removeAttribute(attr.name);
            }
        });
    });

    svg.removeAttribute('width');
    svg.removeAttribute('height');
    svg.setAttribute('width', '100%');
    svg.setAttribute('height', '100%');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');

    return new XMLSerializer().serializeToString(svg);
}

/** Synchronous lookup of an already loaded icon (undefined = not loaded yet). */
export function cachedIcon(name: string): string | null | undefined {
    return resolved.has(name) ? resolved.get(name) : undefined;
}

/** Loads /ui/{name}.svg (once per session). Resolves null when missing. */
export function loadIcon(name: string): Promise<string | null> {
    if (!NAME.test(name) || typeof window === 'undefined') {
        return Promise.resolve(null);
    }

    let pending = cache.get(name);

    if (!pending) {
        pending = fetch(`/ui/${name}.svg`, { credentials: 'same-origin' })
            .then(async (response) => {
                const type = response.headers.get('content-type') ?? '';

                if (!response.ok || !type.includes('svg')) {
                    return null;
                }

                return sanitize(await response.text());
            })
            .catch(() => null)
            .then((markup) => {
                resolved.set(name, markup);

                return markup;
            });
        cache.set(name, pending);
    }

    return pending;
}
