<script setup lang="ts">
import { gsap } from 'gsap';
import {
    computed,
    nextTick,
    onBeforeUnmount,
    onMounted,
    ref,
    shallowRef,
    watch,
} from 'vue';
import type { ComponentPublicInstance } from 'vue';
import { characterName, characterSrc, isSafeSlug } from '../characters/catalog';
import type { CharacterTrigger } from '../characters/SvgGsapDriver';
import { preloadSvg } from '../characters/svgLoader';
import { AnimGroup } from '../effects/animGroup';
import { burst, burstOver } from '../effects/burst';
import { useReduced } from '../effects/motion';
import { sfx } from '../effects/sound';
import { useSceneActive } from '../effects/useSceneActive';
import { gameBus } from '../events';
import type { GameEvents } from '../events';
import type { CharacterState, SqlValue } from '../types';
import DragonSprite from './DragonSprite.vue';
import Fireflies from './Fireflies.vue';
import MistLayer from './MistLayer.vue';
import {
    castFromResult,
    castCentersOnScreen,
    idleSpotsOnScreen,
    maxDragonsFor,
    NARROW_SCENE,
} from './sceneActors';
import type { LookupRow, NoteActor } from './sceneActors';
import ZoneBackdrop from './ZoneBackdrop.vue';

/**
 * The living habitat above the notebook: zone backdrop with parallax, mist,
 * fireflies, Lumo fluttering and the dragons that answer the player's query.
 * Listens to gameBus: 'query:running', 'query:result', 'attempt:result'.
 */
const props = withDefaults(
    defineProps<{
        /** 'criadero' | 'nidos' | 'niebla' (public/escenas/zona-{zone}.svg). */
        zone: string;
        /** Visible rows of `dragones`, to identify result rows. */
        lookup?: readonly LookupRow[];
        /** Species slugs that wander before the first query (1–2). */
        idleDragons?: readonly string[];
        /** Show Lumo fluttering around. */
        lumo?: boolean;
    }>(),
    { lookup: () => [], idleDragons: () => [], lumo: true },
);

type SpriteHandle = {
    fire: (trigger: CharacterTrigger) => void;
    land: () => void;
    look: (x: number, y?: number) => void;
    el: () => HTMLElement | null;
};

type StageActor = {
    key: string;
    slug: string;
    name?: string;
    /** Balloon with the name visible (narrow scenes: first 3, or on tap). */
    showName: boolean;
    role: 'idle' | 'cast';
    state: CharacterState;
    flying: boolean;
    flip: boolean;
};

type StageNote = NoteActor & { rotation: number };

/** Art: viewBox 1600×320 with the ground at y≈270; sprites' feet at 234/256. */
const SCENE_W = 1600;
const SCENE_H = 320;
const GROUND_Y = 270;
const FEET = 234 / 256;
const NEAR_DEPTH = 24;
/** Lumo never flies closer than this to the scene's edges. */
const LUMO_PAD = 24;
/** On narrow scenes only a few names are shown (the rest on tap). */
const NARROW_NAMES = 3;

const root = ref<HTMLElement | null>(null);
const backdrop = ref<InstanceType<typeof ZoneBackdrop> | null>(null);
const mist = ref<InstanceType<typeof MistLayer> | null>(null);
const actorLayer = ref<HTMLElement | null>(null);
const fxLayer = ref<HTMLElement | null>(null);
const lumoLayer = ref<HTMLElement | null>(null);
const lumoEl = ref<HTMLElement | null>(null);
const lumoSpin = ref<HTMLElement | null>(null);
const lumoSprite = ref<SpriteHandle | null>(null);

const actors = ref<StageActor[]>([]);
const notes = ref<StageNote[]>([]);
const overflow = ref(0);
const lumoState = ref<CharacterState>('idle');
const lumoFlip = ref(false);
const hasCast = ref(false);

const actorEls = new Map<string, HTMLElement>();
const noteEls = new Map<string, HTMLElement>();
const sprites = new Map<string, SpriteHandle>();
const anims = new AnimGroup();
const timers = new Set<ReturnType<typeof setTimeout>>();

const reduced = useReduced();
const active = useSceneActive(root);
const paused = computed(() => !active.value);
// Own measurement: useElementSize resets to 0 right after mount, and the
// scene placed Lumo and the idle dragons at 0x0 (clipped in the corner).
const width = ref(0);
const height = ref(0);
let sizeObserver: ResizeObserver | null = null;

