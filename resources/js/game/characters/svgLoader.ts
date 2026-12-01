// Fetches SVG files once, then hands out fresh, sanitized copies ready to be inlined.
import { nextIdSuffix, uniquifyIds } from '../ui/svgIds';

const cache = new Map<string, Promise<string>>();

function fetchText(url: string): Promise<string> {
    let pending = cache.get(url);

    if (!pending) {
        pending = fetch(url, { headers: { Accept: 'image/svg+xml' } }).then(
            (response) => {
                if (!response.ok) {
                    throw new Error(
                        `Could not load ${url} (${response.status})`,
                    );
                }

                return response.text();
            },
        );
        // A failed request must not poison the cache: allow retrying later.
        pending.catch(() => cache.delete(url));
        cache.set(url, pending);
    }

    return pending;
}

/** Warms the text cache (errors are ignored: the real load reports them). */
export function preloadSvg(url: string): void {
    fetchText(url).catch(() => undefined);
}

/** Removes anything executable from an SVG tree (our art never needs it). */
function sanitize(root: Element): void {
    root.querySelectorAll('script, foreignObject, iframe').forEach((node) =>
        node.remove(),
    );

    for (const node of [root, ...Array.from(root.querySelectorAll('*'))]) {
        for (const attr of Array.from(node.attributes)) {
            const name = attr.name.toLowerCase();
            const value = attr.value.trim().toLowerCase();

            if (
                name.startsWith('on') ||
                ((name === 'href' || name === 'xlink:href') &&
                    value.startsWith('javascript:'))
            ) {
                node.removeAttribute(attr.name);
            }
        }
    }
}

/** Returns a new SVG element (one per call, safe to animate independently). */
export async function loadSvg(url: string): Promise<SVGSVGElement> {
    const text = await fetchText(url);
    const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
    const svg = doc.documentElement;

    if (!(svg instanceof SVGSVGElement) || doc.querySelector('parsererror')) {
        throw new Error(`Invalid SVG: ${url}`);
    }

    sanitize(svg);
    // Each copy gets its own ids: shared gradients break when a copy hides.
    uniquifyIds(svg, nextIdSuffix('s'));

    return document.importNode(svg, true);
}

/** Decorative, fluid copy: no title or role, fills its host, may overflow (jumps, wings). */
export async function loadDecorativeSvg(
    url: string,
    preserveAspectRatio?: string,
): Promise<SVGSVGElement> {
    const svg = await loadSvg(url);

    svg.querySelector('title')?.remove();
    svg.removeAttribute('role');
    svg.removeAttribute('aria-label');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    svg.setAttribute('width', '100%');
    svg.setAttribute('height', '100%');

    if (preserveAspectRatio) {
        svg.setAttribute('preserveAspectRatio', preserveAspectRatio);
    }

    svg.style.display = 'block';
    svg.style.overflow = 'visible';

    return svg;
}
