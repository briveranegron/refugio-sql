// Lightweight canvas particles with the CC0 Kenney sprites in public/particles
// (white 128 px PNGs). Each sprite is tinted once per colour into a cached
// offscreen canvas (draw the PNG, then fill with 'source-atop'), so a frame is
// only drawImage() calls. Simple physics: velocity, gravity, drag, spin, fade
// and scale. A global budget caps every field together; fields stop their
// requestAnimationFrame loop when empty or paused; nothing spawns with reduced
// motion.

import type { InjectionKey } from 'vue';
import type { DragonElement } from '../characters/catalog';

export type Texture =
    | 'star_01'
    | 'star_04'
    | 'star_06'
    | 'star_08'
    | 'spark_01'
    | 'spark_03'
    | 'spark_05'
    | 'magic_01'
    | 'magic_03'
    | 'magic_05'
    | 'light_01'
    | 'light_03'
    | 'smoke_01'
    | 'smoke_04'
    | 'smoke_07'
    | 'twirl_01'
    | 'twirl_02'
    | 'circle_02'
    | 'circle_05'
    | 'flare_01';

const TEXTURES: readonly Texture[] = [
    'star_01',
    'star_04',
    'star_06',
    'star_08',
    'spark_01',
    'spark_03',
    'spark_05',
    'magic_01',
    'magic_03',
    'magic_05',
    'light_01',
    'light_03',
    'smoke_01',
    'smoke_04',
    'smoke_07',
    'twirl_01',
    'twirl_02',
    'circle_02',
    'circle_05',
    'flare_01',
];

/** Every live particle of every field together. */
export const MAX_PARTICLES = 120;
/** Continuous emitters only spawn while the total is below this share. */
const EMITTER_SHARE = 0.6;
/** Tinted copies are drawn at this size (sprites are rarely bigger on screen). */
const TINT_SIZE = 64;
const MAX_DPR = 2;

export type Blend = 'normal' | 'add';

export type ParticleSpec = {
    texture: Texture;
    color: string;
    x: number;
    y: number;
    /** px per second. */
    vx?: number;
    vy?: number;
    /** px per second². */
    gravity?: number;
    /** Share of the velocity kept after one second (1 = no drag). */
    drag?: number;
    /** Radians. */
    rotation?: number;
    /** Radians per second. */
    spin?: number;
    /** Diameter in px at scale 1. */
    size: number;
    scaleFrom?: number;
    scaleTo?: number;
    /** Peak opacity. */
    alpha?: number;
    /** Seconds. */
    life: number;
    /** Share of the life spent fading in (0..1). */
    fadeIn?: number;
    /** Share of the life spent fading out at the end (0..1). */
    fadeOut?: number;
    blend?: Blend;
    /** Sideways sway amplitude in px per second and its frequency (Hz). */
    sway?: number;
    swayHz?: number;
};

type Particle = {
    tex: HTMLCanvasElement;
    x: number;
    y: number;
    vx: number;
    vy: number;
    gravity: number;
    drag: number;
    rot: number;
    spin: number;
    size: number;
    s0: number;
    s1: number;
    alpha: number;
    age: number;
    life: number;
    fadeIn: number;
    fadeOut: number;
    blend: GlobalCompositeOperation;
    sway: number;
    swayHz: number;
    phase: number;
};

export type Point = { x: number; y: number };

export type Emitter = {
    /** Particles per second. */
    rate: number;
    /** Where to spawn now (field coordinates), or null to skip. */
    at: () => Point | null;
    spawn: (field: ParticleField, x: number, y: number) => void;
};

// ---------- environment ----------

let motionQuery: MediaQueryList | null | undefined;

/** true when the OS asks for reduced motion: no particles at all then. */
export function particlesOff(): boolean {
    if (motionQuery === undefined) {
        motionQuery =
            typeof window !== 'undefined' &&
            typeof window.matchMedia === 'function'
                ? window.matchMedia('(prefers-reduced-motion: reduce)')
                : null;
    }

    return motionQuery?.matches ?? false;
}