function measure(): void {
    const el = root.value;

    if (el) {
        width.value = el.clientWidth;
        height.value = el.clientHeight;
    }
}

let generation = 0;
/** performance.now() when the current cast has finished arriving. */
let settledAt = 0;
let stopFirstLayout: (() => void) | null = null;
/** Lumo's flight loop is running (it chains itself leg after leg). */
let lumoTravelling = false;
let parallax: {
    actors: gsap.QuickToFunc;
    lumo: gsap.QuickToFunc;
} | null = null;

// ---------- layout ----------

const sceneScale = computed(
    () => Math.max(width.value / SCENE_W, height.value / SCENE_H) || 1,
);
const groundY = computed(
    () => height.value - (SCENE_H - GROUND_Y) * sceneScale.value,
);
const baseSize = computed(() =>
    gsap.utils.clamp(56, 128, Math.round(height.value * 0.38)),
);
const spriteSize = computed(() => {
    const n = actors.value.length;

    if (n <= 2) {
        return baseSize.value;
    }

    // Every extra dragon takes ~0.72 of a sprite's width.
    const fit = (width.value - 24) / (n * 0.72 + 0.28);

    return Math.round(gsap.utils.clamp(40, baseSize.value, fit));
});
const lumoSize = computed(() =>
    gsap.utils.clamp(44, 96, Math.round(height.value * 0.3)),
);
const noteSize = computed(() =>
    gsap.utils.clamp(34, 54, Math.round(height.value * 0.2)),
);
const fireflyCount = computed(() => (width.value < 520 ? 8 : 14));
const mistDensity = computed(() => (props.zone === 'niebla' ? 0.85 : 0.5));

const ariaLabel = computed(() => {
    const dragons = actors.value.filter((actor) => actor.role === 'cast');

    if (!hasCast.value) {
        return 'Escena del refugio';
    }

    if (dragons.length === 0) {
        return 'Escena del refugio: ningún dragón acude a la consulta';
    }

    const names = dragons.map((actor) => actor.name ?? actor.slug);
    const extra = overflow.value > 0 ? ` y ${overflow.value} más` : '';

    return `Escena del refugio: acuden ${names.join(', ')}${extra}`;
});

/** Centres of the arriving cast, cached per layout (slot() runs per dragon). */
let centersKey = '';
let centers: number[] = [];

function castCenter(index: number, count: number): number {
    const size = spriteSize.value;
    const key = `${props.zone}|${width.value}|${height.value}|${size}|${count}`;

    if (key !== centersKey) {
        centersKey = key;
        centers = castCentersOnScreen(
            props.zone,
            width.value,
            height.value,
            size,
            count,
        );
    }

    return centers[index] ?? width.value / 2;
}

function slot(index: number, count: number): { x: number; y: number } {
    const size = spriteSize.value;
    // Every other dragon stands a little closer to the viewer.
    const depth = index % 2 ? size * 0.06 : 0;

    return {
        x: castCenter(index, count) - size / 2,
        y: groundY.value - size * FEET + depth,
    };
}

/** Notes are as wide as their text: centre them on their spot. */
function noteSlot(
    index: number,
    count: number,
    el?: HTMLElement,
): { x: number; y: number } {
    const size = noteSize.value;
    const noteWidth = el?.offsetWidth || size;
    const span = Math.min(width.value * 0.72, count * 96);
    const step = count > 1 ? span / (count - 1) : 0;

    return {
        x: width.value / 2 - span / 2 + index * step - noteWidth / 2,
        y: groundY.value - size * 0.8 + (index % 2) * 4,
    };
}

// ---------- refs from the template ----------

function asElement(
    value: Element | ComponentPublicInstance | null,
): HTMLElement | null {
    return value instanceof HTMLElement ? value : null;
}

function setActorEl(
    key: string,
    value: Element | ComponentPublicInstance | null,
): void {
    const el = asElement(value);

    if (el) {
        actorEls.set(key, el);
    } else {
        actorEls.delete(key);
    }
}

function setNoteEl(
    key: string,
    value: Element | ComponentPublicInstance | null,
): void {
    const el = asElement(value);

    if (el) {
        noteEls.set(key, el);
    } else {
        noteEls.delete(key);
    }
}

