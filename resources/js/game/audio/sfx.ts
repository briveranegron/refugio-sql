// Synthesised sound effects (WebAudio, no files). Short, soft and warm.
// play('chime') anywhere; useSound() gives the shared on/off switch that the
// top bar shows. The preference is kept in localStorage (best effort).

import { ref } from 'vue';
import type { Ref } from 'vue';

export type SfxName =
    | 'pop'
    | 'chime'
    | 'bonk'
    | 'click'
    | 'whoosh'
    | 'sparkle'
    | 'hatch';

const STORAGE_KEY = 'refugio-sql:sound';
const MASTER_VOLUME = 0.55;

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

let context: AudioContext | null = null;
let master: GainNode | null = null;
let noiseBuffer: AudioBuffer | null = null;

function audio(): { ctx: AudioContext; out: GainNode } | null {
    if (typeof window === 'undefined') {
        return null;
    }

    if (!context) {
        const Ctor =
            window.AudioContext ??
            (window as unknown as { webkitAudioContext?: typeof AudioContext })
                .webkitAudioContext;

        if (!Ctor) {
            return null;
        }

        try {
            context = new Ctor();
        } catch {
            return null;
        }

        master = context.createGain();
        master.gain.value = MASTER_VOLUME;

        // A gentle low-pass keeps every effect round and never shrill.
        const soften = context.createBiquadFilter();
        soften.type = 'lowpass';
        soften.frequency.value = 7000;
        master.connect(soften).connect(context.destination);
    }

    if (context.state === 'suspended') {
        void context.resume().catch(() => undefined);
    }

    return master ? { ctx: context, out: master } : null;
}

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

const recipes: Record<SfxName, (ctx: AudioContext, out: AudioNode) => void> = {
    // Dialogue bubble: a quick rising "blup".
    pop(ctx, out) {
        tone(ctx, out, { from: 380, to: 920, decay: 0.09, volume: 0.32 });
        tone(ctx, out, {
            type: 'triangle',
            from: 760,
            to: 1500,
            decay: 0.05,
            volume: 0.06,
        });
    },

    // Buttons: a tiny wooden-free "tik" (soft triangle blip).
    click(ctx, out) {
        tone(ctx, out, {
            type: 'triangle',
            from: 1250,
            to: 700,
            decay: 0.035,
            volume: 0.16,
            attack: 0.002,
        });
    },

    // Correct answer: a bright major arpeggio with a soft bell partial.
    chime(ctx, out) {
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
    },

    // Gentle mistake: a low, rounded "bom-bom" that falls a little.
    bonk(ctx, out) {
        tone(ctx, out, {
            from: 260,
            to: 170,
            decay: 0.16,
            volume: 0.3,
        });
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
    },

    // Page / scene transition: filtered air sweeping up and back down.
    whoosh(ctx, out) {
        hiss(ctx, out, {
            duration: 0.42,
            volume: 0.22,
            filter: 'bandpass',
            from: 380,
            to: 2400,
            q: 0.9,
            attack: 0.12,
        });
    },

    // Discovery: a cascade of high pentatonic twinkles.
    sparkle(ctx, out) {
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
    },

    // Egg hatching: two little shell cracks and a happy rising "pip".
    hatch(ctx, out) {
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
    },
};

/** Plays a sound effect if sound is on. Safe to call anywhere (no-op on SSR). */
export function play(name: SfxName): void {
    if (!enabled.value) {
        return;
    }

    const node = audio();

    if (!node) {
        return;
    }

    try {
        recipes[name](node.ctx, node.out);
    } catch {
        // Audio must never break the game.
    }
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
            play('click');
        }
    };

    return {
        enabled,
        toggle: () => setEnabled(!enabled.value),
        setEnabled,
    };
}
