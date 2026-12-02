// Sound effects: short CC0 samples (Kenney, public/audio/*.ogg|mp3) played with
// WebAudio from lazily decoded buffers. The old WebAudio synthesiser stays as the
// fallback for any file that cannot be fetched or decoded (and for very old
// browsers without AudioContext an HTMLAudioElement pool is used instead).
//
// play('chime') anywhere; useSound() gives the shared on/off switch that the top
// bar shows. The preference is kept in localStorage (best effort).

import { ref } from 'vue';
import type { Ref } from 'vue';

export type SfxName =
    | 'pop'
    | 'chime'
    | 'bonk'
    | 'click'
    | 'whoosh'
    | 'sparkle'
    | 'hatch'
    | 'select'
    | 'error'
    | 'fanfare'
    | 'discover'
    | 'hop'
    | 'hop2'
    | 'confirm'
    | 'hint'
    | 'open'
    | 'close'
    | 'tick';

export type PlayOptions = {
    /** Multiplies the sound's own volume (0..1.5). */
    volume?: number;
    /** Playback rate (pitch): 1 = as recorded. */
    rate?: number;
};

type SoundSpec = {
    /** Gain of this sample (balanced by ear-less measurement: attack RMS). */
    volume: number;
    /** Minimum ms between two plays of this sound (debounce). */
    gap: number;
    /** Simultaneous voices of this sound. */
    voices: number;
    /** Random pitch variation ± (0.05 = ±5 %), so repeats never sound robotic. */
    vary: number;
};

/**
 * Volumes balanced from the files' measured loudness (first 150 ms, mean dB):
 * loud ones (confirm -8.8, hint -9.7, discover -10.1) sit low, quiet ones
 * (whoosh -26, tick -22, hop -20) higher. All within a conservative 0.35–0.6.
 */
const SOUNDS: Record<SfxName, SoundSpec> = {
    click: { volume: 0.35, gap: 40, voices: 2, vary: 0.04 },
    select: { volume: 0.35, gap: 40, voices: 2, vary: 0.04 },
    tick: { volume: 0.5, gap: 35, voices: 3, vary: 0.06 },
    pop: { volume: 0.45, gap: 70, voices: 3, vary: 0.06 },
    whoosh: { volume: 0.6, gap: 120, voices: 2, vary: 0.04 },
    open: { volume: 0.4, gap: 90, voices: 1, vary: 0.03 },
    close: { volume: 0.4, gap: 90, voices: 1, vary: 0.03 },
    bonk: { volume: 0.35, gap: 200, voices: 1, vary: 0.02 },
    error: { volume: 0.35, gap: 250, voices: 1, vary: 0 },
    confirm: { volume: 0.35, gap: 250, voices: 1, vary: 0 },
    chime: { volume: 0.42, gap: 250, voices: 1, vary: 0 },
    hint: { volume: 0.35, gap: 200, voices: 1, vary: 0 },
    sparkle: { volume: 0.45, gap: 90, voices: 2, vary: 0.05 },
    discover: { volume: 0.4, gap: 600, voices: 1, vary: 0 },
    fanfare: { volume: 0.45, gap: 800, voices: 1, vary: 0 },
    hatch: { volume: 0.5, gap: 150, voices: 2, vary: 0.04 },
    hop: { volume: 0.45, gap: 90, voices: 2, vary: 0.07 },
    hop2: { volume: 0.45, gap: 90, voices: 2, vary: 0.07 },
};

const NAMES = Object.keys(SOUNDS) as SfxName[];
const STORAGE_KEY = 'refugio-sql:sound';
/** Synth fallback level (as the v2 synthesiser). */
const SYNTH_VOLUME = 0.55;
/** Every sample voice at once, all sounds together. */
const MAX_VOICES = 10;
/** A play() that arrives before its buffer waits this long, then is dropped. */
const LATE_MS = 260;

function readPreference(): boolean {
    try {
        return window.localStorage.getItem(STORAGE_KEY) !== 'off';
    } catch {
        return true;
    }
}

function writePreference(on: boolean): void {
    try {
        window.localStorage.setItem(STORAGE_KEY, on ? 'on' : 'off');
    } catch {
        // Private mode or blocked storage: the switch still works this session.
    }
}

const enabled = ref<boolean>(
    typeof window === 'undefined' ? false : readPreference(),
);

// ---------- WebAudio context ----------