function setSprite(
    key: string,
    value: Element | ComponentPublicInstance | null,
): void {
    if (value && !(value instanceof Element)) {
        sprites.set(key, value as unknown as SpriteHandle);
    } else {
        sprites.delete(key);
    }
}

function setLumoSprite(value: Element | ComponentPublicInstance | null): void {
    lumoSprite.value =
        value && !(value instanceof Element)
            ? (value as unknown as SpriteHandle)
            : null;
}

// ---------- timing helpers ----------

function later(ms: number, fn: () => void): void {
    const id = setTimeout(() => {
        timers.delete(id);
        fn();
    }, ms);
    timers.add(id);
}

function clearTimers(): void {
    timers.forEach((id) => clearTimeout(id));
    timers.clear();
}

function wait(ms: number): Promise<void> {
    return new Promise((resolve) => later(ms, resolve));
}

// ---------- idle wanderers ----------

function wander(actor: StageActor, gen: number): void {
    const el = actorEls.get(actor.key);

    if (!el || gen !== generation || reduced.value) {
        return;
    }

    const size = spriteSize.value;
    const random = gsap.utils.random;
    const fromX = Number(gsap.getProperty(el, 'x'));
    // Hop to another free spot of the zone (never onto houses or nests).
    const spots = freeSpots().filter((x) => Math.abs(x - fromX) > size * 0.5);
    const toX = spots.length > 0 ? random(spots) : fromX;
    const distance = Math.abs(toX - fromX);

    if (distance < 24) {
        anims.track(gsap.delayedCall(random(1, 2.5), () => wander(actor, gen)));

        return;
    }

    // The art looks left; walking right means mirrored.
    actor.flip = toX > fromX;
    const hops = Math.max(1, Math.round(distance / (size * 0.45)));
    const duration = hops * 0.42;
    const baseY = slot(0, 1).y;

    anims.track(
        gsap
            .timeline({
                onComplete: () => {
                    sprites.get(actor.key)?.land();

                    if (Math.random() < 0.25) {
                        sprites
                            .get(actor.key)
                            ?.look(Math.random() < 0.5 ? -1 : 1, -0.5);
                    }

                    anims.track(
                        gsap.delayedCall(random(1.6, 4.2), () =>
                            wander(actor, gen),
                        ),
                    );
                },
            })
            .to(el, { x: toX, duration, ease: 'none' }, 0)
            .to(
                el,
                {
                    y: baseY - size * 0.12,
                    duration: 0.21,
                    ease: 'sine.out',
                    yoyo: true,
                    repeat: hops * 2 - 1,
                },
                0,
            ),
    );
}

/** Free ground spots of the zone, as screen x of a sprite's left edge. */
function freeSpots(): number[] {
    return idleSpotsOnScreen(
        props.zone,
        width.value,
        height.value,
        spriteSize.value,
    );
}

/** Idle dragons stand on free spots, one each. */
function idleX(index: number): number {
    const spots = freeSpots();

    return spots[index % spots.length] ?? width.value / 2;
}

async function showIdle(): Promise<void> {
    const gen = ++generation;
    const slugs = props.idleDragons
        .filter((slug) => isSafeSlug(slug))
        .slice(0, 2);

    actors.value = slugs.map((slug, i) => ({
        key: `idle-${gen}-${i}`,
        slug,
        role: 'idle',
        showName: false,
        state: 'idle',
        flying: false,
        flip: i % 2 === 1,
    }));
    notes.value = [];
    overflow.value = 0;
    await nextTick();

    actors.value.forEach((actor, i) => {
        const el = actorEls.get(actor.key);

        if (!el) {
            return;
        }

        const { y } = slot(0, 1);
        gsap.set(el, { x: idleX(i), y, opacity: 0 });
        anims.track(
            gsap.to(el, {
                opacity: 1,
                duration: 0.5,
                delay: 0.2 + i * 0.3,
                onComplete: () => wander(actor, gen),
            }),
        );
    });
}

// ---------- the cast answers a query ----------

async function clearStage(): Promise<void> {
    const els = [...actorEls.values(), ...noteEls.values()];
    gsap.killTweensOf(els);

    if (els.length === 0) {
        return;
    }

    const vars: gsap.TweenVars = {
        opacity: 0,
        duration: 0.25,
        stagger: 0.02,
        ease: 'power1.in',
    };

    if (!reduced.value) {
        vars.y = '-=18';
    }

    await new Promise<void>((resolve) => {
        gsap.to(els, { ...vars, onComplete: resolve });
    });
}