const images = new Map<Texture, HTMLImageElement>();
const tints = new Map<string, HTMLCanvasElement>();
let liveTotal = 0;

function image(name: Texture): HTMLImageElement | null {
    if (typeof Image === 'undefined') {
        return null;
    }

    let img = images.get(name);

    if (!img) {
        img = new Image();
        img.decoding = 'async';
        img.src = `/particles/${name}.png`;
        images.set(name, img);
    }

    return img.complete && img.naturalWidth > 0 ? img : null;
}

/** Starts loading every sprite (≈ 200 KB, cached by the browser). */
export function preloadParticles(): void {
    if (!particlesOff()) {
        TEXTURES.forEach((name) => image(name));
    }
}

/** The white sprite recoloured, cached per texture and colour. */
function tinted(name: Texture, color: string): HTMLCanvasElement | null {
    const key = `${name}|${color}`;
    const cached = tints.get(key);

    if (cached) {
        return cached;
    }

    const img = image(name);

    if (!img) {
        return null;
    }

    const canvas = document.createElement('canvas');
    canvas.width = TINT_SIZE;
    canvas.height = TINT_SIZE;
    const g = canvas.getContext('2d');

    if (!g) {
        return null;
    }

    g.drawImage(img, 0, 0, TINT_SIZE, TINT_SIZE);
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = color;
    g.fillRect(0, 0, TINT_SIZE, TINT_SIZE);

    if (tints.size > 400) {
        tints.clear();
    }

    tints.set(key, canvas);

    return canvas;
}

const rand = (min: number, max: number): number =>
    min + Math.random() * (max - min);

function pick<T>(list: readonly T[]): T {
    return list[Math.floor(Math.random() * list.length)];
}

// ---------- the field ----------

/**
 * One canvas of particles. Coordinates are CSS px inside the canvas. The loop
 * runs only while something is alive (or an emitter is attached) and the
 * field is not paused.
 */
export class ParticleField {
    private readonly ctx: CanvasRenderingContext2D | null;
    private particles: Particle[] = [];
    private readonly emitters = new Map<Emitter, { acc: number }>();
    private raf = 0;
    private last = 0;
    private paused = false;
    private destroyed = false;
    private dpr = 1;
    width = 0;
    height = 0;
    /**
     * Additive blending glows over the dark sky of a scene but vanishes over
     * cream paper: fields drawn over the UI turn it off.
     */
    additive = true;

    constructor(private readonly canvas: HTMLCanvasElement) {
        this.ctx = canvas.getContext('2d');
        preloadParticles();
    }

    /** Size in CSS px (call on mount and on every resize). */
    resize(width: number, height: number): void {
        const dpr = Math.min(
            MAX_DPR,
            typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
        );
        this.dpr = dpr;
        this.width = width;
        this.height = height;
        this.canvas.width = Math.max(1, Math.round(width * dpr));
        this.canvas.height = Math.max(1, Math.round(height * dpr));
        this.draw();
    }

    get count(): number {
        return this.particles.length;
    }

    /** Adds one particle. false when off, paused, over budget or not loaded yet. */
    spawn(spec: ParticleSpec): boolean {
        if (
            this.destroyed ||
            this.paused ||
            !this.ctx ||
            liveTotal >= MAX_PARTICLES ||
            particlesOff()
        ) {
            return false;
        }

        const tex = tinted(spec.texture, spec.color);

        if (!tex) {
            return false;
        }

        this.particles.push({
            tex,
            x: spec.x,
            y: spec.y,
            vx: spec.vx ?? 0,
            vy: spec.vy ?? 0,
            gravity: spec.gravity ?? 0,
            drag: spec.drag ?? 1,
            rot: spec.rotation ?? Math.random() * Math.PI * 2,
            spin: spec.spin ?? 0,
            size: spec.size,
            s0: spec.scaleFrom ?? 1,
            s1: spec.scaleTo ?? spec.scaleFrom ?? 1,
            alpha: spec.alpha ?? 1,
            age: 0,
            life: Math.max(0.05, spec.life),
            fadeIn: spec.fadeIn ?? 0.12,
            fadeOut: spec.fadeOut ?? 0.45,
            blend:
                spec.blend === 'add' && this.additive
                    ? 'lighter'
                    : 'source-over',
            sway: spec.sway ?? 0,
            swayHz: spec.swayHz ?? 1,
            phase: Math.random() * Math.PI * 2,
        });
        liveTotal += 1;
        this.wake();

        return true;
    }

