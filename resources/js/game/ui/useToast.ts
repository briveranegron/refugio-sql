// Shared toast queue. GameLayout mounts <Toast /> once; any component calls
// useToast().push(...) or .discover(species) for "¡Nueva especie descubierta!".

import { readonly, ref } from 'vue';
import type { DeepReadonly, Ref } from 'vue';
import { play } from '../audio/sfx';
import type { SfxName } from '../audio/sfx';

export type ToastKind = 'info' | 'success' | 'error' | 'discovery';

export type ToastOptions = {
    kind?: ToastKind;
    title: string;
    /** May contain `code` in backticks. */
    text?: string;
    /** Icon name from public/ui. */
    icon?: string;
    /** Picture (e.g. a dragon portrait) for discovery toasts. */
    image?: string;
    imageAlt?: string;
    /** ms before it hides itself; 0 keeps it until closed. */
    duration?: number;
    /** Sound to play when shown (false = silent). */
    sound?: SfxName | false;
};

export type ToastItem = Required<Pick<ToastOptions, 'kind' | 'title'>> &
    Omit<ToastOptions, 'kind' | 'title'> & { id: number };

/** Minimal species shape accepted by discover() (SpeciesCard fits). */
export type DiscoveredSpecies = {
    name: string;
    image: string;
    element?: string;
};

const MAX_VISIBLE = 4;

const DEFAULTS: Record<
    ToastKind,
    { duration: number; sound: SfxName | false }
> = {
    info: { duration: 4000, sound: false },
    success: { duration: 4000, sound: false },
    error: { duration: 6000, sound: false },
    discovery: { duration: 7000, sound: 'sparkle' },
};

const toasts = ref<ToastItem[]>([]);
const timers = new Map<
    number,
    { handle: number; endsAt: number; left: number }
>();
let nextId = 1;

function schedule(id: number, ms: number): void {
    if (ms <= 0 || typeof window === 'undefined') {
        return;
    }

    const handle = window.setTimeout(() => dismiss(id), ms);
    timers.set(id, { handle, endsAt: Date.now() + ms, left: ms });
}

function dismiss(id: number): void {
    const timer = timers.get(id);

    if (timer) {
        window.clearTimeout(timer.handle);
        timers.delete(id);
    }

    toasts.value = toasts.value.filter((toast) => toast.id !== id);
}

function push(options: ToastOptions): number {
    const kind = options.kind ?? 'info';
    const id = nextId++;
    const duration = options.duration ?? DEFAULTS[kind].duration;
    const sound = options.sound ?? DEFAULTS[kind].sound;

    toasts.value = [...toasts.value, { ...options, kind, id, duration }];

    while (toasts.value.length > MAX_VISIBLE) {
        dismiss(toasts.value[0].id);
    }

    schedule(id, duration);

    if (sound) {
        play(sound);
    }

    return id;
}

/** Freezes the countdown while the pointer or focus is on a toast. */
function pause(id: number): void {
    const timer = timers.get(id);

    if (timer) {
        window.clearTimeout(timer.handle);
        timer.left = Math.max(800, timer.endsAt - Date.now());
    }
}

function resume(id: number): void {
    const timer = timers.get(id);

    if (timer) {
        timers.delete(id);
        schedule(id, timer.left);
    }
}

function discover(species: DiscoveredSpecies): number {
    return push({
        kind: 'discovery',
        title: '¡Nueva especie descubierta!',
        text: `${species.name} ya está en tu bestiario.`,
        image: species.image,
        imageAlt: species.name,
    });
}

function clear(): void {
    [...toasts.value].forEach((toast) => dismiss(toast.id));
}

export type ToastApi = {
    toasts: DeepReadonly<Ref<ToastItem[]>>;
    push: (options: ToastOptions) => number;
    discover: (species: DiscoveredSpecies) => number;
    dismiss: (id: number) => void;
    pause: (id: number) => void;
    resume: (id: number) => void;
    clear: () => void;
};

export function useToast(): ToastApi {
    return {
        toasts: readonly(toasts),
        push,
        discover,
        dismiss,
        pause,
        resume,
        clear,
    };
}
