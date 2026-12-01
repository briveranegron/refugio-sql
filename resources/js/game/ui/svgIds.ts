// Inlining the same SVG several times repeats its ids (gradients, clip paths).
// When the first copy is hidden (display:none) or unmounted, browsers resolve
// url(#id) of the other copies to nothing and the art renders flat or black.
// These helpers give every inlined copy its own ids.

let counter = 0;

/** A fresh suffix, safe inside ids and url(#…) references. */
export function nextIdSuffix(prefix = 'i'): string {
    counter += 1;

    return `${prefix}${counter.toString(36)}`;
}

function escapeRegExp(text: string): string {
    return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Rewrites `url(#a)`, `href="#a"` style references with the id map. */
function rewriteRefs(value: string, map: Map<string, string>): string {
    return value.replace(
        /url\(\s*(['"]?)#([^'")\s]+)\1\s*\)/g,
        (match, quote: string, id: string) => {
            const next = map.get(id);

            return next ? `url(${quote}#${next}${quote})` : match;
        },
    );
}

/** DOM version: renames every id under `root` and its references. */
export function uniquifyIds(root: Element, suffix: string): void {
    const withId = [root, ...Array.from(root.querySelectorAll('[id]'))].filter(
        (el) => el.id,
    );

    if (withId.length === 0) {
        return;
    }

    const map = new Map<string, string>();

    for (const el of withId) {
        const next = `${el.id}-${suffix}`;
        map.set(el.id, next);
        el.id = next;
    }

    for (const el of [root, ...Array.from(root.querySelectorAll('*'))]) {
        for (const attr of Array.from(el.attributes)) {
            const name = attr.name.toLowerCase();

            if (name === 'id') {
                continue;
            }

            if (
                (name === 'href' || name === 'xlink:href') &&
                attr.value.startsWith('#')
            ) {
                const next = map.get(attr.value.slice(1));

                if (next) {
                    el.setAttribute(attr.name, `#${next}`);
                }

                continue;
            }

            if (attr.value.includes('url(')) {
                el.setAttribute(attr.name, rewriteRefs(attr.value, map));
            }
        }

        if (el.tagName.toLowerCase() === 'style' && el.textContent) {
            el.textContent = rewriteRefs(el.textContent, map);
        }
    }
}

/** Markup version (for v-html icons). Returns the markup unchanged without ids. */
export function uniquifyMarkupIds(markup: string, suffix: string): string {
    const ids = Array.from(markup.matchAll(/\sid="([^"]+)"/g), (m) => m[1]);

    if (ids.length === 0) {
        return markup;
    }

    let out = markup;

    for (const id of new Set(ids)) {
        const next = `${id}-${suffix}`;
        const safe = escapeRegExp(id);
        out = out
            .replace(new RegExp(`(\\sid=")${safe}(")`, 'g'), `$1${next}$2`)
            .replace(
                new RegExp(`url\\((['"]?)#${safe}\\1\\)`, 'g'),
                `url($1#${next}$1)`,
            )
            .replace(new RegExp(`(href=")#${safe}(")`, 'g'), `$1#${next}$2`);
    }

    return out;
}
