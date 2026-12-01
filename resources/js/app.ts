import { createInertiaApp } from '@inertiajs/vue3';
import { initializeTheme } from '@/composables/useAppearance';
import AppLayout from '@/layouts/AppLayout.vue';
import AuthLayout from '@/layouts/AuthLayout.vue';
import GameLayout from '@/layouts/GameLayout.vue';
import SettingsLayout from '@/layouts/settings/Layout.vue';
import { initializeFlashToast } from '@/lib/flashToast';

const appName = import.meta.env.VITE_APP_NAME || 'Refugio SQL';

void createInertiaApp({
    title: (title) => (title ? `${title} - ${appName}` : appName),
    layout: (name) => {
        switch (true) {
            // Full-screen valley cover: transparent bar with sound + sign in.
            case name === 'Welcome':
                return [GameLayout, { variant: 'cover' }];
            // Map, level, manual, bestiary: sky + top bar (setGameChrome()).
            case name.startsWith('play/'):
                return GameLayout;
            case name.startsWith('auth/'):
                return AuthLayout;
            case name.startsWith('settings/'):
                return [AppLayout, SettingsLayout];
            default:
                return AppLayout;
        }
    },
    withApp: (app) => {
        app.directive('focus', {
            mounted: (el: HTMLElement, shouldFocus) => {
                if (shouldFocus.value !== false) {
                    el.focus();
                }
            },
        });
    },
    progress: {
        color: '#ffc65a',
    },
});

// Light / dark mode for the account pages (the game always uses its own
// dusk palette and ignores it)...
initializeTheme();

// This will listen for flash toast data from the server...
initializeFlashToast();