function arrive(
    actor: StageActor,
    index: number,
    count: number,
    gen: number,
): void {
    const el = actorEls.get(actor.key);

    if (!el) {
        return;
    }

    const target = slot(index, count);
    const size = spriteSize.value;
    const delay = index * 0.12;

    if (reduced.value) {
        gsap.set(el, { x: target.x, y: target.y, opacity: 0 });
        anims.track(gsap.to(el, { opacity: 1, duration: 0.4, delay }));

        return;
    }

    const random = gsap.utils.random;
    const fromLeft = target.x + size / 2 < width.value / 2;

    if (index % 2 === 0) {
        // Flies in from the sky, glides down and lands with a squash.
        const startX = target.x + random(-1, 1) * width.value * 0.25;
        actor.flying = true;
        actor.flip = target.x > startX;
        gsap.set(el, { x: startX, y: -size * 1.1, opacity: 1 });
        anims.track(
            gsap
                .timeline({
                    delay,
                    onComplete: () => {
                        if (gen !== generation) {
                            return;
                        }

                        actor.flying = false;
                        sprites.get(actor.key)?.land();
                        // Face the middle of the row.
                        actor.flip = fromLeft;
                    },
                })
                .to(el, { x: target.x, duration: 1, ease: 'power1.inOut' }, 0)
                .to(
                    el,
                    {
                        y: target.y - size * 0.3,
                        duration: 0.75,
                        ease: 'sine.out',
                    },
                    0,
                )
                .to(
                    el,
                    { y: target.y, duration: 0.25, ease: 'power2.in' },
                    0.75,
                ),
        );

        return;
    }

    // Hops in from the nearest side.
    const startX = fromLeft ? -size * 1.2 : width.value + size * 0.2;
    const distance = Math.abs(target.x - startX);
    const hops = Math.max(2, Math.round(distance / (size * 0.8)));
    const duration = Math.min(1.6, hops * 0.3);
    actor.flip = fromLeft;
    gsap.set(el, { x: startX, y: target.y, opacity: 1 });
    anims.track(
        gsap
            .timeline({
                delay,
                onComplete: () => {
                    if (gen === generation) {
                        sprites.get(actor.key)?.land();
                    }
                },
            })
            .to(el, { x: target.x, duration, ease: 'power1.out' }, 0)
            .to(
                el,
                {
                    y: target.y - size * 0.22,
                    duration: duration / (hops * 2),
                    ease: 'sine.out',
                    yoyo: true,
                    repeat: hops * 2 - 1,
                },
                0,
            ),
    );
}

function dropNote(note: StageNote, index: number, count: number): void {
    const el = noteEls.get(note.key);

    if (!el) {
        return;
    }

    const target = noteSlot(index, count, el);
    const delay = 0.15 + index * 0.14;

    if (reduced.value) {
        gsap.set(el, {
            x: target.x,
            y: target.y,
            rotation: note.rotation,
            opacity: 0,
        });
        anims.track(gsap.to(el, { opacity: 1, duration: 0.4, delay }));

        return;
    }

    gsap.set(el, {
        x: target.x + gsap.utils.random(-30, 30),
        y: -noteSize.value * 1.5,
        rotation: note.rotation * -3,
        opacity: 1,
    });
    // Paper flutters down: drifting sideways while it falls, then settles.
    anims.track(
        gsap
            .timeline({ delay })
            .to(el, { y: target.y, duration: 1.1, ease: 'power1.in' }, 0)
            .to(el, { x: target.x, duration: 1.1, ease: 'sine.inOut' }, 0)
            .to(
                el,
                {
                    rotation: note.rotation * 3,
                    duration: 0.36,
                    ease: 'sine.inOut',
                    yoyo: true,
                    repeat: 2,
                },
                0,
            )
            .to(el, {
                rotation: note.rotation,
                duration: 0.3,
                ease: 'back.out(2)',
            }),
    );
}

