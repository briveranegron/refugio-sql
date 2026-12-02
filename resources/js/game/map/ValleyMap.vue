<script setup lang="ts">
// The big illustrated valley (public/escenas/map.svg, inlined so its mist and
// fireflies can drift) with HTML overlays laid on the trail anchors:
// lantern milestones, a hanging paper tag per zone, Lumo over the current
// level and a paper card on hover/focus.
//
// Keyboard: the trail is one tab stop (roving tabindex). Arrows move along
// it, Home/End jump to the ends, Enter opens a playable level.
import { useElementSize } from '@vueuse/core';
import { gsap } from 'gsap';
import {
    computed,
    nextTick,
    onBeforeUnmount,
    onMounted,
    ref,
    watch,
} from 'vue';
import { loadDecorativeSvg } from '../characters/svgLoader';
import { useReduced } from '../effects/motion';
import DragonSprite from '../stage/DragonSprite.vue';
import type { MapChapter, Zone } from '../types';
import HangingTag from '../ui/HangingTag.vue';
import { levelStatusLabel, levelTypeLabel } from '../ui/labels';
import { levelUrl } from '../ui/urls';
import LevelTooltip from './LevelTooltip.vue';
import MapLantern from './MapLantern.vue';
import {
    DEFAULT_ANCHORS,
    DEFAULT_ZONE_LABELS,
    isZone,
    MAP_HEIGHT,
    MAP_WIDTH,
    pointStyle,
    readMapGeometry,
    trailStops,
} from './mapLayout';
import type { MapPoint, TrailStop } from './mapLayout';

const props = defineProps<{
    /** Chapters already sorted (chapter and level position). */
    chapters: MapChapter[];
    /** Slug of the next level to play (Lumo waits there). */
    currentSlug: string | null;
}>();

const reduced = useReduced();

const scroller = ref<HTMLElement | null>(null);
const frame = ref<HTMLElement | null>(null);
const svgHost = ref<HTMLElement | null>(null);
const svgReady = ref(false);

const anchors = ref<readonly MapPoint[]>(DEFAULT_ANCHORS);
const zoneLabels: Readonly<Record<Zone, MapPoint>> = DEFAULT_ZONE_LABELS;

const { width: frameWidth } = useElementSize(frame);
const { width: scrollerWidth } = useElementSize(scroller);

/** Everything on the map scales with its rendered width. */
const scale = computed(() => (frameWidth.value || 1100) / MAP_WIDTH);
const lanternSize = computed(() =>
    Math.round(Math.min(64, Math.max(36, 66 * scale.value))),
);
const lumoSize = computed(() =>
    Math.round(Math.min(96, Math.max(58, 92 * scale.value))),
);

const stops = computed(() => trailStops(props.chapters, anchors.value));
const placed = computed(() => stops.value.filter((stop) => stop.point));

const currentIndex = computed(() =>
    placed.value.findIndex((stop) => stop.slug === props.currentSlug),
);
const current = computed(() =>
    currentIndex.value >= 0 ? placed.value[currentIndex.value] : null,
);

// ---------- zones ----------

const ZONE_COLORS: Record<Zone, 'lantern' | 'leaf' | 'mist'> = {
    criadero: 'lantern',
    nidos: 'leaf',
    niebla: 'mist',
};

/** Room kept between a zone tag and the frame's rounded edge, in px. */
const ZONE_EDGE = 16;

