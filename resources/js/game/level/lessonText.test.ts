import { describe, expect, it } from 'vite-plus/test';
import {
    isLessonExample,
    newColumnFrom,
    newColumnHow,
    normalizeSql,
    taskSegments,
} from './lessonText';

const lesson = {
    title: 'Cuentas',
    text: 'Multiplica con `*`.',
    example: 'SELECT nombre, edad_meses / 12.0 AS edad_anios FROM dragones;',
};

describe('isLessonExample', () => {
    it('ignores spacing, case and the final semicolon', () => {
        expect(
            isLessonExample(
                'select nombre,  edad_meses / 12.0 as edad_anios\nfrom dragones',
                lesson,
            ),
        ).toBe(true);
        expect(normalizeSql('  SELECT 1 ;  \n')).toBe('select 1');
    });

    it('is false for other queries or without a lesson', () => {
        expect(isLessonExample('SELECT nombre FROM dragones', lesson)).toBe(
            false,
        );
        expect(isLessonExample(lesson.example, null)).toBe(false);
    });
});

describe('taskSegments', () => {
    it('marks the code that names a new column', () => {
        const segments = taskSegments(
            'Muestra el `nombre` y una columna `peso_g` (`peso_kg` × 1000).',
            [{ name: 'peso_g', from: 'peso_kg × 1000', how: 'AS' }],
        );

        expect(segments.filter((s) => s.kind !== 'text')).toEqual([
            { kind: 'code', value: 'nombre' },
            { kind: 'new-column', value: 'peso_g' },
            { kind: 'code', value: 'peso_kg' },
        ]);
    });

    it('leaves the task as is without new columns', () => {
        expect(taskSegments('Usa `nombre`.', [])).toEqual([
            { kind: 'text', value: 'Usa ' },
            { kind: 'code', value: 'nombre' },
            { kind: 'text', value: '.' },
        ]);
    });
});

describe('newColumnHow', () => {
    it('names the tool that creates the column', () => {
        expect(newColumnHow({ name: 'a', from: 'x', how: 'AS' })).toBe(
            'la creas tú con AS',
        );
        expect(newColumnHow({ name: 'a', from: 'x', how: 'COALESCE' })).toBe(
            'la creas tú con COALESCE y AS',
        );
    });
});

describe('newColumnFrom', () => {
    it('gives the formula in real SQL, never with ×', () => {
        expect(
            newColumnFrom({
                name: 'peso_g',
                from: 'peso_kg × 1000',
                how: 'AS',
            }),
        ).toBe('peso_kg * 1000');
        expect(
            newColumnFrom({
                name: 'cartel',
                from: "COALESCE(apodo, 'sin apodo')",
                how: 'COALESCE',
            }),
        ).toBe("COALESCE(apodo, 'sin apodo')");
    });
});