async function showCast(columns: string[], rows: SqlValue[][]): Promise<void> {
    const gen = ++generation;
    const narrow = width.value < NARROW_SCENE;
    const cast = castFromResult(
        columns,
        rows,
        props.lookup,
        maxDragonsFor(width.value),
    );
    hasCast.value = true;
    // Reactions wait until everybody has arrived (see onAttempt).
    settledAt =
        performance.now() +
        300 +
        Math.max(cast.dragons.length - 1, 0) * 120 +
        (cast.dragons.length > 0 ? 1300 : 900);

    await clearStage();

    if (gen !== generation) {
        return;
    }

    actors.value = cast.dragons.map((dragon, i) => ({
        key: `${gen}-${dragon.key}`,
        slug: dragon.slug,
        name: dragon.name,
        // Narrow: every other dragon (never two neighbours) up to 3 names.
        showName: !narrow || (i % 2 === 0 && i / 2 < NARROW_NAMES),
        role: 'cast',
        state: 'idle',
        flying: false,
        flip: false,
    }));
    notes.value = cast.notes.map((note) => ({
        ...note,
        key: `${gen}-${note.key}`,
        rotation: gsap.utils.random(-8, 8),
    }));
    overflow.value = cast.overflow;
    await nextTick();

    if (gen !== generation) {
        return;
    }

    if (cast.dragons.length > 0) {
        sfx('whoosh');
    } else if (cast.notes.length > 0) {
        sfx('pop');
    } else {
        // Nobody answered: Lumo shrugs.
        setLumoState('confused', 1400);
    }

    actors.value.forEach((actor, i) =>
        arrive(actor, i, actors.value.length, gen),
    );
    notes.value.forEach((note, i) => dropNote(note, i, notes.value.length));
}

/** Snaps everybody to their places after a resize. */
function relayout(): void {
    if (width.value === 0) {
        return;
    }

    const cast = actors.value.filter((actor) => actor.role === 'cast');
    cast.forEach((actor, i) => {
        const el = actorEls.get(actor.key);

        if (el && !gsap.isTweening(el)) {
            gsap.set(el, slot(i, cast.length));
        }
    });
    notes.value.forEach((note, i) => {
        const el = noteEls.get(note.key);

        if (el && !gsap.isTweening(el)) {
            gsap.set(el, noteSlot(i, notes.value.length, el));
        }
    });
    actors.value
        .filter((actor) => actor.role === 'idle')
        .forEach((actor, i) => {
            const el = actorEls.get(actor.key);

            if (el && !gsap.isTweening(el)) {
                gsap.set(el, { x: idleX(i), y: slot(0, 1).y });
            }
        });

    keepLumoInside();
}

/** Narrow scenes: a tap shows a hidden name for a moment. */
function revealName(actor: StageActor): void {
    if (actor.role !== 'cast' || actor.showName) {
        return;
    }

    actor.showName = true;
    later(2600, () => {
        actor.showName = false;
    });
}

// ---------- reactions ----------

function setLumoState(state: CharacterState, holdMs?: number): void {
    lumoState.value = state;

    if (holdMs !== undefined) {
        later(holdMs, () => {
            if (lumoState.value === state) {
                lumoState.value = 'idle';
            }
        });
    }
}

function celebrate(): void {
    sfx('chime');
    const layer = fxLayer.value;
    const performers = actors.value;

    performers.forEach((actor, i) => {
        later(i * 90, () => {
            const sprite = sprites.get(actor.key);
            sprite?.fire('correct');
            const el = sprite?.el();

            if (layer && el && i % 2 === 0) {
                void burstOver(layer, el, 'hearts', {
                    count: 3,
                    spread: 34,
                    size: 16,
                    lift: 0.1,
                    reduced: reduced.value,
                });
            }
        });
    });

    if (layer) {
        void burst(layer, width.value / 2, height.value * 0.35, 'sparkles', {
            count: 10,
            spread: Math.min(140, width.value * 0.3),
            reduced: reduced.value,
        });

        if (performers.length === 0) {
            void burst(layer, width.value / 2, height.value * 0.2, 'confetti', {
                count: 14,
                spread: 90,
                reduced: reduced.value,
            });
        }
    }

    // Lumo loops the loop.
    setLumoState('happy', 2400);

    if (!reduced.value && lumoSpin.value) {
        anims.track(
            gsap.to(lumoSpin.value, {
                rotation: '+=360',
                duration: 0.8,
                ease: 'power2.inOut',
                delay: 0.15,
            }),
        );
    }
}