const zoneTags = computed(() =>
    props.chapters.flatMap((chapter) => {
        if (!isZone(chapter.zone)) {
            return [];
        }

        const point = zoneLabels[chapter.zone];
        const solved = chapter.levels.filter(
            (l) => l.status === 'solved',
        ).length;
        const locked = chapter.levels.every((l) => l.status === 'locked');
        const align =
            point.x < MAP_WIDTH * 0.2
                ? 'start'
                : point.x > MAP_WIDTH * 0.8
                  ? 'end'
                  : 'center';
        // The tag hangs 30 px past its anchor on the outer side: on a narrow
        // frame (phones) that would cross the rounded edge, so it moves in.
        const x = point.x * scale.value;
        const width = frameWidth.value || MAP_WIDTH * scale.value;
        const shift =
            align === 'start'
                ? Math.max(0, ZONE_EDGE - (x - 30))
                : align === 'end'
                  ? Math.min(0, width - ZONE_EDGE - (x + 30))
                  : 0;

        return [
            {
                zone: chapter.zone,
                title: chapter.title,
                // Not "Entre la niebla": one of the zones is called La niebla.
                kicker: locked
                    ? 'Bloqueada'
                    : `${solved} de ${chapter.levels.length} encargos`,
                locked,
                point,
                color: ZONE_COLORS[chapter.zone],
                align,
                style: { ...pointStyle(point), '--zone-shift': `${shift}px` },
            },
        ];
    }),
);

function applyZoneState(): void {
    const svg = svgHost.value?.querySelector('svg');

    if (!svg) {
        return;
    }

    const locked = new Set(
        zoneTags.value.filter((tag) => tag.locked).map((tag) => tag.zone),
    );

    svg.querySelectorAll<SVGGElement>('g.zone').forEach((group) => {
        group.classList.toggle(
            'is-locked',
            locked.has((group.dataset.zone ?? '') as Zone),
        );
    });
}

// ---------- hover card ----------

const active = ref<number | null>(null);
const nudges = ref<Record<number, number>>({});

const activeStop = computed<TrailStop | null>(() =>
    active.value === null ? null : (placed.value[active.value] ?? null),
);

/**
 * The card moves when it would cover a zone tag: first sideways (away from
 * the tag), then to the other side of the lantern.
 */
type TipAlign = 'start' | 'center' | 'end';
const tipFlipped = ref(false);
const tipAlign = ref<TipAlign | null>(null);
const tipHost = ref<HTMLElement | null>(null);

const tooltip = computed(() => {
    const stop = activeStop.value;

    if (!stop?.point) {
        return null;
    }

    const natural = stop.point.y > MAP_HEIGHT * 0.4 ? 'above' : 'below';
    const placement =
        tipFlipped.value === (natural === 'above') ? 'below' : 'above';

    return {
        stop,
        style: pointStyle(stop.point),
        placement,
        align:
            tipAlign.value ??
            (stop.point.x < MAP_WIDTH * 0.17
                ? 'start'
                : stop.point.x > MAP_WIDTH * 0.83
                  ? 'end'
                  : 'center'),
        offset:
            placement === 'above'
                ? Math.round(lanternSize.value * 1.25 + 8)
                : Math.round(lanternSize.value * 0.55 + 22),
    } as const;
});

function overlaps(a: DOMRect, b: DOMRect, pad = 6): boolean {
    return (
        a.left < b.right + pad &&
        a.right > b.left - pad &&
        a.top < b.bottom + pad &&
        a.bottom > b.top - pad
    );
}

/** The zone tag the open card covers, if any. */
function coveredTag(): DOMRect | null {
    const card = tipHost.value?.querySelector('.lt__card');

    if (!card || !frame.value) {
        return null;
    }

    const box = card.getBoundingClientRect();

    for (const tag of frame.value.querySelectorAll(
        '.vm__zone [data-enter="tag"]',
    )) {
        const rect = tag.getBoundingClientRect();

        if (overlaps(box, rect)) {
            return rect;
        }
    }

    return null;
}

/** The card must not be cut by the frame's rounded edge. */
function tipInsideFrame(): boolean {
    const card = tipHost.value?.querySelector('.lt__card');

    if (!card || !frame.value) {
        return true;
    }

    const box = card.getBoundingClientRect();
    const area = frame.value.getBoundingClientRect();

    return (
        box.top >= area.top &&
        box.bottom <= area.bottom &&
        box.left >= area.left &&
        box.right <= area.right
    );
}