let context: AudioContext | null = null;
let master: GainNode | null = null;
let synthBus: GainNode | null = null;
let noiseBuffer: AudioBuffer | null = null;
let noContext = false;
/** The page got a click, tap or key: browsers now let audio start. */
let gestured = false;

/**
 * Whether the user has interacted with the page. Before that, browsers
 * refuse to start an AudioContext (and warn in the console), so no sound is
 * even tried: the first gesture creates and resumes the context.
 */
function gestureSeen(): boolean {
    if (!gestured && typeof navigator !== 'undefined') {
        const activation = (
            navigator as Navigator & {
                userActivation?: { hasBeenActive: boolean };
            }
        ).userActivation;

        gestured = activation?.hasBeenActive === true;
    }

    return gestured;
}

function audioContext(): AudioContext | null {
    if (typeof window === 'undefined' || noContext || !gestureSeen()) {
        return null;
    }

    if (!context) {
        const Ctor =
            window.AudioContext ??
            (window as unknown as { webkitAudioContext?: typeof AudioContext })
                .webkitAudioContext;

        if (!Ctor) {
            noContext = true;

            return null;
        }

        try {
            context = new Ctor();
        } catch {
            noContext = true;

            return null;
        }

        master = context.createGain();
        master.gain.value = 1;
        master.connect(context.destination);

        // The synth fallback goes through a gentle low-pass (round, never shrill).
        synthBus = context.createGain();
        synthBus.gain.value = SYNTH_VOLUME;
        const soften = context.createBiquadFilter();
        soften.type = 'lowpass';
        soften.frequency.value = 7000;
        synthBus.connect(soften).connect(master);
    }

    if (context.state === 'suspended') {
        void context.resume().catch(() => undefined);
    }

    return context;
}

// ---------- sample files ----------

type Slot =
    | { status: 'loading'; promise: Promise<void> }
    | { status: 'ready'; buffer: AudioBuffer }
    | { status: 'failed' };

const slots = new Map<SfxName, Slot>();
let extension: 'ogg' | 'mp3' | null = null;

function preferredExtension(): 'ogg' | 'mp3' {
    if (extension) {
        return extension;
    }

    let ogg = '';

    try {
        ogg = document
            .createElement('audio')
            .canPlayType('audio/ogg; codecs="vorbis"');
    } catch {
        ogg = '';
    }

    extension = ogg === 'probably' || ogg === 'maybe' ? 'ogg' : 'mp3';

    return extension;
}

function decode(ctx: AudioContext, data: ArrayBuffer): Promise<AudioBuffer> {
    // Old Safari only has the callback form; newer browsers return a promise too.
    return new Promise((resolve, reject) => {
        const result = ctx.decodeAudioData(data, resolve, reject) as
            | Promise<AudioBuffer>
            | undefined;
        result?.catch?.(reject);
    });
}

async function fetchBuffer(
    ctx: AudioContext,
    name: SfxName,
    ext: 'ogg' | 'mp3',
): Promise<AudioBuffer> {
    const response = await fetch(`/audio/${name}.${ext}`);

    if (!response.ok) {
        throw new Error(`audio ${name}.${ext}: ${response.status}`);
    }

    return decode(ctx, await response.arrayBuffer());
}

function load(name: SfxName): Slot {
    const current = slots.get(name);

    if (current) {
        return current;
    }

    const ctx = audioContext();

    if (!ctx) {
        const failed: Slot = { status: 'failed' };
        slots.set(name, failed);

        return failed;
    }

    const first = preferredExtension();
    const promise = fetchBuffer(ctx, name, first)
        .catch(() => fetchBuffer(ctx, name, first === 'ogg' ? 'mp3' : 'ogg'))
        .then((buffer) => {
            slots.set(name, { status: 'ready', buffer });
        })
        .catch(() => {
            slots.set(name, { status: 'failed' });
        });
    const slot: Slot = { status: 'loading', promise };
    slots.set(name, slot);

    return slot;
}

/**
 * Starts fetching every sample (≈ 100 KB in all). Called on the first user
 * gesture, so the AudioContext is allowed to start; safe to call again.
 */
export function preloadSfx(): void {
    if (!enabled.value || !audioContext()) {
        return;
    }

    NAMES.forEach((name) => load(name));
}

// ---------- voices, limits ----------

const lastPlayed = new Map<SfxName, number>();
const activeVoices = new Map<SfxName, number>();
let totalVoices = 0;