function confuse(): void {
    sfx('bonk');
    void mist.value?.puff();
    setLumoState('confused', 2200);

    const performers = actors.value;
    performers.forEach((actor, i) => {
        later(250 + i * 60, () => {
            actor.state = 'confused';
            // Neighbours glance at each other.
            const towards = i % 2 === 0 ? 1 : -1;
            sprites.get(actor.key)?.look(actor.flip ? -towards : towards, 0.2);
        });
        later(2400 + i * 60, () => {
            actor.state = 'idle';
            sprites.get(actor.key)?.look(0, 0);
        });
    });
}

// ---------- Lumo ----------

/** Where Lumo may fly: inside the frame, clear of the edges and parallax. */
function lumoBounds(): {
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
} {
    const size = lumoSize.value;
    // The Lumo layer drifts with the pointer parallax (see onPointerMove).
    const drift = NEAR_DEPTH * 1.4 * sceneScale.value;
    const minX = LUMO_PAD + drift;
    const maxX = Math.max(minX, width.value - size - LUMO_PAD - drift);
    // The bob lifts it 7 px and the wings reach a little above the box.
    const minY = LUMO_PAD;
    const maxY = Math.max(
        minY,
        Math.min(height.value * 0.34, groundY.value - size * 1.4),
    );

    return { minX, maxX, minY, maxY };
}

/** Resting place: high on the left, well inside the frame. */
function placeLumo(): void {
    const el = lumoEl.value;

    if (!el) {
        return;
    }

    const box = lumoBounds();
    gsap.set(el, {
        x: gsap.utils.clamp(box.minX, box.maxX, width.value * 0.06),
        y: gsap.utils.clamp(box.minY, box.maxY, height.value * 0.18),
    });
}

/** After a resize, a resting Lumo outside the frame comes back in. */
function keepLumoInside(): void {
    const el = lumoEl.value;

    if (!el || !props.lumo || width.value === 0 || gsap.isTweening(el)) {
        return;
    }

    const box = lumoBounds();
    const x = Number(gsap.getProperty(el, 'x'));
    const y = Number(gsap.getProperty(el, 'y'));
    const inside =
        x >= box.minX && x <= box.maxX && y >= box.minY && y <= box.maxY;

    if (!inside) {
        placeLumo();
    }

    if (!lumoTravelling) {
        flyLumo();
    }
}

function flyLumo(): void {
    const el = lumoEl.value;

    if (!el || reduced.value || width.value === 0) {
        return;
    }

    const random = gsap.utils.random;
    const box = lumoBounds();
    const fromX = Number(gsap.getProperty(el, 'x'));
    const toX = random(box.minX, box.maxX);
    const toY = random(box.minY, box.maxY);
    lumoFlip.value = toX > fromX;
    lumoTravelling = true;

    anims.track(
        gsap.to(el, {
            x: toX,
            y: toY,
            duration: random(2.6, 4.2),
            ease: 'sine.inOut',
            onComplete: () => {
                anims.track(gsap.delayedCall(random(0.4, 1.6), flyLumo));
            },
        }),
    );
}

function startLumo(): void {
    if (!props.lumo) {
        return;
    }

    placeLumo();

    if (reduced.value || !lumoSpin.value) {
        return;
    }

    // Hovering bob on the inner wrapper, travel on the outer one.
    anims.track(
        gsap.to(lumoSpin.value, {
            y: -7,
            duration: 0.7,
            ease: 'sine.inOut',
            yoyo: true,
            repeat: -1,
        }),
    );
    flyLumo();
}

// ---------- pointer parallax ----------

function onPointerMove(event: PointerEvent): void {
    const el = root.value;

    if (!el || !parallax || paused.value || reduced.value) {
        return;
    }

    const rect = el.getBoundingClientRect();
    const clamp = gsap.utils.clamp(-1, 1);
    const nx = clamp(((event.clientX - rect.left) / rect.width) * 2 - 1);
    const ny = clamp(((event.clientY - rect.top) / rect.height) * 2 - 1);

    backdrop.value?.setPointer(nx, ny);
    parallax.actors(-nx * NEAR_DEPTH * sceneScale.value);
    parallax.lumo(-nx * NEAR_DEPTH * 1.4 * sceneScale.value);
}