// Flip by bounding box: the natural place, then sideways away from the
// covered tag, then the other side of the lantern (and sideways there).
watch(
    active,
    async () => {
        tipFlipped.value = false;
        tipAlign.value = null;
        await nextTick();

        const tag = coveredTag();
        const anchor = tipHost.value?.getBoundingClientRect();

        if (!tag || !anchor) {
            return;
        }

        const away: TipAlign =
            (tag.left + tag.right) / 2 < anchor.left ? 'start' : 'end';
        const tries: Array<[boolean, TipAlign | null]> = [
            [false, away],
            [true, null],
            [true, away],
        ];

        for (const [flipped, align] of tries) {
            tipFlipped.value = flipped;
            tipAlign.value = align;
            await nextTick();

            if (!coveredTag() && tipInsideFrame()) {
                return;
            }
        }

        tipFlipped.value = false;
        tipAlign.value = null;
    },
    { flush: 'post' },
);

function stopLabel(stop: TrailStop): string {
    const where = `${stop.chapterTitle}, encargo ${stop.position}`;
    const type = levelTypeLabel[stop.type];
    const state =
        stop.status === 'solved'
            ? `resuelto con ${stop.stars} de 3 estrellas`
            : stop.status === 'available'
              ? 'disponible'
              : `${levelStatusLabel.locked}: se abre al terminar el anterior`;

    return `${stop.index + 1}. ${stop.title} (${where}; ${type}). ${state}`;
}

function onBlocked(index: number): void {
    nudges.value = { ...nudges.value, [index]: (nudges.value[index] ?? 0) + 1 };
    active.value = index;
}

// ---------- keyboard (roving tabindex) ----------

const focusIndex = ref(0);
const lanternEls = ref<HTMLElement[]>([]);

function setLanternRef(el: unknown, index: number): void {
    const node = (el as { $el?: unknown } | null)?.$el ?? el;

    if (node instanceof HTMLElement) {
        lanternEls.value[index] = node;
    }
}

function focusStop(index: number): void {
    const count = placed.value.length;

    if (count === 0) {
        return;
    }

    const next = Math.max(0, Math.min(count - 1, index));
    focusIndex.value = next;
    void nextTick(() => lanternEls.value[next]?.focus());
}

function onKeydown(event: KeyboardEvent, index: number): void {
    switch (event.key) {
        case 'ArrowRight':
        case 'ArrowDown':
            event.preventDefault();
            focusStop(index + 1);
            break;
        case 'ArrowLeft':
        case 'ArrowUp':
            event.preventDefault();
            focusStop(index - 1);
            break;
        case 'Home':
            event.preventDefault();
            focusStop(0);
            break;
        case 'End':
            event.preventDefault();
            focusStop(placed.value.length - 1);
            break;
        case 'Escape':
            active.value = null;
            break;
    }
}

function onActivate(index: number): void {
    active.value = index;
    focusIndex.value = index;
}

function onDeactivate(index: number): void {
    if (active.value === index) {
        active.value = null;
    }
}

// ---------- svg + motion ----------

let ctx: gsap.Context | null = null;
let ambient: gsap.Context | null = null;
let disposed = false;

function startAmbient(svg: SVGSVGElement): void {
    ambient?.revert();

    if (reduced.value) {
        return;
    }

    ambient = gsap.context(() => {
        svg.querySelectorAll('.map-mist > *').forEach((puff, i) => {
            gsap.to(puff, {
                x: i % 2 === 0 ? 46 : -40,
                duration: 14 + (i % 4) * 3,
                ease: 'sine.inOut',
                repeat: -1,
                yoyo: true,
                delay: -i * 2.3,
            });
        });

        svg.querySelectorAll('.map-fireflies > *').forEach((fly, i) => {
            gsap.to(fly, {
                opacity: 0.25,
                duration: 1.4 + (i % 5) * 0.35,
                ease: 'sine.inOut',
                repeat: -1,
                yoyo: true,
                delay: (i % 7) * 0.3,
            });
        });

        // Classes, not fill="url(#map-halo)": uniquifyIds rewrites the ids.
        svg.querySelectorAll('.lantern-glow, .amb-glow').forEach((halo, i) => {
            gsap.to(halo, {
                opacity: 0.55,
                duration: 1.8 + (i % 3) * 0.5,
                ease: 'sine.inOut',
                repeat: -1,
                yoyo: true,
            });
        });
    }, svg);
}

