import { describe, expect, it } from 'vite-plus/test';
import { parsePrediction, rowsWord } from './levelText';

describe('parsePrediction', () => {
    // v-model.number on <input type="number"> hands over a number, not a string:
    // the old card called .trim() on it and the predict level could not start.
    it('accepts the number a number input gives', () => {
        expect(parsePrediction(12)).toBe(12);
        expect(parsePrediction(0)).toBe(0);
    });

    it('accepts digits typed as text', () => {
        expect(parsePrediction(' 7 ')).toBe(7);
    });

    it('rejects an empty field', () => {
        expect(parsePrediction('')).toBeNull();
        expect(parsePrediction(null)).toBeNull();
        expect(parsePrediction(undefined)).toBeNull();
    });

    it('rejects negatives, decimals and words', () => {
        expect(parsePrediction(-1)).toBeNull();
        expect(parsePrediction(2.5)).toBeNull();
        expect(parsePrediction('doce')).toBeNull();
    });
});

describe('rowsWord', () => {
    it('agrees in number', () => {
        expect(rowsWord(1)).toBe('1 fila');
        expect(rowsWord(3)).toBe('3 filas');
    });
});