function startParallax(): void {
    stopParallax();

    if (reduced.value || !actorLayer.value || !lumoLayer.value) {
        return;
    }

    parallax = {
        actors: gsap.quickTo(actorLayer.value, 'x', {
            duration: 1.2,
            ease: 'power3.out',
        }),
        lumo: gsap.quickTo(lumoLayer.value, 'x', {
            duration: 1.4,
            ease: 'power3.out',
        }),
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });
}

function stopParallax(): void {
    window.removeEventListener('pointermove', onPointerMove);
    parallax = null;

    const layers = [actorLayer.value, lumoLayer.value].filter(
        (el): el is HTMLElement => el !== null,
    );
    gsap.killTweensOf(layers);
    gsap.set(layers, { x: 0 });
}

// ---------- gameBus ----------

const onRunning = (): void => {
    setLumoState('thinking', 8000);
};

const onResult = ({ result }: GameEvents['query:result']): void => {
    if (!result.ok) {
        setLumoState('surprised', 1200);

        return;
    }

    setLumoState('idle');
    void showCast(result.columns, result.rows);
};

const onAttempt = (response: GameEvents['attempt:result']): void => {
    const gen = generation;
    const react = (): void => {
        if (gen !== generation) {
            return;
        }

        if (response.correct) {
            celebrate();
        } else {
            confuse();
        }
    };
    const waitMs = settledAt - performance.now();

    if (waitMs > 0 && !reduced.value) {
        later(waitMs, react);
    } else {
        react();
    }
};

// ---------- lifecycle ----------

function preload(): void {
    const slugs = new Set<string>(['lumo', ...props.idleDragons]);
    props.lookup.forEach((row) => slugs.add(row.especie));
    slugs.forEach((slug) => {
        if (isSafeSlug(slug) && characterName(slug) !== slug) {
            preloadSvg(characterSrc(slug));
        }
    });
}

async function restartAmbient(): Promise<void> {
    anims.kill();
    clearTimers();
    lumoTravelling = false;
    await nextTick();
    startLumo();
    startParallax();

    if (!hasCast.value) {
        await showIdle();
    } else {
        relayout();
        actors.value.forEach((actor) => {
            const el = actorEls.get(actor.key);

            if (el) {
                gsap.set(el, { opacity: 1 });
            }
        });
    }

    anims.setPaused(paused.value);
}

onMounted(() => {
    measure();

    if (typeof ResizeObserver !== 'undefined' && root.value) {
        sizeObserver = new ResizeObserver(measure);
        sizeObserver.observe(root.value);
    }

    preload();
    gameBus.on('query:running', onRunning);
    gameBus.on('query:result', onResult);
    gameBus.on('attempt:result', onAttempt);

    // Wait for the first measurement before placing anyone.
    let started = false;
    const stop = watch(
        width,
        (value) => {
            if (value > 0 && !started) {
                started = true;
                void restartAmbient();
            }
        },
        { immediate: true },
    );

    if (started) {
        stop();
    } else {
        stopFirstLayout = stop;
    }
});

watch(paused, (value) => anims.setPaused(value));
watch(reduced, () => void restartAmbient());
watch([width, height], relayout);
watch(
    () => props.idleDragons.join(','),
    () => {
        if (!hasCast.value && width.value > 0) {
            anims.kill();
            void restartAmbient();
        }
    },
);
watch(
    () => props.lumo,
    async (on) => {
        if (on) {
            await nextTick();
            startLumo();
        }
    },
);

onBeforeUnmount(() => {
    sizeObserver?.disconnect();
    sizeObserver = null;
    generation += 1;
    stopFirstLayout?.();
    gameBus.off('query:running', onRunning);
    gameBus.off('query:result', onResult);
    gameBus.off('attempt:result', onAttempt);
    stopParallax();
    clearTimers();
    anims.kill();
    gsap.killTweensOf([...actorEls.values(), ...noteEls.values()]);
    [lumoEl.value, lumoSpin.value].forEach((el) => el && gsap.killTweensOf(el));
});

/** For pages that want to replay the reactions without a submission. */
defineExpose({ celebrate, confuse, showCast });
</script>