async function loadMap(): Promise<void> {
    try {
        const svg = await loadDecorativeSvg(
            '/escenas/map.svg',
            'xMidYMid meet',
        );

        if (disposed || !svgHost.value) {
            return;
        }

        svg.style.overflow = 'hidden';
        svgHost.value.replaceChildren(svg);

        const geometry = readMapGeometry(svg);

        if (geometry.anchors.length > 0) {
            anchors.value = geometry.anchors;
        }

        // Zone tags keep the tuned DEFAULT_ZONE_LABELS (see mapLayout.ts).
        applyZoneState();
        svgReady.value = true;
        startAmbient(svg);
    } catch {
        // The painted fallback stays; lanterns already use the default anchors.
    }
}

function scrollToCurrent(): void {
    const box = scroller.value;
    const stop = current.value;

    if (!box || !stop?.point || box.scrollWidth <= box.clientWidth) {
        return;
    }

    const x = (stop.point.x / MAP_WIDTH) * box.scrollWidth;
    box.scrollLeft = Math.max(0, x - box.clientWidth / 2);
}

/** The next lantern (and Lumo) must be on screen when the map opens. */
function revealCurrent(): void {
    const lantern = frame.value?.querySelector<HTMLElement>('[data-current]');

    if (!lantern) {
        return;
    }

    // The anchor is the lantern's foot: the lantern and Lumo stand above it.
    const point = lantern.getBoundingClientRect();
    const top =
        point.top -
        lanternSize.value -
        Math.round(lanternSize.value * 1.1) -
        lumoSize.value;
    const bottom = point.bottom + 36;
    const margin = 16;

    if (top >= margin && bottom <= window.innerHeight - margin) {
        return;
    }

    window.scrollBy({
        top: (top + bottom) / 2 - window.innerHeight / 2,
        behavior: reduced.value ? 'auto' : 'smooth',
    });
}

/**
 * Lumo waits above the next lantern; when a zone tag hangs right there,
 * Lumo moves aside (towards the trail, away from the tag) instead of
 * covering its name.
 */
const lumoShift = computed(() => {
    const point = current.value?.point;

    if (!point) {
        return 0;
    }

    const near = zoneTags.value.find(
        (tag) =>
            Math.abs(tag.point.x - point.x) < 300 &&
            Math.abs(tag.point.y - point.y) < 320,
    );

    if (!near) {
        return 0;
    }

    const away = point.x >= near.point.x ? 1 : -1;

    return Math.round(away * lumoSize.value * 0.6);
});

function playEntrance(): void {
    if (!frame.value) {
        return;
    }

    ctx = gsap.context(() => {
        if (reduced.value) {
            const all = frame.value?.querySelectorAll('[data-enter]') ?? [];

            if (all.length > 0) {
                gsap.from([...all], { autoAlpha: 0, duration: 0.5 });
            }

            return;
        }

        gsap.from('[data-enter="stop"]', {
            autoAlpha: 0,
            scale: 0.3,
            y: 14,
            duration: 0.5,
            ease: 'back.out(2.2)',
            stagger: 0.045,
            delay: 0.25,
        });
        gsap.from('[data-enter="tag"]', {
            autoAlpha: 0,
            y: -36,
            rotation: -8,
            duration: 0.7,
            ease: 'back.out(1.6)',
            stagger: 0.15,
            delay: 0.45,
        });
        // Lumo only waits on the map while some lantern is still to light.
        const lumo = current.value
            ? frame.value?.querySelector('[data-enter="lumo"]')
            : null;

        if (lumo) {
            gsap.from(lumo, {
                autoAlpha: 0,
                x: -120,
                y: -90,
                rotation: -20,
                duration: 1.1,
                ease: 'power2.out',
                delay: 0.25 + placed.value.length * 0.045,
            });
        }
    }, frame.value);
}

