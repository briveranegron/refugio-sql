// Pure helpers for LiveScene: which dragons a query result "calls".
import { characterName, SPECIES_SLUGS } from '../characters/catalog';
import type { SqlValue } from '../types';

/** Zones of the valley (LevelProps.level.zone). */
export type SceneZone = 'criadero' | 'nidos' | 'niebla';

/** One visible row of the `dragones` table (LevelProps.dataset.lookup). */
export type LookupRow = { id: number; nombre: string; especie: string };

/** A dragon that answers the query. */
export type DragonActor = {
    kind: 'dragon';
    key: string;
    slug: string;
    /** Name shown in its balloon (the dragon's name, or the species name). */
    name: string;
};

/** A row that names no dragon: it falls as a paper note. */
export type NoteActor = {
    kind: 'note';
    key: string;
    /** First cell, shortened, written on the note. */
    label: string;
};

export type SceneCast = {
    dragons: DragonActor[];
    notes: NoteActor[];
    /** Rows not drawn because of the limits ("+N"). */
    overflow: number;
};

export const MAX_DRAGONS = 12;
/** On a phone-wide scene there is room for about five dragons. */
export const MAX_DRAGONS_NARROW = 5;
export const MAX_NOTES = 6;

/** Below this scene width the cast is limited to MAX_DRAGONS_NARROW. */
export const NARROW_SCENE = 600;

export function maxDragonsFor(width: number): number {
    return width > 0 && width < NARROW_SCENE ? MAX_DRAGONS_NARROW : MAX_DRAGONS;
}

/**
 * Free spots of ground in each zone's art (x of a dragon's centre, in the
 * 1600-wide viewBox), away from houses, nests, mushrooms and rocks, so the
 * idle dragons never stand on top of the props.
 */
export const IDLE_SPOTS: Record<SceneZone, readonly number[]> = {
    criadero: [460, 1140, 545],
    nidos: [330, 1300, 580, 1400],
    niebla: [700, 1050, 450, 640],
};

/**
 * Screen x (left edge of a sprite of `size`) of the idle spots visible in a
 * scene of `width` × `height` (the art is drawn "xMidYMax slice").
 */
export function idleSpotsOnScreen(
    zone: string,
    width: number,
    height: number,
    size: number,
): number[] {
    const spots = IDLE_SPOTS[zone as SceneZone] ?? [];
    const scale = Math.max(width / 1600, height / 320) || 1;
    const offset = (1600 * scale - width) / 2;
    const margin = 8;

    const visible = spots
        .map((x) => x * scale - offset - size / 2)
        .filter((x) => x >= margin && x <= width - size - margin);

    if (visible.length >= 2) {
        return visible;
    }

    // Nothing fits (very narrow scene): fall back to thirds of the width.
    return [width * 0.3 - size / 2, width * 0.7 - size / 2].map((x) =>
        Math.min(Math.max(margin, x), Math.max(margin, width - size - margin)),
    );
}

/**
 * Focal prop of each zone's art (x range in the 1600-wide viewBox) that the
 * cast should not cover: the egg basket under the arch in the nursery.
 */
export const FOCAL_BANDS: Record<SceneZone, readonly [number, number] | null> =
    {
        criadero: [690, 940],
        nidos: null,
        niebla: null,
    };

/** Small fixed jitter per index (-0.5..0.5), stable across relayouts. */
function jitter(index: number): number {
    return ((index * 7919 + 13) % 11) / 10 - 0.5;
}

/** Where one arriving dragon stands. */
export type CastSpot = {
    /** Screen x of its centre. */
    x: number;
    /** 0 = front row … 1 = back row (higher up and a little smaller). */
    depth: number;
};

/** Depth of the back row and how much it shrinks / rises (share of the size). */
export const BACK_ROW = { depth: 1, scale: 0.86, lift: 0.14 } as const;

/** Usable ground (screen x ranges) of a zone: 10 %–90 %, minus its focal prop. */
function groundSegments(
    zone: string,
    width: number,
    height: number,
    size: number,
): {
    withFocal: Array<[number, number]> | null;
    whole: Array<[number, number]>;
} {
    const scale = Math.max(width / 1600, height / 320) || 1;
    const offset = (1600 * scale - width) / 2;
    const lo = Math.max(width * 0.1, size / 2 + 8);
    const hi = Math.min(width * 0.9, width - size / 2 - 8);
    const band = FOCAL_BANDS[zone as SceneZone];
    let withFocal: Array<[number, number]> | null = null;

    if (band) {
        const a = band[0] * scale - offset - size * 0.3;
        const b = band[1] * scale - offset + size * 0.3;
        withFocal = (
            [
                [lo, Math.min(hi, a)],
                [Math.max(lo, b), hi],
            ] as Array<[number, number]>
        ).filter(([start, end]) => end - start > 0);
    }

    return { withFocal, whole: hi > lo ? [[lo, hi]] : [] };
}

/** Maps a distance along the segments (0..total) to a screen x. */
function along(segments: Array<[number, number]>, t: number): number {
    for (const [start, end] of segments) {
        if (t <= end - start) {
            return start + t;
        }

        t -= end - start;
    }

    const last = segments[segments.length - 1];

    return last ? last[1] : 0;
}

/**
 * Spreads `count` dragons in bands: the useful ground is cut into one band per
 * dragon and each stands near the middle of its own band (with a small stable
 * jitter), so even two or three dragons use the whole stage instead of
 * huddling in the centre. When one row is too tight, the bands alternate
 * between a front and a back row (like seats in a theatre). The focal prop of
 * the zone is kept clear whenever there is room.
 */