<template>
    <div
        ref="root"
        class="live-scene relative h-full min-h-[120px] w-full overflow-hidden select-none"
        role="img"
        :aria-label="ariaLabel"
    >
        <ZoneBackdrop ref="backdrop" :zone="zone" :paused="paused" />
        <Fireflies
            :paused="paused"
            :count="fireflyCount"
            :top="6"
            :bottom="72"
        />

        <!-- Mist drifts behind the dragons: they must read as characters. -->
        <MistLayer ref="mist" :paused="paused" :density="mistDensity" />

        <div
            ref="actorLayer"
            class="absolute inset-0"
            :class="{ 'live-scene__actors--rim': zone === 'niebla' }"
        >
            <div
                v-for="(note, i) in notes"
                :key="note.key"
                :ref="(el) => setNoteEl(note.key, el)"
                class="live-scene__note absolute top-0 left-0"
                :style="{
                    minWidth: `${noteSize}px`,
                    height: `${Math.round(noteSize * 0.78)}px`,
                    zIndex: 3 + (i % 2),
                }"
                aria-hidden="true"
            >
                <span class="live-scene__note-text">{{ note.label }}</span>
            </div>
            <div
                v-for="(actor, i) in actors"
                :key="actor.key"
                :ref="(el) => setActorEl(actor.key, el)"
                class="live-scene__actor absolute top-0 left-0"
                :style="{ zIndex: 5 + (i % 2) }"
                @click="revealName(actor)"
            >
                <DragonSprite
                    :ref="(el) => setSprite(actor.key, el)"
                    :slug="actor.slug"
                    :size="spriteSize"
                    :state="actor.state"
                    :name="
                        actor.role === 'cast' && actor.showName
                            ? actor.name
                            : undefined
                    "
                    :flip="actor.flip"
                    :flying="actor.flying"
                    :paused="paused"
                    label=""
                />
            </div>
        </div>

        <div
            v-if="lumo"
            ref="lumoLayer"
            class="pointer-events-none absolute inset-0 z-20"
        >
            <div ref="lumoEl" class="pointer-events-auto absolute top-0 left-0">
                <div ref="lumoSpin">
                    <DragonSprite
                        :ref="setLumoSprite"
                        slug="lumo"
                        :size="lumoSize"
                        :state="lumoState"
                        :flip="lumoFlip"
                        :flying="!reduced"
                        :paused="paused"
                        label=""
                    />
                </div>
            </div>
        </div>

        <div
            ref="fxLayer"
            class="pointer-events-none absolute inset-0 z-30"
            aria-hidden="true"
        />

        <span
            v-if="overflow > 0"
            class="live-scene__more absolute right-3 bottom-3 z-30"
            aria-hidden="true"
            >+{{ overflow }}</span
        >
    </div>
</template>

<style scoped>
.live-scene {
    background: var(--sky-2, #4b3f7a);
}

.live-scene__actor,
.live-scene__note {
    opacity: 0;
    will-change: transform, opacity;
}

.live-scene__note {
    display: grid;
    place-items: center;
    border: 2px solid var(--ink, #2b2540);
    border-radius: 4px;
    background:
        linear-gradient(
            transparent 62%,
            rgb(90 166 214 / 0.35) 62% 66%,
            transparent 66%
        ),
        var(--paper, #fbf4e4);
    box-shadow: 0 3px 0 rgb(43 37 64 / 0.35);
    color: var(--ink, #2b2540);
}

.live-scene__note {
    width: max-content;
    max-width: 110px;
    padding-inline: 6px;
}

.live-scene__note-text {
    max-width: 100%;
    overflow: hidden;
    font-family: 'JetBrains Mono', ui-monospace, monospace;
    font-size: 12.5px;
    font-weight: 600;
    line-height: 1.1;
    white-space: nowrap;
    text-overflow: ellipsis;
}

/* In the fog zone a soft lavender rim keeps dark dragons readable. */
.live-scene__actors--rim .live-scene__actor :deep(svg) {
    filter: drop-shadow(0 0 2px rgb(217 205 240 / 0.95))
        drop-shadow(0 0 6px rgb(217 205 240 / 0.45));
}

.live-scene__more {
    padding: 2px 10px;
    border: 2px solid var(--ink, #2b2540);
    border-radius: 999px;
    background: var(--lantern, #ffc65a);
    box-shadow: 0 3px 0 var(--ink, #2b2540);
    color: var(--ink, #2b2540);
    font-family: 'Fredoka', 'Nunito', system-ui, sans-serif;
    font-size: 15px;
    font-weight: 700;
    transform: rotate(-3deg);
}
</style>
