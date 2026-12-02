// Live handles into one inlined character SVG (classes in docs/GUIA_ESTILO_ARTE.md §7).

export type Mouth = 'neutral' | 'happy' | 'sad';

/** One independently animated piece of the c-accent group (a bubble, a flake, the flame…). */
export type AccentPart = {
    el: SVGGElement;
    /** Bounding-box area in SVG units, to tell big pieces from tiny sparks. */
    area: number;
};

export type Rig = {
    svg: SVGSVGElement;
    /** Wrapper created at mount: jumps, tilts and squash happen here. */
    pose: SVGGElement;
    /** `.c-body`: only breathes, so it never fights the pose. */
    body: Element;
    shadow: Element | null;
    wingL: Element | null;
    wingR: Element | null;
    tail: Element | null;
    /** Wrapper around `.c-tail` for follow-through (the wag stays on the tail). */
    tailFollow: SVGGElement | null;
    /** The tail's tip decoration (flame, fin, star…): its own idle wag. */
    tailTip: SVGGElement | null;
    /** Wrapper around tailTip for follow-through, one link after tailFollow. */
    tailTipFollow: SVGGElement | null;
    eyes: Element[];
    pupils: Element[];
    /** Wrapper around each `.c-pupil`: follows the pointer (states own the pupil). */
    gaze: SVGGElement[];
    lids: Element[];
    mouths: Record<Mouth, Element[]>;
    accentParts: AccentPart[];
};

const SVG_NS = 'http://www.w3.org/2000/svg';

type Box = { x: number; y: number; width: number; height: number };

function all(root: ParentNode, selector: string): Element[] {
    return Array.from(root.querySelectorAll(selector));
}

function bbox(el: SVGGraphicsElement): Box {
    try {
        const { x, y, width, height } = el.getBBox();

        return { x, y, width, height };
    } catch {
        // Not rendered (display: none): treat as a point, which merges into one part.
        return { x: 0, y: 0, width: 0, height: 0 };
    }
}

/** Box in the parent's coordinates (getBBox ignores the element's own transform). */
function bboxInParent(el: SVGGraphicsElement): Box {
    const box = bbox(el);
    let matrix: DOMMatrix | null = null;

    try {
        matrix = el.transform?.baseVal?.consolidate()?.matrix ?? null;
    } catch {
        matrix = null;
    }

    if (!matrix) {
        return box;
    }

    const m = matrix;
    const corners = [
        [box.x, box.y],
        [box.x + box.width, box.y],
        [box.x, box.y + box.height],
        [box.x + box.width, box.y + box.height],
    ].map(([x, y]) => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f]);
    const xs = corners.map(([x]) => x);
    const ys = corners.map(([, y]) => y);
    const minX = Math.min(...xs);
    const minY = Math.min(...ys);

    return {
        x: minX,
        y: minY,
        width: Math.max(...xs) - minX,
        height: Math.max(...ys) - minY,
    };
}

function centerInside(a: Box, b: Box): boolean {
    const cx = a.x + a.width / 2;
    const cy = a.y + a.height / 2;

    return (
        cx >= b.x && cx <= b.x + b.width && cy >= b.y && cy <= b.y + b.height
    );
}

/** Wraps nodes in a fresh <g> (no transform of its own, so GSAP owns it). */
function wrap(nodes: Element[]): SVGGElement {
    const group = document.createElementNS(SVG_NS, 'g');
    nodes[0].before(group);
    nodes.forEach((node) => group.appendChild(node));

    return group;
}

/**
 * Splits `.c-accent` into the pieces that should move on their own: each child is
 * wrapped, and children whose centre falls inside another one's box (a bubble and
 * its highlight, a bolt and its glow) are kept together.
 * With `whole`, everything moves as one piece (a sprout on the head).
 */