function now(): number {
    return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

function debounced(name: SfxName): boolean {
    const t = now();
    const last = lastPlayed.get(name) ?? -Infinity;

    if (t - last < SOUNDS[name].gap) {
        return true;
    }

    lastPlayed.set(name, t);

    return false;
}

function rateFor(name: SfxName, options: PlayOptions): number {
    const vary = SOUNDS[name].vary;
    const jitter = vary > 0 ? 1 + (Math.random() * 2 - 1) * vary : 1;

    return Math.min(4, Math.max(0.25, (options.rate ?? 1) * jitter));
}

function gainFor(name: SfxName, options: PlayOptions): number {
    return (
        SOUNDS[name].volume * Math.min(1.5, Math.max(0, options.volume ?? 1))
    );
}

function playBuffer(
    ctx: AudioContext,
    name: SfxName,
    buffer: AudioBuffer,
    options: PlayOptions,
): void {
    const voices = activeVoices.get(name) ?? 0;

    if (voices >= SOUNDS[name].voices || totalVoices >= MAX_VOICES || !master) {
        return;
    }

    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    source.buffer = buffer;
    source.playbackRate.value = rateFor(name, options);
    gain.gain.value = gainFor(name, options);
    source.connect(gain).connect(master);

    activeVoices.set(name, voices + 1);
    totalVoices += 1;
    source.onended = () => {
        activeVoices.set(name, Math.max(0, (activeVoices.get(name) ?? 1) - 1));
        totalVoices = Math.max(0, totalVoices - 1);
        source.disconnect();
        gain.disconnect();
    };
    source.start();
}

// ---------- HTMLAudioElement pool (no WebAudio at all) ----------

const pools = new Map<SfxName, HTMLAudioElement[]>();

function playElement(name: SfxName, options: PlayOptions): void {
    let pool = pools.get(name);

    if (!pool) {
        pool = [];
        pools.set(name, pool);
    }

    let el = pool.find((audio) => audio.paused || audio.ended);

    if (!el && pool.length < SOUNDS[name].voices) {
        el = new Audio(`/audio/${name}.${preferredExtension()}`);
        el.preload = 'auto';
        pool.push(el);
    }

    if (!el) {
        return;
    }

    try {
        el.currentTime = 0;
        el.volume = Math.min(1, gainFor(name, options));
        void el.play().catch(() => undefined);
    } catch {
        // Autoplay blocked or media error: sound is decoration.
    }
}

// ---------- synthesiser (fallback) ----------

function noise(ctx: AudioContext): AudioBuffer {
    if (!noiseBuffer || noiseBuffer.sampleRate !== ctx.sampleRate) {
        const length = Math.floor(ctx.sampleRate * 0.6);
        noiseBuffer = ctx.createBuffer(1, length, ctx.sampleRate);
        const data = noiseBuffer.getChannelData(0);

        for (let i = 0; i < length; i++) {
            data[i] = Math.random() * 2 - 1;
        }
    }

    return noiseBuffer;
}

type ToneOptions = {
    type?: OscillatorType;
    from: number;
    to?: number;
    start?: number; // seconds after now
    attack?: number;
    decay: number;
    volume: number;
    sweep?: number; // seconds for the from→to glide (default: decay)
};

function tone(ctx: AudioContext, out: AudioNode, o: ToneOptions): void {
    const t0 = ctx.currentTime + (o.start ?? 0);
    const attack = o.attack ?? 0.005;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = o.type ?? 'sine';
    osc.frequency.setValueAtTime(o.from, t0);

    if (o.to !== undefined) {
        osc.frequency.exponentialRampToValueAtTime(
            o.to,
            t0 + (o.sweep ?? o.decay),
        );
    }

    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(o.volume, t0 + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + attack + o.decay);

    osc.connect(gain).connect(out);
    osc.start(t0);
    osc.stop(t0 + attack + o.decay + 0.05);
}

type NoiseOptions = {
    start?: number;
    duration: number;
    volume: number;
    filter: BiquadFilterType;
    from: number;
    to?: number;
    q?: number;
    attack?: number;
};

function hiss(ctx: AudioContext, out: AudioNode, o: NoiseOptions): void {
    const t0 = ctx.currentTime + (o.start ?? 0);
    const attack = o.attack ?? 0.01;
    const src = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    src.buffer = noise(ctx);
    filter.type = o.filter;
    filter.Q.value = o.q ?? 1;
    filter.frequency.setValueAtTime(o.from, t0);

    if (o.to !== undefined) {
        filter.frequency.exponentialRampToValueAtTime(o.to, t0 + o.duration);
    }

    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(o.volume, t0 + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + o.duration);

    src.connect(filter).connect(gain).connect(out);
    src.start(t0);
    src.stop(t0 + o.duration + 0.05);
}

type Recipe = (ctx: AudioContext, out: AudioNode) => void;

const pop: Recipe = (ctx, out) => {
    tone(ctx, out, { from: 380, to: 920, decay: 0.09, volume: 0.32 });
    tone(ctx, out, {
        type: 'triangle',
        from: 760,
        to: 1500,
        decay: 0.05,
        volume: 0.06,
    });
};

const click: Recipe = (ctx, out) => {
    tone(ctx, out, {
        type: 'triangle',
        from: 1250,
        to: 700,
        decay: 0.035,
        volume: 0.16,
        attack: 0.002,
    });
};

const chime: Recipe = (ctx, out) => {
    const notes = [659.25, 830.61, 987.77, 1318.51]; // E5 G#5 B5 E6

    notes.forEach((freq, i) => {
        const start = i * 0.075;
        const last = i === notes.length - 1;
        tone(ctx, out, {
            from: freq,
            start,
            decay: last ? 0.9 : 0.45,
            volume: 0.2,
        });
        tone(ctx, out, {
            type: 'triangle',
            from: freq * 2,
            start,
            decay: last ? 0.5 : 0.2,
            volume: 0.04,
        });
    });
};

const bonk: Recipe = (ctx, out) => {
    tone(ctx, out, { from: 260, to: 170, decay: 0.16, volume: 0.3 });
    tone(ctx, out, {
        from: 210,
        to: 140,
        start: 0.13,
        decay: 0.22,
        volume: 0.24,
    });
    hiss(ctx, out, {
        duration: 0.08,
        volume: 0.05,
        filter: 'lowpass',
        from: 600,
    });
};

const whoosh: Recipe = (ctx, out) => {
    hiss(ctx, out, {
        duration: 0.42,
        volume: 0.22,
        filter: 'bandpass',
        from: 380,
        to: 2400,
        q: 0.9,
        attack: 0.12,
    });
};

const sparkle: Recipe = (ctx, out) => {
    const notes = [1567.98, 1760, 2093, 2349.32, 2637.02, 3135.96];

    notes.forEach((freq, i) => {
        tone(ctx, out, {
            from: freq,
            start: i * 0.055 + (i % 2 ? 0.012 : 0),
            decay: 0.32,
            volume: 0.09,
        });
    });
    tone(ctx, out, {
        type: 'triangle',
        from: 1046.5,
        to: 2093,
        decay: 0.5,
        volume: 0.05,
        sweep: 0.3,
    });
};

const hatch: Recipe = (ctx, out) => {
    hiss(ctx, out, {
        duration: 0.05,
        volume: 0.28,
        filter: 'highpass',
        from: 2200,
        attack: 0.002,
    });
    hiss(ctx, out, {
        start: 0.12,
        duration: 0.06,
        volume: 0.3,
        filter: 'highpass',
        from: 1800,
        attack: 0.002,
    });
    tone(ctx, out, {
        from: 520,
        to: 1040,
        start: 0.26,
        decay: 0.14,
        volume: 0.24,
    });
    tone(ctx, out, {
        from: 780,
        to: 1560,
        start: 0.4,
        decay: 0.2,
        volume: 0.2,
    });
};

const hop: Recipe = (ctx, out) => {
    tone(ctx, out, { from: 180, to: 360, decay: 0.08, volume: 0.28 });
    hiss(ctx, out, {
        duration: 0.05,
        volume: 0.05,
        filter: 'lowpass',
        from: 500,
    });
};

const recipes: Record<SfxName, Recipe> = {
    pop,
    click,
    select: click,
    tick: (ctx, out) =>
        tone(ctx, out, {
            type: 'triangle',
            from: 1800,
            to: 1400,
            decay: 0.025,
            volume: 0.12,
            attack: 0.002,
        }),
    chime,
    confirm: (ctx, out) => {
        tone(ctx, out, { from: 783.99, decay: 0.18, volume: 0.2 });
        tone(ctx, out, { from: 1174.66, start: 0.09, decay: 0.4, volume: 0.2 });
    },
    fanfare: (ctx, out) => {
        chime(ctx, out);
        [1046.5, 1318.51, 1567.98].forEach((freq) =>
            tone(ctx, out, {
                type: 'triangle',
                from: freq,
                start: 0.34,
                decay: 0.8,
                volume: 0.09,
            }),
        );
    },
    bonk,
    error: bonk,
    whoosh,
    open: (ctx, out) => {
        tone(ctx, out, { from: 420, to: 760, decay: 0.1, volume: 0.18 });
        hiss(ctx, out, {
            duration: 0.12,
            volume: 0.06,
            filter: 'bandpass',
            from: 900,
            to: 1800,
        });
    },
    close: (ctx, out) => {
        tone(ctx, out, { from: 700, to: 380, decay: 0.1, volume: 0.18 });
        hiss(ctx, out, {
            duration: 0.12,
            volume: 0.06,
            filter: 'bandpass',
            from: 1800,
            to: 900,
        });
    },
    sparkle,
    discover: sparkle,
    hint: (ctx, out) => {
        tone(ctx, out, { from: 1318.51, decay: 0.25, volume: 0.12 });
        tone(ctx, out, { from: 1760, start: 0.1, decay: 0.35, volume: 0.1 });
    },
    hatch,
    hop,
    hop2: hop,
};

function playSynth(name: SfxName): void {
    const ctx = audioContext();

    if (!ctx || !synthBus) {
        return;
    }

    recipes[name](ctx, synthBus);
}

// ---------- public API ----------

/** Plays a sound effect if sound is on. Safe to call anywhere (no-op on SSR). */
export function play(name: SfxName, options: PlayOptions = {}): void {
    if (
        !enabled.value ||
        typeof window === 'undefined' ||
        !SOUNDS[name] ||
        !gestureSeen()
    ) {
        return;
    }

    if (debounced(name)) {
        return;
    }

    try {
        const ctx = audioContext();

        if (!ctx) {
            if (noContext) {
                playElement(name, options);
            }

            return;
        }

        // Still waking up (resume() was just asked): this one is skipped.
        if (ctx.state !== 'running') {
            return;
        }

        const slot = load(name);

        if (slot.status === 'ready') {
            playBuffer(ctx, name, slot.buffer, options);
        } else if (slot.status === 'failed') {
            playSynth(name);
        } else {
            // First use: play it if it arrives quickly, otherwise drop it
            // (a late sound feels like a glitch).
            const asked = now();
            void slot.promise.then(() => {
                const ready = slots.get(name);

                if (now() - asked > LATE_MS || !enabled.value) {
                    return;
                }

                if (ready?.status === 'ready') {
                    playBuffer(ctx, name, ready.buffer, options);
                } else {
                    playSynth(name);
                }
            });
        }
    } catch {
        // Audio must never break the game.
    }
}

let hopTurn = 0;
let hopWindowStart = 0;
let hopsInWindow = 0;

/**
 * A landing thump: alternates 'hop' and 'hop2' and is rate-limited (at most
 * one every 110 ms and 4 per second), so a whole cast landing never saturates.
 */
export function playLanding(options: PlayOptions = {}): void {
    const t = now();

    if (t - hopWindowStart > 1000) {
        hopWindowStart = t;
        hopsInWindow = 0;
    }

    if (hopsInWindow >= 4) {
        return;
    }

    const name: SfxName = hopTurn % 2 === 0 ? 'hop' : 'hop2';
    const last = Math.max(
        lastPlayed.get('hop') ?? -Infinity,
        lastPlayed.get('hop2') ?? -Infinity,
    );

    if (t - last < 110) {
        return;
    }

    hopTurn += 1;
    hopsInWindow += 1;
    // Later hops in a burst are a little softer.
    play(name, {
        ...options,
        volume: (options.volume ?? 1) * (1 - (hopsInWindow - 1) * 0.12),
    });
}

export type SoundControls = {
    enabled: Ref<boolean>;
    toggle: () => void;
    setEnabled: (on: boolean) => void;
};

/** Shared sound switch (same state for every component). */
export function useSound(): SoundControls {
    const setEnabled = (on: boolean): void => {
        enabled.value = on;
        writePreference(on);

        if (on) {
            preloadSfx();
            play('click');
        }
    };

    return {
        enabled,
        toggle: () => setEnabled(!enabled.value),
        setEnabled,
    };
}

// Warm the context and the samples on the first gesture (browsers only allow
// audio to start from one), so the first real effect is not late.
if (typeof window !== 'undefined') {
    const warm = (): void => {
        window.removeEventListener('pointerdown', warm, true);
        window.removeEventListener('keydown', warm, true);
        gestured = true;
        preloadSfx();
    };

    window.addEventListener('pointerdown', warm, {
        capture: true,
        passive: true,
    });
    window.addEventListener('keydown', warm, { capture: true });
}
