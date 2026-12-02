// Species found by an answer whose "¡Nueva especie descubierta!" popup has
// not been shown yet. It lives outside the level page: when the player
// moves on ("Siguiente encargo") before the popup opens, the next level
// (a fresh page component) shows it as soon as it mounts.
import type { SpeciesCard } from '../types';

let waiting: SpeciesCard[] = [];

/** Keeps species for the next level page to announce. */
export function carryDiscoveries(list: SpeciesCard[]): void {
    const known = new Set(waiting.map((species) => species.slug));
    waiting = [...waiting, ...list.filter((s) => !known.has(s.slug))];
}

/** Takes (and forgets) the species still waiting for their popup. */
export function takeDiscoveries(): SpeciesCard[] {
    const list = waiting;
    waiting = [];

    return list;
}
