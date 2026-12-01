// Element badges of the bestiary (colours are the --el-* tokens in game.css).

import type { DragonElement } from '../types';

export const ELEMENT_LABELS: Readonly<Record<DragonElement, string>> = {
    fuego: 'Fuego',
    agua: 'Agua',
    planta: 'Planta',
    tormenta: 'Tormenta',
    roca: 'Roca',
    hielo: 'Hielo',
    sombra: 'Sombra',
    viento: 'Viento',
};

/** Soft background of each polaroid photo (a light wash of the element). */
export const ELEMENT_WASH: Readonly<Record<DragonElement, string>> = {
    fuego: '#ffe1cc',
    agua: '#d4f4f2',
    planta: '#e4f5d2',
    tormenta: '#e6e0ff',
    roca: '#f1e4d0',
    hielo: '#e6f7fd',
    sombra: '#e2d8f2',
    viento: '#ddf6ee',
};

/** Text colour that reads on each badge colour. */
export const ELEMENT_INK: Readonly<Record<DragonElement, string>> = {
    fuego: '#2b2540',
    agua: '#2b2540',
    planta: '#2b2540',
    tormenta: '#2b2540',
    roca: '#2b2540',
    hielo: '#2b2540',
    sombra: '#ffffff',
    viento: '#2b2540',
};

export function isDragonElement(value: string): value is DragonElement {
    return value in ELEMENT_LABELS;
}

export function elementLabel(value: string): string {
    return isDragonElement(value) ? ELEMENT_LABELS[value] : value;
}