    /** Attaches a continuous emitter; returns its remover. */
    addEmitter(emitter: Emitter): () => void {
        this.emitters.set(emitter, { acc: Math.random() });
        this.wake();

        return () => {
            this.emitters.delete(emitter);
        };
    }

    setPaused(paused: boolean): void {
        if (paused === this.paused) {
            return;
        }

        this.paused = paused;

        if (paused) {
            this.stop();
        } else {
            this.wake();
        }
    }

    /** Removes every particle (emitters stay). */
    clear(): void {
        liveTotal = Math.max(0, liveTotal - this.particles.length);
        this.particles = [];
        this.draw();
    }

    destroy(): void {
        this.clear();
        this.emitters.clear();
        this.stop();
        this.destroyed = true;
    }

    private wake(): void {
        if (
            this.raf ||
            this.paused ||
            this.destroyed ||
            typeof window === 'undefined'
        ) {
            return;
        }

        this.last = performance.now();
        this.raf = window.requestAnimationFrame(this.frame);
    }

    private stop(): void {
        if (this.raf) {
            window.cancelAnimationFrame(this.raf);
            this.raf = 0;
        }
    }

    private readonly frame = (time: number): void => {
        this.raf = 0;

        if (this.destroyed || this.paused) {
            return;
        }

        // A long gap (tab in background) must not fast-forward everything.
        const dt = Math.min(0.05, Math.max(0, (time - this.last) / 1000));
        this.last = time;
        this.runEmitters(dt);
        this.step(dt);
        this.draw();

        if (this.particles.length > 0 || this.emitters.size > 0) {
            this.raf = window.requestAnimationFrame(this.frame);
        }
    };

    private runEmitters(dt: number): void {
        if (this.emitters.size === 0 || particlesOff()) {
            return;
        }

        const room = liveTotal < MAX_PARTICLES * EMITTER_SHARE;

        this.emitters.forEach((state, emitter) => {
            state.acc += emitter.rate * dt;

            // Never pile up a backlog while there is no room.
            if (!room) {
                state.acc = Math.min(state.acc, 1);

                return;
            }

            while (state.acc >= 1) {
                state.acc -= 1;
                const point = emitter.at();

                if (point) {
                    emitter.spawn(this, point.x, point.y);
                }
            }
        });
    }

    private step(dt: number): void {
        const list = this.particles;

        for (let i = list.length - 1; i >= 0; i--) {
            const p = list[i];
            p.age += dt;

            if (p.age >= p.life) {
                list[i] = list[list.length - 1];
                list.pop();
                liveTotal = Math.max(0, liveTotal - 1);
                continue;
            }

            if (p.drag < 1) {
                const keep = Math.pow(p.drag, dt);
                p.vx *= keep;
                p.vy *= keep;
            }

            p.vy += p.gravity * dt;
            p.x += p.vx * dt;
            p.y += p.vy * dt;

            if (p.sway !== 0) {
                p.x +=
                    Math.cos(p.phase + p.age * p.swayHz * Math.PI * 2) *
                    p.sway *
                    dt;
            }

            p.rot += p.spin * dt;
        }
    }