onMounted(() => {
    focusIndex.value = Math.max(0, currentIndex.value);
    playEntrance();
    scrollToCurrent();
    void loadMap();
    window.setTimeout(revealCurrent, 350);
});

onBeforeUnmount(() => {
    disposed = true;
    ctx?.revert();
    ambient?.revert();
});

const scrollable = computed(
    () => scrollerWidth.value > 0 && frameWidth.value > scrollerWidth.value + 4,
);

watch(zoneTags, applyZoneState);
</script>

<template>
    <div class="vm">
        <div ref="scroller" class="vm__scroller">
            <div
                ref="frame"
                class="vm__frame"
                :class="{ 'vm__frame--ready': svgReady }"
            >
                <div ref="svgHost" class="vm__svg" aria-hidden="true" />

                <!-- Zone names: paper tags on a cord. -->
                <div
                    v-for="tag in zoneTags"
                    :key="tag.zone"
                    class="vm__anchor vm__zone"
                    :class="`vm__zone--${tag.align}`"
                    :style="tag.style"
                >
                    <div class="vm__place">
                        <div data-enter="tag">
                            <HangingTag
                                :text="tag.title"
                                :kicker="tag.kicker"
                                :color="tag.color"
                                :size="scale < 0.6 ? 'sm' : 'md'"
                                :cord="14"
                                :kicker-icon="tag.locked ? 'lock' : undefined"
                            />
                        </div>
                    </div>
                </div>

                <!-- Lantern milestones along the trail. -->
                <ol class="vm__trail" aria-label="Camino de encargos del valle">
                    <li
                        v-for="(stop, i) in placed"
                        :key="stop.slug"
                        class="vm__anchor vm__stop"
                        :class="{ 'vm__stop--active': active === i }"
                        :data-current="
                            stop.slug === currentSlug ? '' : undefined
                        "
                        :style="pointStyle(stop.point!)"
                    >
                        <div class="vm__place">
                            <div data-enter="stop">
                                <MapLantern
                                    :ref="(el) => setLanternRef(el, i)"
                                    :status="stop.status"
                                    :number="stop.index + 1"
                                    :stars="stop.stars"
                                    :href="
                                        stop.status === 'locked'
                                            ? null
                                            : levelUrl(stop.slug)
                                    "
                                    :label="stopLabel(stop)"
                                    :size="lanternSize"
                                    :current="stop.slug === currentSlug"
                                    :tabbable="focusIndex === i"
                                    :nudge="nudges[i] ?? 0"
                                    @activate="onActivate(i)"
                                    @deactivate="onDeactivate(i)"
                                    @blocked="onBlocked(i)"
                                    @keydown="onKeydown($event, i)"
                                />
                            </div>
                        </div>
                    </li>
                </ol>

                <!-- Lumo waits over the next level. -->
                <div
                    v-if="current?.point"
                    class="vm__anchor vm__lumo"
                    :style="{
                        ...pointStyle(current.point),
                        '--lumo-lift': `${Math.round(lanternSize * 0.78)}px`,
                        '--lumo-shift': `${lumoShift}px`,
                    }"
                    aria-hidden="true"
                >
                    <div class="vm__place">
                        <div data-enter="lumo">
                            <div class="vm__lumo-bob">
                                <DragonSprite
                                    slug="lumo"
                                    :size="lumoSize"
                                    flying
                                    label=""
                                />
                            </div>
                        </div>
                    </div>
                </div>

                <div
                    v-if="tooltip"
                    ref="tipHost"
                    class="vm__anchor vm__tip"
                    :style="tooltip.style"
                >
                    <LevelTooltip
                        :stop="tooltip.stop"
                        :placement="tooltip.placement"
                        :align="tooltip.align"
                        :offset="tooltip.offset"
                    />
                </div>
            </div>
        </div>
        <p v-if="scrollable" class="vm__swipe rf-hand" aria-hidden="true">
            ← Desliza para recorrer el valle →
        </p>
    </div>