function splitAccent(accent: Element | null, whole: boolean): AccentPart[] {
    if (!accent) {
        return [];
    }

    const children = Array.from(accent.children).filter(
        (child) =>
            !(child instanceof SVGTitleElement) &&
            !(child instanceof SVGDefsElement),
    );

    if (children.length === 0) {
        return [];
    }

    if (whole) {
        const el = wrap(children);

        return [{ el, area: area(bbox(el)) }];
    }

    const wrappers = children.map((child) => wrap([child]));
    const boxes = wrappers.map(bbox);
    const parent = wrappers.map((_, i) => i);
    const find = (i: number): number =>
        parent[i] === i ? i : (parent[i] = find(parent[i]));

    for (let i = 0; i < boxes.length; i++) {
        for (let j = i + 1; j < boxes.length; j++) {
            if (
                centerInside(boxes[i], boxes[j]) ||
                centerInside(boxes[j], boxes[i])
            ) {
                parent[find(j)] = find(i);
            }
        }
    }

    const groups = new Map<number, SVGGElement[]>();
    wrappers.forEach((wrapper, i) => {
        const root = find(i);
        groups.set(root, [...(groups.get(root) ?? []), wrapper]);
    });

    return Array.from(groups.values()).map((members) => {
        const el = members.length === 1 ? members[0] : wrap(members);

        return { el, area: area(bbox(el)) };
    });
}

function area(box: Box): number {
    return box.width * box.height;
}

/**
 * Wraps the tail's far-end decorations (the trailing run of children whose
 * centre lies in the outer third of the tail: flame, fin, star…) so they can
 * swing on their own, one link further down the chain. Only a trailing run is
 * taken, so the drawing order never changes.
 */
function splitTailTip(tail: Element): SVGGElement | null {
    const children = Array.from(tail.children).filter(
        (child): child is SVGGraphicsElement =>
            child instanceof SVGGraphicsElement,
    );

    if (children.length < 2) {
        return null;
    }

    const whole = bbox(tail as SVGGraphicsElement);

    if (whole.width <= 0) {
        return null;
    }

    const edge = whole.x + whole.width * 0.62;
    const tip: SVGGraphicsElement[] = [];

    // From the last child backwards, never the first one (the tail itself).
    for (let i = children.length - 1; i >= 1; i--) {
        const box = bboxInParent(children[i]);

        if (box.width <= 0 || box.x + box.width / 2 <= edge) {
            break;
        }

        tip.unshift(children[i]);
    }

    return tip.length > 0 && tip.length < children.length ? wrap(tip) : null;
}

/**
 * Builds the rig. The SVG must already be in the document (pieces are measured).
 * `wholeAccent` keeps c-accent as a single piece.
 */
export function buildRig(svg: SVGSVGElement, wholeAccent = false): Rig {
    const shadow = svg.querySelector('.c-shadow');
    let body = svg.querySelector('.c-body');

    if (!body) {
        // Art without a .c-body group: wrap everything except the shadow and accent.
        body = document.createElementNS(SVG_NS, 'g');
        Array.from(svg.childNodes)
            .filter(
                (node) =>
                    node !== shadow &&
                    !(node instanceof SVGTitleElement) &&
                    !(node instanceof SVGDefsElement) &&
                    !(
                        node instanceof Element &&
                        node.classList.contains('c-accent')
                    ),
            )
            .forEach((node) => body!.appendChild(node));
        svg.appendChild(body);
    }

    const pose = document.createElementNS(SVG_NS, 'g');
    body.replaceWith(pose);
    pose.appendChild(body);

    // A floating accent outside c-body still has to travel with jumps and tilts.
    const accent = svg.querySelector('.c-accent');

    if (accent && !body.contains(accent)) {
        pose.appendChild(accent);
    }

    const accentParts = splitAccent(accent, wholeAccent);
    const tail = svg.querySelector('.c-tail');
    const tailTip = tail ? splitTailTip(tail) : null;
    const tailTipFollow = tailTip ? wrap([tailTip]) : null;
    const tailFollow = tail ? wrap([tail]) : null;
    const pupils = all(svg, '.c-pupil');
    const gaze = pupils.map((pupil) => wrap([pupil]));

    return {
        svg,
        pose,
        body,
        shadow,
        wingL: svg.querySelector('.c-wing-l'),
        wingR: svg.querySelector('.c-wing-r'),
        tail,
        tailFollow,
        tailTip,
        tailTipFollow,
        eyes: all(svg, '.c-eye'),
        pupils,
        gaze,
        lids: all(svg, '.c-lid'),
        mouths: {
            neutral: all(svg, '.c-mouth-neutral'),
            happy: all(svg, '.c-mouth-happy'),
            sad: all(svg, '.c-mouth-sad'),
        },
        accentParts,
    };
}