    private draw(): void {
        const g = this.ctx;

        if (!g) {
            return;
        }

        g.setTransform(1, 0, 0, 1, 0, 0);
        g.globalAlpha = 1;
        g.globalCompositeOperation = 'source-over';
        g.clearRect(0, 0, this.canvas.width, this.canvas.height);

        const dpr = this.dpr;

        for (const p of this.particles) {
            const t = p.age / p.life;
            let alpha = p.alpha;

            if (p.fadeIn > 0 && t < p.fadeIn) {
                alpha *= t / p.fadeIn;
            }

            if (p.fadeOut > 0 && t > 1 - p.fadeOut) {
                alpha *= (1 - t) / p.fadeOut;
            }

            if (alpha <= 0.004) {
                continue;
            }

            // Ease-out from s0 to s1.
            const eased = 1 - (1 - t) * (1 - t);
            const k = dpr * (p.s0 + (p.s1 - p.s0) * eased);
            const cos = Math.cos(p.rot) * k;
            const sin = Math.sin(p.rot) * k;
            const half = p.size / 2;

            g.setTransform(cos, sin, -sin, cos, p.x * dpr, p.y * dpr);
            g.globalAlpha = alpha;
            g.globalCompositeOperation = p.blend;
            g.drawImage(p.tex, -half, -half, p.size, p.size);
        }

        g.setTransform(1, 0, 0, 1, 0, 0);
        g.globalAlpha = 1;
        g.globalCompositeOperation = 'source-over';
    }
}

// ---------- hosts: where a sprite's effects are drawn ----------

/**
 * A field plus the conversion from viewport (client) coordinates. LiveScene
 * provides one (clipped to the scene, paused off-screen); everything else
 * falls back to the shared full-viewport overlay.
 */
export type ParticleHost = {
    field: () => ParticleField | null;
    toLocal: (clientX: number, clientY: number) => Point;
    /** true inside a scene: ambient effects (dust, element emitters) allowed. */
    scene: boolean;
};

export const PARTICLE_HOST: InjectionKey<ParticleHost> = Symbol('particleHost');

let overlay: ParticleField | null = null;
let overlayCanvas: HTMLCanvasElement | null = null;
let overlayListening = false;

function fitOverlay(): void {
    if (overlay) {
        overlay.resize(window.innerWidth, window.innerHeight);
    }
}

/** Shared fixed canvas over the viewport for one-off effects anywhere. */
export function overlayField(): ParticleField | null {
    if (typeof document === 'undefined' || particlesOff()) {
        return null;
    }

    if (!overlay || !overlayCanvas?.isConnected) {
        overlayCanvas = document.createElement('canvas');
        overlayCanvas.setAttribute('aria-hidden', 'true');
        overlayCanvas.style.cssText =
            'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:70;';
        document.body.appendChild(overlayCanvas);
        overlay?.destroy();
        overlay = new ParticleField(overlayCanvas);
        overlay.additive = false;
        fitOverlay();

        if (!overlayListening) {
            overlayListening = true;
            window.addEventListener('resize', fitOverlay, { passive: true });
            document.addEventListener('visibilitychange', () =>
                overlay?.setPaused(document.hidden),
            );
        }
    }

    return overlay;
}

export const overlayHost: ParticleHost = {
    field: overlayField,
    toLocal: (clientX, clientY) => ({ x: clientX, y: clientY }),
    scene: false,
};

// ---------- looks per element ----------

type Motion = 'rise' | 'bubble' | 'twinkle' | 'drift' | 'zap' | 'fall';

export type ElementFx = {
    textures: readonly Texture[];
    colors: readonly string[];
    /** Main colour of the celebration stars. */
    star: string;
    blend: Blend;
    motion: Motion;
};

