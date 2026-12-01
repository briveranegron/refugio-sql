import type { CharacterState, Mood } from '../types';

/** Elements of the dragon species, plus the guide (Lumo). */
export type DragonElement =
    | 'fuego'
    | 'agua'
    | 'planta'
    | 'tormenta'
    | 'roca'
    | 'hielo'
    | 'sombra'
    | 'viento'
    | 'guia';

/** Display names (Spanish) for every character with art in /public/dragones. */
export const CHARACTER_NAMES: Readonly<Record<string, string>> = {
    lumo: 'Lumo',
    brasilla: 'Brasilla',
    marejo: 'Marejo',
    musgario: 'Musgario',
    nimbo: 'Nimbo',
    geodo: 'Geodo',
    escarcha: 'Escarcha',
    penumbra: 'Penumbra',
    vilano: 'Vilano',
};

/** Element of each character: drives the c-accent animation. */
export const CHARACTER_ELEMENTS: Readonly<Record<string, DragonElement>> = {
    lumo: 'guia',
    brasilla: 'fuego',
    marejo: 'agua',
    musgario: 'planta',
    nimbo: 'tormenta',
    geodo: 'roca',
    escarcha: 'hielo',
    penumbra: 'sombra',
    vilano: 'viento',
};

/** Species slugs (every character except the guide), in book order. */
export const SPECIES_SLUGS: readonly string[] = Object.keys(
    CHARACTER_NAMES,
).filter((slug) => slug !== 'lumo');

const SLUG_PATTERN = /^[a-z0-9-]+$/;

export function isSafeSlug(slug: string): boolean {
    return SLUG_PATTERN.test(slug);
}

export function characterName(slug: string): string {
    return CHARACTER_NAMES[slug] ?? slug;
}

export function characterElement(slug: string): DragonElement | null {
    return CHARACTER_ELEMENTS[slug] ?? null;
}

/** Public URL of a character's SVG. Rejects anything that is not a plain slug. */
export function characterSrc(slug: string): string {
    if (!isSafeSlug(slug)) {
        throw new Error(`Invalid character slug: ${slug}`);
    }

    return `/dragones/${slug}.svg`;
}

/** Public URL of a species' egg (classes egg-top / egg-bottom). */
export function eggSrc(slug: string): string {
    if (!isSafeSlug(slug)) {
        throw new Error(`Invalid character slug: ${slug}`);
    }

    return `/dragones/huevos/${slug}.svg`;
}

/** Resting state a character takes after saying a line with the given mood. */
export function moodToState(mood: Mood): CharacterState {
    switch (mood) {
        case 'happy':
            return 'happy';
        case 'worried':
            return 'confused';
        case 'thinking':
            return 'thinking';
        case 'surprised':
            return 'surprised';
        default:
            return 'idle';
    }
}
