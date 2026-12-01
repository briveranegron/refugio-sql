// Player-facing texts (Spanish) for the execution visualizer.

import type { UnsupportedReason } from './parseSelect';
import type { UnavailableReason } from './trace';

export const UNAVAILABLE_TITLE =
    'Visualización no disponible para esta consulta';

export const NULL_NOTE =
    'NULL no es igual a nada: la condición queda DESCONOCIDA y la fila no pasa.';

const UNSUPPORTED: Record<UnsupportedReason, string> = {
    empty: 'Escribe una consulta y ejecútala para ver cómo la procesa la base de datos.',
    syntax: 'No se pudo leer la consulta. Revísala y vuelve a ejecutarla.',
    not_select: 'El visualizador solo muestra consultas SELECT.',
    multiple_statements: 'El visualizador muestra una sola consulta cada vez.',
    cte: 'Las consultas con WITH todavía no se pueden visualizar paso a paso.',
    compound:
        'Las consultas con UNION, INTERSECT o EXCEPT todavía no se pueden visualizar paso a paso.',
    subquery: 'Las subconsultas todavía no se pueden visualizar paso a paso.',
    join: 'Las consultas con JOIN todavía no se pueden visualizar paso a paso.',
    multiple_tables: 'Por ahora el visualizador trabaja con una sola tabla.',
    group_by: 'GROUP BY y HAVING todavía no se pueden visualizar paso a paso.',
    aggregate:
        'Las funciones de resumen (COUNT, SUM, AVG, MIN, MAX…) todavía no se pueden visualizar paso a paso.',
    window: 'Las funciones de ventana todavía no se pueden visualizar paso a paso.',
    no_from: 'Esta consulta no lee ninguna tabla: no tiene FROM.',
    limit_expression:
        'LIMIT y OFFSET solo se visualizan cuando llevan números enteros.',
    other: 'Esta forma de consulta todavía no se puede visualizar paso a paso.',
};

const UNAVAILABLE: Record<UnavailableReason, string> = {
    query_error:
        'Tu consulta da un error. Cuando funcione, aquí verás cómo se ejecuta.',
    too_many_rows: 'La tabla tiene demasiadas filas para mostrarlas aquí.',
    derived_error:
        'No se pudo reconstruir la ejecución de esta consulta paso a paso.',
    inconsistent:
        'No se pudo reconstruir la ejecución de esta consulta paso a paso.',
    mismatch:
        'La reconstrucción paso a paso no coincide con el resultado real, así que preferimos no enseñarla.',
};

export function unsupportedMessage(reason: UnsupportedReason): string {
    return UNSUPPORTED[reason];
}

export function unavailableMessage(reason: UnavailableReason): string {
    return UNAVAILABLE[reason];
}

export function plural(n: number, one: string, many: string): string {
    return `${n} ${n === 1 ? one : many}`;
}
