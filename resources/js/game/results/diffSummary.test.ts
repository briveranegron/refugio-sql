import { describe, expect, it } from 'vite-plus/test';
import type { ResultDiff } from '../types';
import { columnsHeadline, describeDiff, diffHeadline } from './diffSummary';

const base: ResultDiff = {
    columns: ['nombre', 'especie'],
    expectedColumns: ['nombre', 'especie'],
    missing: [],
    extra: [
        ['Pistacho', 'musgario'],
        ['Trébol', 'musgario'],
    ],
};

describe('diffHeadline', () => {
    it('says the rows do not match when some are missing and some extra', () => {
        expect(diffHeadline({ ...base, missingCount: 4, extraCount: 2 })).toBe(
            'Las filas no coinciden: unas faltan y otras sobran.',
        );
    });

    it('leaves the server message alone for a one-sided diff', () => {
        expect(diffHeadline({ ...base, missingCount: 0, extraCount: 2 })).toBe(
            null,
        );
    });
});

describe('describeDiff', () => {
    it('puts both counters on one line', () => {
        expect(
            describeDiff({ ...base, missingCount: 4, extraCount: 2 }),
        ).toEqual(['Filas: 4 faltan · 2 sobran.']);
    });

    it('keeps the plain sentence for one side', () => {
        expect(
            describeDiff({
                ...base,
                missingCount: 1,
                extra: [],
                extraCount: 0,
            }),
        ).toEqual(['Te falta 1 fila.']);
    });
});

describe('columnsHeadline', () => {
    const columnsDiff: ResultDiff = {
        columns: ['nombre'],
        expectedColumns: ['nombre', 'especie', 'nido'],
        missing: [],
        extra: [],
        missingCount: 0,
        extraCount: 0,
    };

    it('names the expected columns in one sentence', () => {
        expect(columnsHeadline(columnsDiff)).toBe(
            'Faltan columnas: esperábamos `nombre`, `especie`, `nido`.',
        );
    });

    it('is null when the columns match', () => {
        expect(columnsHeadline(base)).toBe(null);
    });

    it('lets the verdict drop the repeated columns sentence', () => {
        expect(describeDiff(columnsDiff, { skipColumns: true })).toEqual([]);
        expect(describeDiff(columnsDiff)).toHaveLength(1);
    });
});