/** Palettes from docs/GUIA_ESTILO_ARTE.md §6. */
export const ELEMENT_FX: Record<DragonElement, ElementFx> = {
    // Embers: warm soft dots that rise and flicker.
    fuego: {
        textures: ['circle_05', 'circle_05', 'flare_01', 'star_01'],
        colors: ['#ffc94a', '#ff9a2e', '#fff4b0', '#ff7d4a'],
        star: '#ffb04a',
        blend: 'add',
        motion: 'rise',
    },
    // Bubbles: rings that wobble up.
    agua: {
        textures: ['circle_02', 'circle_02', 'circle_05'],
        colors: ['#e9fcff', '#cff6ff', '#7fd3f5'],
        star: '#5fe3ff',
        blend: 'normal',
        motion: 'bubble',
    },
    planta: {
        textures: ['twirl_01', 'twirl_02'],
        colors: ['#9be26a', '#5fb04e', '#c8f08a'],
        star: '#8fdc5a',
        blend: 'normal',
        motion: 'drift',
    },
    // Little yellow sparks (lightning bolts) that jump around.
    tormenta: {
        textures: ['spark_03', 'spark_01', 'star_04'],
        colors: ['#ffe45c', '#fff6b0'],
        star: '#ffe45c',
        blend: 'add',
        motion: 'zap',
    },
    // Violet glints of the crystals.
    roca: {
        textures: ['star_08', 'star_01', 'magic_05'],
        colors: ['#c9a0ff', '#a070f0', '#f0e0ff'],
        star: '#b68cff',
        blend: 'add',
        motion: 'twinkle',
    },
    // Blue glints that drift down like snow.
    hielo: {
        textures: ['star_04', 'star_08', 'star_06'],
        colors: ['#c8f2ff', '#9ae8ff', '#ffffff'],
        star: '#9ae8ff',
        blend: 'add',
        motion: 'fall',
    },
    // Tiny stars of the night sky.
    sombra: {
        textures: ['magic_05', 'magic_03', 'star_06'],
        colors: ['#f0d8ff', '#d08cff', '#fff3c4'],
        star: '#d08cff',
        blend: 'add',
        motion: 'twinkle',
    },
    // Mint seeds on the breeze.
    viento: {
        textures: ['twirl_01', 'twirl_02'],
        colors: ['#a8e8d8', '#ffffff', '#7ff0d0'],
        star: '#7ff0d0',
        blend: 'normal',
        motion: 'drift',
    },
    // Lumo: lantern glow.
    guia: {
        textures: ['magic_05', 'circle_05'],
        colors: ['#ffd86a', '#fff3a0', '#ffc65a'],
        star: '#ffc65a',
        blend: 'add',
        motion: 'twinkle',
    },
};

const DEFAULT_FX = ELEMENT_FX.guia;

export function elementFx(
    element: DragonElement | null | undefined,
): ElementFx {
    return (element && ELEMENT_FX[element]) || DEFAULT_FX;
}

