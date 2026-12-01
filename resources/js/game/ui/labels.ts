import type { LevelStatus, LevelType } from '../types';

export const levelTypeLabel: Record<LevelType, string> = {
    write: 'Escribe',
    predict: 'Predice',
    debug: 'Arregla',
};

export const levelTypeHelp: Record<LevelType, string> = {
    write: 'Escribe una consulta desde cero.',
    predict: 'Primero adivina cuántas filas saldrán; luego compruébalo.',
    debug: 'Esta consulta está rota: arréglala.',
};

export const levelStatusLabel: Record<LevelStatus, string> = {
    locked: 'bloqueado',
    available: 'disponible',
    solved: 'resuelto',
};

/** 'c01-recepcion' → 'recepcion' (LevelProps carries no zone; chapter slugs embed it). */
export function zoneFromChapterSlug(slug: string): string {
    return slug.replace(/^c\d+-/, '');
}