</template>

<style scoped>
.vm {
    position: relative;
}

.vm__scroller {
    overflow-x: auto;
    overflow-y: hidden;
    overscroll-behavior-x: contain;
    border-radius: 26px;
    scrollbar-width: thin;
    scrollbar-color: var(--sky-3) transparent;
}

.vm__frame {
    position: relative;
    width: 100%;
    min-width: 820px;
    aspect-ratio: 1600 / 1000;
    overflow: hidden;
    border: 3px solid var(--ink);
    border-radius: 26px;
    /* Painted stand-in while the illustration loads. */
    background:
        radial-gradient(
            60% 40% at 50% 18%,
            rgba(217, 205, 240, 0.55),
            transparent 70%
        ),
        linear-gradient(
            180deg,
            #4b3f7a 0%,
            #6f6a9e 22%,
            #8fbf6a 34%,
            #79ad5c 70%,
            #6a9d52 100%
        );
    box-shadow:
        0 6px 0 var(--ink),
        var(--shadow-float);
    isolation: isolate;
}

.vm__svg {
    position: absolute;
    inset: 0;
    opacity: 0;
    transition: opacity 500ms ease;
}

.vm__frame--ready .vm__svg {
    opacity: 1;
}

.vm__svg :deep(svg) {
    display: block;
    width: 100%;
    height: 100%;
}

.vm__svg :deep(g.zone) {
    transition: filter 400ms ease;
}

/* A zone the player has not reached yet sleeps under the mist. */
.vm__svg :deep(g.zone.is-locked) {
    filter: saturate(0.45) brightness(0.8);
}

.vm__trail {
    margin: 0;
    padding: 0;
    list-style: none;
}

/* Zero-size anchor at a map point; children position themselves from it. */
.vm__anchor {
    position: absolute;
    width: 0;
    height: 0;
}

.vm__stop {
    z-index: 4;
}

.vm__stop > .vm__place {
    position: absolute;
    left: 0;
    top: 0;
    transform: translate(-50%, -88%);
}

.vm__stop--active {
    z-index: 6;
}

.vm__zone {
    z-index: 3;
}

.vm__zone > .vm__place {
    position: absolute;
    top: -6px;
    left: 0;
}

.vm__zone--center > .vm__place {
    transform: translateX(-50%);
}

.vm__zone--start > .vm__place {
    transform: translateX(calc(-30px + var(--zone-shift, 0px)));
}

.vm__zone--end > .vm__place {
    transform: translateX(calc(-100% + 30px + var(--zone-shift, 0px)));
}

.vm__lumo {
    z-index: 5;
    pointer-events: none;
}

.vm__lumo > .vm__place {
    position: absolute;
    left: 0;
    top: 0;
    transform: translate(
        calc(-50% + var(--lumo-shift, 0px)),
        calc(-100% - var(--lumo-lift))
    );
}

.vm__lumo-bob {
    animation: vm-hover 2.6s ease-in-out infinite;
}

.vm__tip {
    z-index: 10;
}

.vm__swipe {
    margin-top: 0.5rem;
    text-align: center;
    font-size: 1.05rem;
    color: var(--paper);
    text-shadow: 0 2px 0 rgba(43, 37, 64, 0.6);
}

@keyframes vm-hover {
    0%,
    100% {
        transform: translate(0, 0) rotate(-3deg);
    }
    30% {
        transform: translate(6px, -8px) rotate(2deg);
    }
    65% {
        transform: translate(-5px, -4px) rotate(-1deg);
    }
}

@media (prefers-reduced-motion: reduce) {
    .vm__lumo-bob {
        animation: none;
    }

    .vm__svg {
        transition: none;
    }
}
</style>