/** One ambient particle of the element around (x, y); `scale` ≈ sprite size / 100. */
export function elementParticle(
    field: ParticleField,
    x: number,
    y: number,
    element: DragonElement | null,
    scale = 1,
): void {
    const fx = elementFx(element);
    const base = {
        texture: pick(fx.textures),
        color: pick(fx.colors),
        blend: fx.blend,
    };

    switch (fx.motion) {
        case 'rise':
            field.spawn({
                ...base,
                x: x + rand(-18, 18) * scale,
                y: y + rand(-6, 6) * scale,
                vx: rand(-10, 10) * scale,
                vy: rand(-55, -30) * scale,
                drag: 0.6,
                size: rand(7, 12) * scale,
                scaleFrom: 1,
                scaleTo: 0.3,
                sway: 22 * scale,
                swayHz: rand(1.2, 2),
                life: rand(0.8, 1.3),
            });
            break;
        case 'bubble':
            field.spawn({
                ...base,
                x: x + rand(-20, 20) * scale,
                y: y + rand(-4, 10) * scale,
                vy: rand(-40, -22) * scale,
                size: rand(8, 15) * scale,
                scaleFrom: 0.5,
                scaleTo: 1.1,
                alpha: 0.85,
                sway: 18 * scale,
                swayHz: rand(0.8, 1.4),
                life: rand(1.1, 1.6),
                fadeOut: 0.2,
            });
            break;
        case 'zap':
            field.spawn({
                ...base,
                x: x + rand(-30, 30) * scale,
                y: y + rand(-26, 6) * scale,
                rotation: rand(-0.6, 0.6),
                size: rand(12, 20) * scale,
                scaleFrom: 1.2,
                scaleTo: 0.8,
                life: rand(0.18, 0.32),
                fadeIn: 0.05,
                fadeOut: 0.5,
            });
            break;
        case 'drift':
            field.spawn({
                ...base,
                x: x + rand(-22, 22) * scale,
                y: y + rand(-14, 4) * scale,
                vx: rand(12, 34) * scale * (Math.random() < 0.5 ? -1 : 1),
                vy: rand(-26, -10) * scale,
                spin: rand(-3, 3),
                size: rand(9, 15) * scale,
                scaleFrom: 0.6,
                scaleTo: 1,
                alpha: 0.9,
                sway: 14 * scale,
                life: rand(1.1, 1.6),
            });
            break;
        case 'fall':
            field.spawn({
                ...base,
                x: x + rand(-30, 30) * scale,
                y: y + rand(-40, -16) * scale,
                vx: rand(-6, 6) * scale,
                vy: rand(8, 20) * scale,
                spin: rand(-1.5, 1.5),
                size: rand(8, 14) * scale,
                scaleFrom: 0.4,
                scaleTo: 1,
                sway: 10 * scale,
                life: rand(1, 1.5),
            });
            break;
        default:
            // twinkle: appears, glows and goes out in place.
            field.spawn({
                ...base,
                x: x + rand(-32, 32) * scale,
                y: y + rand(-40, 0) * scale,
                vy: rand(-8, -2) * scale,
                spin: rand(-1, 1),
                size: rand(9, 15) * scale,
                scaleFrom: 0.2,
                scaleTo: 1,
                life: rand(0.6, 1),
                fadeIn: 0.3,
                fadeOut: 0.5,
            });
    }
}

/** A continuous emitter of the element's ambient particles. */
export function elementEmitter(
    element: DragonElement | null,
    at: () => Point | null,
    scale: () => number,
    rate = 6,
): Emitter {
    return {
        rate,
        at,
        spawn: (field, x, y) => elementParticle(field, x, y, element, scale()),
    };
}

// ---------- one-shot effects ----------

/** Stars and glints of the element's colour bursting up from (x, y). */
export function celebrateBurst(
    field: ParticleField,
    x: number,
    y: number,
    element: DragonElement | null,
    scale = 1,
): void {
    const fx = elementFx(element);

    field.spawn({
        texture: 'magic_05',
        color: fx.star,
        x,
        y,
        size: 90 * scale,
        scaleFrom: 0.4,
        scaleTo: 1.2,
        alpha: 0.55,
        life: 0.5,
        fadeIn: 0.15,
        blend: 'add',
    });

    for (let i = 0; i < 7; i++) {
        const angle = -Math.PI / 2 + rand(-1.15, 1.15);
        const speed = rand(130, 240) * scale;
        field.spawn({
            texture: pick(['star_01', 'star_06', 'star_04'] as const),
            color: i % 3 === 2 ? '#fff6d8' : fx.star,
            x,
            y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            gravity: 320 * scale,
            drag: 0.4,
            spin: rand(-4, 4),
            size: rand(18, 28) * scale,
            scaleFrom: 0.3,
            scaleTo: 1,
            life: rand(0.9, 1.3),
            fadeIn: 0.08,
            blend: 'add',
        });
    }

    for (let i = 0; i < 5; i++) {
        const angle = (i / 5) * Math.PI * 2 + rand(-0.3, 0.3);
        const speed = rand(160, 260) * scale;
        field.spawn({
            texture: pick(fx.textures),
            color: pick(fx.colors),
            x,
            y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            drag: 0.05,
            size: rand(12, 18) * scale,
            scaleFrom: 1,
            scaleTo: 0.4,
            life: rand(0.45, 0.7),
            fadeIn: 0.05,
            blend: fx.blend,
        });
    }
}

