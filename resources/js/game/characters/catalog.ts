import type { CharacterState, Mood } from '../types';

/** Display names (Spanish) for every character with art in /public/criaturas. */
export const CHARACTER_NAMES: Readonly<Record<string, string>> = {
    lumo: 'Lumo',
    musgolin: 'Musgolín',
    chispurra: 'Chispurra',
    brasetera: 'Brasetera',
    gotalina: 'Gotalina',
    cantillo: 'Cantillo',
    sombrilla: 'Sombrilla',
    plumbrisa: 'Plumbrisa',
    escarchin: 'Escarchín',
};

const SLUG_PATTERN = /^[a-z0-9-]+$/;

export function characterName(slug: string): string {
    return CHARACTER_NAMES[slug] ?? slug;
}

/** Public URL of a character's SVG. Rejects anything that is not a plain slug. */
export function characterSrc(slug: string): string {
    if (!SLUG_PATTERN.test(slug)) {
        throw new Error(`Invalid character slug: ${slug}`);
    }

    return `/criaturas/${slug}.svg`;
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