export function castSpotsOnScreen(
    zone: string,
    width: number,
    height: number,
    size: number,
    count: number,
): CastSpot[] {
    if (count <= 0 || width <= 0) {
        return [];
    }

    const minGap = size * 0.85;
    const { withFocal, whole } = groundSegments(zone, width, height, size);
    const options = withFocal ? [withFocal, whole] : [whole];

    const row = (segments: Array<[number, number]>): CastSpot[] | null => {
        const total = segments.reduce((sum, [a, b]) => sum + (b - a), 0);

        if (total <= 0) {
            return null;
        }

        const gap = total / count;

        if (count > 1 && gap < minGap) {
            return null;
        }

        const wiggle = Math.min(size * 0.35, Math.max(0, gap - minGap) * 0.5);

        return Array.from({ length: count }, (_, i) => {
            const t = Math.min(
                total,
                Math.max(0, gap * (i + 0.5) + jitter(i) * wiggle),
            );

            return { x: along(segments, t), depth: 0 };
        });
    };

    // One row, if it fits; the odd ones a touch back for a less rigid line.
    for (const segments of options) {
        const spots = row(segments);

        if (spots) {
            return spots.map((spot, i) =>
                count >= 3 && i % 2 === 1 ? { ...spot, depth: 0.35 } : spot,
            );
        }
    }

    // Two rows: bands alternate front / back, so neighbours in the same row
    // are two bands apart. Past that, the same pattern simply overlaps a bit.
    const alternate = (segments: Array<[number, number]>): CastSpot[] => {
        const total = segments.reduce((sum, [a, b]) => sum + (b - a), 0);
        const gap = total / count;

        return Array.from({ length: count }, (_, i) => ({
            x: along(segments, gap * (i + 0.5) + jitter(i) * gap * 0.15),
            depth: i % 2 === 1 ? BACK_ROW.depth : 0,
        }));
    };

    for (const segments of options) {
        const total = segments.reduce((sum, [a, b]) => sum + (b - a), 0);

        if (total > 0 && (total / count) * 2 >= minGap) {
            return alternate(segments);
        }
    }

    return alternate(whole.length > 0 ? whole : [[width / 2, width / 2]]);
}

/** Screen x of the centre of each arriving dragon (see castSpotsOnScreen). */
export function castCentersOnScreen(
    zone: string,
    width: number,
    height: number,
    size: number,
    count: number,
): number[] {
    return castSpotsOnScreen(zone, width, height, size, count).map(
        (spot) => spot.x,
    );
}

const KNOWN_SPECIES = new Set(SPECIES_SLUGS);
/** "brasilla" by its display name, for `SELECT nombre FROM especies`. */
const SPECIES_BY_NAME = new Map(
    SPECIES_SLUGS.map((slug) => [characterName(slug).toLowerCase(), slug]),
);

function columnIndex(columns: string[], name: string): number {
    return columns.findIndex((column) => {
        const plain = column.trim().toLowerCase();

        // "d.id", "dragones.nombre" or quoted names still count.
        return plain.replace(/^.*\./, '').replace(/["`[\]]/g, '') === name;
    });
}

function normalize(value: SqlValue | undefined): string {
    return value === null || value === undefined
        ? ''
        : String(value).trim().toLowerCase();
}

function shorten(value: SqlValue | undefined): string {
    if (value === null || value === undefined) {
        return 'NULL';
    }

    const text = String(value);

    return text.length > 9 ? `${text.slice(0, 8)}…` : text;
}

/**
 * Identifies each result row by `id`, then `nombre`, then `especie` against the
 * visible dragons. Rows of the `especies` table (especie = slug) call a dragon of
 * that species. Anything else becomes a paper note.
 */
export function castFromResult(
    columns: string[],
    rows: SqlValue[][],
    lookup: readonly LookupRow[],
    maxDragons: number = MAX_DRAGONS,
): SceneCast {
    const idCol = columnIndex(columns, 'id');
    const nameCol = columnIndex(columns, 'nombre');
    const speciesCol = columnIndex(columns, 'especie');

    const byId = new Map(lookup.map((row) => [row.id, row]));
    const byName = new Map(
        lookup.map((row) => [row.nombre.trim().toLowerCase(), row]),
    );

    const dragons: DragonActor[] = [];
    const notes: NoteActor[] = [];
    let overflow = 0;

    rows.forEach((row, index) => {
        let match: LookupRow | undefined;

        if (idCol >= 0) {
            const id = Number(row[idCol]);
            match = Number.isFinite(id) ? byId.get(id) : undefined;
        }

        if (!match && nameCol >= 0) {
            match = byName.get(normalize(row[nameCol]));
        }

        let slug = match?.especie;
        let name = match?.nombre;

        if (!slug && speciesCol >= 0) {
            const species = normalize(row[speciesCol]);

            if (KNOWN_SPECIES.has(species)) {
                slug = species;
                name = characterName(species);
            }
        }

        if (!slug && nameCol >= 0) {
            slug = SPECIES_BY_NAME.get(normalize(row[nameCol]));
            name = slug ? characterName(slug) : undefined;
        }

        if (slug && KNOWN_SPECIES.has(slug)) {
            if (dragons.length < maxDragons) {
                dragons.push({
                    kind: 'dragon',
                    key: `d${index}-${slug}`,
                    slug,
                    name: name ?? characterName(slug),
                });
            } else {
                overflow += 1;
            }

            return;
        }

        if (notes.length < MAX_NOTES) {
            notes.push({
                kind: 'note',
                key: `n${index}`,
                label: shorten(row[0]),
            });
        } else {
            overflow += 1;
        }
    });

    return { dragons, notes, overflow };
}