/** Small puff of dust under the feet after a landing. */
export function landingDust(
    field: ParticleField,
    x: number,
    y: number,
    width: number,
): void {
    const count = width > 70 ? 5 : 3;

    for (let i = 0; i < count; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        field.spawn({
            texture: pick(['smoke_04', 'smoke_07', 'smoke_01'] as const),
            color: '#efe8fb',
            x: x + side * rand(0.05, 0.28) * width,
            y: y + rand(-3, 2),
            vx: side * rand(25, 60) * (width / 100),
            vy: rand(-22, -8),
            drag: 0.15,
            spin: rand(-1, 1),
            size: rand(0.26, 0.4) * width,
            scaleFrom: 0.45,
            scaleTo: 1.15,
            alpha: 0.5,
            life: rand(0.5, 0.75),
            fadeIn: 0.1,
            fadeOut: 0.6,
        });
    }
}

/** One soft glow left behind while flying. */
export function trailParticle(
    field: ParticleField,
    x: number,
    y: number,
    element: DragonElement | null,
    scale = 1,
): void {
    const fx = elementFx(element);
    field.spawn({
        texture: Math.random() < 0.7 ? 'magic_05' : 'circle_05',
        color: pick(fx.colors),
        x: x + rand(-6, 6) * scale,
        y: y + rand(-4, 4) * scale,
        vx: rand(-8, 8),
        vy: rand(6, 20),
        size: rand(9, 15) * scale,
        scaleFrom: 1,
        scaleTo: 0.25,
        alpha: 0.6,
        life: rand(0.55, 0.85),
        fadeIn: 0.05,
        blend: 'add',
    });
}

/** Egg bits flying off, a warm glow, a ring and a flare. */
export function hatchBurst(
    field: ParticleField,
    x: number,
    y: number,
    size: number,
    shell = '#fff2d2',
): void {
    const scale = size / 160;

    field.spawn({
        texture: 'circle_05',
        color: '#fff3a0',
        x,
        y,
        size: size * 1.5,
        scaleFrom: 0.3,
        scaleTo: 1.1,
        alpha: 0.7,
        life: 0.8,
        fadeIn: 0.12,
        fadeOut: 0.7,
        blend: 'add',
    });
    field.spawn({
        texture: 'light_03',
        color: '#ffe08a',
        x,
        y,
        size: size * 1.2,
        scaleFrom: 0.2,
        scaleTo: 1.3,
        alpha: 0.75,
        life: 0.6,
        fadeIn: 0.05,
        blend: 'add',
    });
    field.spawn({
        texture: 'flare_01',
        color: '#ffffff',
        x,
        y,
        rotation: 0,
        spin: 1.2,
        size: size * 2.4,
        scaleFrom: 0.5,
        scaleTo: 1.2,
        alpha: 0.9,
        life: 0.7,
        fadeIn: 0.1,
        blend: 'add',
    });

    for (let i = 0; i < 10; i++) {
        const angle = -Math.PI / 2 + rand(-1.4, 1.4);
        const speed = rand(150, 280) * scale;
        field.spawn({
            texture: Math.random() < 0.5 ? 'circle_05' : 'smoke_07',
            color: i % 3 === 0 ? '#f0b76f' : shell,
            x: x + rand(-10, 10) * scale,
            y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            gravity: 620 * scale,
            spin: rand(-8, 8),
            size: rand(10, 16) * scale,
            scaleFrom: 1,
            scaleTo: 0.7,
            life: rand(0.6, 0.9),
            fadeIn: 0.02,
            fadeOut: 0.3,
        });
    }

    for (let i = 0; i < 6; i++) {
        const angle = (i / 6) * Math.PI * 2;
        field.spawn({
            texture: 'star_06',
            color: '#fff6c8',
            x,
            y,
            vx: Math.cos(angle) * 140 * scale,
            vy: Math.sin(angle) * 140 * scale,
            drag: 0.08,
            spin: rand(-3, 3),
            size: rand(16, 24) * scale,
            scaleFrom: 0.3,
            scaleTo: 1,
            life: rand(0.6, 0.9),
            blend: 'add',
        });
    }
}

