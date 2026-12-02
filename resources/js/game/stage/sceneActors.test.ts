import { describe, expect, it } from 'vite-plus/test';
import {
    castSpotsOnScreen,
    idleSpotsOnScreen,
    NAME_LIFT,
    nameLifts,
} from './sceneActors';

describe('castSpotsOnScreen', () => {
    it('keeps the nursery nest band free', () => {
        const reserve = 230;
        const spots = castSpotsOnScreen('criadero', 1366, 180, 68, 8, reserve);

        expect(spots).toHaveLength(8);
        spots.forEach((spot) =>
            expect(spot.x - 68 / 2).toBeGreaterThanOrEqual(reserve - 8),
        );
    });
});

describe('idleSpotsOnScreen', () => {
    it('never puts a resting dragon on the nest (phone)', () => {
        const reserve = 142;
        const spots = idleSpotsOnScreen('criadero', 390, 120, 56, reserve);

        expect(spots.length).toBeGreaterThanOrEqual(2);
        spots.forEach((x) => expect(x).toBeGreaterThanOrEqual(reserve));
    });
});

describe('nameLifts', () => {
    it('raises every other balloon when neighbours are too close', () => {
        expect(
            nameLifts(['Borrasca', 'Chispita', 'Mica'], [100, 150, 200]),
        ).toEqual([0, NAME_LIFT, 0]);
    });

    it('leaves far apart balloons on one line', () => {
        expect(nameLifts(['Mica', 'Copo'], [100, 400])).toEqual([0, 0]);
    });

    it('ignores dragons without a balloon', () => {
        expect(nameLifts([null, 'Copo'], [100, 110])).toEqual([0, 0]);
    });
});
