// Typed helper for pages to configure GameLayout's top bar (Inertia 3 layout
// props). Call it in the page's <script setup>; Inertia resets layout props
// on every new page visit.
//
//   setGameChrome({ title: 'Primer vistazo', kicker: 'El criadero · 1', backHref: mapUrl });

import { setLayoutProps } from '@inertiajs/vue3';

export type GameChrome = {
    /** Text on the hanging paper tag. */
    title?: string;
    /** Small handwritten line above the title. */
    kicker?: string;
    /** Shows the square "back" button instead of the logo. */
    backHref?: string | null;
    backLabel?: string;
    tagColor?: 'paper' | 'lantern' | 'mist' | 'leaf';
    /** Rank + XP in the bar (false where the page already shows them). */
    progress?: boolean;
};

export function setGameChrome(chrome: GameChrome): void {
    setLayoutProps({ ...chrome });
}