/** A lilac fog puff rolling over the ground (wrong answer). */
export function mistPuff(
    field: ParticleField,
    x: number,
    y: number,
    width: number,
): void {
    const count = width > 600 ? 9 : 6;

    for (let i = 0; i < count; i++) {
        const t = count > 1 ? i / (count - 1) : 0.5;
        field.spawn({
            texture: pick(['smoke_01', 'smoke_04', 'smoke_07'] as const),
            color: '#d9cdf0',
            x: x - width / 2 + t * width + rand(-20, 20),
            y: y + rand(-20, 10),
            vx: rand(30, 70) * (Math.random() < 0.3 ? -1 : 1),
            vy: rand(-14, -4),
            drag: 0.5,
            spin: rand(-0.6, 0.6),
            size: rand(90, 140) * Math.min(1, width / 600 + 0.4),
            scaleFrom: 0.5,
            scaleTo: 1.3,
            alpha: 0.55,
            life: rand(1.3, 1.9),
            fadeIn: 0.2,
            fadeOut: 0.55,
        });
    }
}

/** An elemental sneeze from the mouth, towards `dir` (-1 left, 1 right). */
export function sneezeBurst(
    field: ParticleField,
    x: number,
    y: number,
    element: DragonElement | null,
    dir: number,
    scale = 1,
): void {
    const fx = elementFx(element);

    for (let i = 0; i < 8; i++) {
        const angle = (dir < 0 ? Math.PI : 0) + rand(-0.55, 0.45);
        const speed = rand(70, 150) * scale;
        field.spawn({
            texture: pick(fx.textures),
            color: pick(fx.colors),
            x,
            y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - 10,
            drag: 0.12,
            gravity: fx.motion === 'fall' ? 40 : -10,
            spin: rand(-4, 4),
            size: rand(8, 14) * scale,
            scaleFrom: 0.5,
            scaleTo: 1,
            life: rand(0.5, 0.8),
            fadeIn: 0.05,
            blend: fx.blend,
        });
    }

    field.spawn({
        texture: 'smoke_07',
        color: '#ffffff',
        x: x + dir * 8 * scale,
        y,
        vx: dir * 40 * scale,
        size: 30 * scale,
        scaleFrom: 0.4,
        scaleTo: 1.2,
        alpha: 0.45,
        life: 0.5,
    });
}

/** A couple of glints around the head (a giggle after a click). */
export function giggleSparkle(
    field: ParticleField,
    x: number,
    y: number,
    scale = 1,
): void {
    for (let i = 0; i < 4; i++) {
        const angle = -Math.PI / 2 + (i - 1.5) * 0.7 + rand(-0.2, 0.2);
        field.spawn({
            texture: i % 2 ? 'star_06' : 'star_01',
            color: i % 2 ? '#fff3a0' : '#ffc65a',
            x: x + Math.cos(angle) * 18 * scale,
            y: y + Math.sin(angle) * 14 * scale,
            vx: Math.cos(angle) * 60 * scale,
            vy: Math.sin(angle) * 60 * scale,
            drag: 0.1,
            spin: rand(-3, 3),
            size: rand(14, 22) * scale,
            scaleFrom: 0.2,
            scaleTo: 1,
            life: rand(0.5, 0.7),
            fadeIn: 0.15,
            blend: 'add',
        });
    }
}
