// Geometry of public/escenas/map.svg (viewBox 0 0 1600 1000) and helpers to
// lay the levels of MapProps along its trail. The SVG is the source of truth
// (circle.map-node / g.zone[data-label-x|y]); these constants are the same
// values, used until the file is loaded or if it cannot be read.

import type { MapChapter, MapLevel, Zone } from '../types';

export const MAP_WIDTH = 1600;
export const MAP_HEIGHT = 1000;

export type MapPoint = { x: number; y: number };

/** Trail anchors, in level order (map-node data-index 0..16). */
export const DEFAULT_ANCHORS: readonly MapPoint[] = [
    { x: 170, y: 885 },
    { x: 390, y: 842 },
    { x: 610, y: 895 },
    { x: 830, y: 852 },
    { x: 1065, y: 880 },
    { x: 1300, y: 842 },
    { x: 1445, y: 722 },
    { x: 1255, y: 628 },
    { x: 995, y: 668 },
    { x: 745, y: 618 },
    { x: 505, y: 664 },
    { x: 282, y: 560 },
    { x: 330, y: 420 },
    { x: 560, y: 352 },
    { x: 820, y: 392 },
    { x: 1080, y: 330 },
    { x: 1335, y: 262 },
];

/**
 * Where each zone's hanging tag is pinned. Tuned from the SVG's suggestion
 * (g.zone data-label-x/y) so the tags never cover a lantern at any width:
 * criadero sits by the river bank, nidos above the rocks by the pond.
 */
export const DEFAULT_ZONE_LABELS: Readonly<Record<Zone, MapPoint>> = {
    criadero: { x: 60, y: 640 },
    nidos: { x: 1500, y: 515 },
    niebla: { x: 70, y: 200 },
};

export const ZONES: readonly Zone[] = ['criadero', 'nidos', 'niebla'];

export function isZone(value: string): value is Zone {
    return (ZONES as readonly string[]).includes(value);
}

/** A level placed on the trail. */
export type TrailStop = MapLevel & {
    /** 0-based index along the whole trail. */
    index: number;
    chapterSlug: string;
    chapterTitle: string;
    chapterPosition: number;
    zone: string;
    /** Position on the map; null when the trail has no anchor left for it. */
    point: MapPoint | null;
};

export function sortedChapters(chapters: MapChapter[]): MapChapter[] {
    return [...chapters]
        .sort((a, b) => a.position - b.position)
        .map((chapter) => ({
            ...chapter,
            levels: [...chapter.levels].sort((a, b) => a.position - b.position),
        }));
}

export function trailStops(
    chapters: MapChapter[],
    anchors: readonly MapPoint[],
): TrailStop[] {
    let index = 0;

    return chapters.flatMap((chapter) =>
        chapter.levels.map((level) => {
            const stop: TrailStop = {
                ...level,
                index,
                chapterSlug: chapter.slug,
                chapterTitle: chapter.title,
                chapterPosition: chapter.position,
                zone: chapter.zone,
                point: anchors[index] ?? null,
            };
            index++;

            return stop;
        }),
    );
}

/** Reads the anchors and zone label points from the loaded map SVG. */
export function readMapGeometry(svg: SVGSVGElement): {
    anchors: MapPoint[];
    labels: Partial<Record<Zone, MapPoint>>;
} {
    const anchors: MapPoint[] = [];

    svg.querySelectorAll<SVGCircleElement>('circle.map-node').forEach(
        (node) => {
            const index = Number(node.dataset.index);
            const x = Number(node.getAttribute('cx'));
            const y = Number(node.getAttribute('cy'));

            if (
                Number.isInteger(index) &&
                index >= 0 &&
                Number.isFinite(x) &&
                Number.isFinite(y)
            ) {
                anchors[index] = { x, y };
            }
        },
    );

    const labels: Partial<Record<Zone, MapPoint>> = {};

    svg.querySelectorAll<SVGGElement>('g.zone').forEach((group) => {
        const zone = group.dataset.zone ?? '';
        const x = Number(group.dataset.labelX);
        const y = Number(group.dataset.labelY);

        if (isZone(zone) && Number.isFinite(x) && Number.isFinite(y)) {
            labels[zone] = { x, y };
        }
    });

    // A sparse array (missing index) would break the trail: keep it dense.
    return { anchors: anchors.filter(Boolean), labels };
}

/** CSS left/top in % of the map box. */
export function pointStyle(point: MapPoint): { left: string; top: string } {
    return {
        left: `${((point.x / MAP_WIDTH) * 100).toFixed(3)}%`,
        top: `${((point.y / MAP_HEIGHT) * 100).toFixed(3)}%`,
    };
}
