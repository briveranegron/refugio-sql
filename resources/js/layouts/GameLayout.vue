<script setup lang="ts">
import { Link, router, usePage } from '@inertiajs/vue3';
import { LogOut, Map as MapIcon } from '@lucide/vue';
import { computed, watch } from 'vue';
import type { PlayerSummary } from '@/game/types';
import { currentPlayer } from '@/game/ui/playerStore';
import RefugioMark from '@/game/ui/RefugioMark.vue';
import { mapUrl } from '@/game/ui/urls';
import XpBadge from '@/game/ui/XpBadge.vue';
import { home, login, logout, register } from '@/routes';

const page = usePage();

const user = computed(
    () => (page.props.auth as { user?: { name: string } | null }).user ?? null,
);

watch(
    () => page.props.player as PlayerSummary | undefined,
    (player) => {
        currentPlayer.value = player ?? null;
    },
    { immediate: true },
);

const onMap = computed(() => page.url.split('?')[0] === mapUrl);
</script>

<template>
    <div class="rf-game flex min-h-dvh flex-col">
        <a
            href="#contenido"
            class="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-rf-surface focus:px-3 focus:py-2"
        >
            Saltar al contenido
        </a>

        <header
            class="sticky top-0 z-40 border-b-2 border-rf-line bg-rf-bg/90 backdrop-blur"
        >
            <nav
                class="mx-auto flex h-14 max-w-7xl items-center gap-2 px-3 sm:gap-4 sm:px-6"
                aria-label="Navegación del juego"
            >
                <Link
                    :href="home()"
                    class="flex items-center gap-2 rounded-lg font-display text-xl font-bold"
                >
                    <RefugioMark :size="30" />
                    <span class="sr-only sm:not-sr-only">Refugio SQL</span>
                </Link>

                <Link
                    :href="mapUrl"
                    class="ml-1 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold hover:bg-rf-surface-2"
                    :aria-current="onMap ? 'page' : undefined"
                    :class="{ 'bg-rf-surface-2': onMap }"
                >
                    <MapIcon class="size-4" aria-hidden="true" />
                    Mapa
                </Link>

                <div class="ml-auto flex items-center gap-2 sm:gap-3">
                    <XpBadge v-if="currentPlayer" :xp="currentPlayer.xp" />

                    <template v-if="user">
                        <span
                            class="hidden max-w-32 truncate text-sm text-rf-ink-soft md:inline"
                        >
                            {{ user.name }}
                        </span>
                        <Link
                            :href="logout()"
                            as="button"
                            class="inline-flex items-center gap-1 rounded-full px-2 py-1.5 text-sm hover:bg-rf-surface-2"
                            @click="router.flushAll()"
                        >
                            <LogOut class="size-4" aria-hidden="true" />
                            <span class="sr-only sm:not-sr-only">Salir</span>
                        </Link>
                    </template>
                    <template v-else>
                        <Link
                            :href="login()"
                            class="rounded-full px-2 py-1.5 text-sm font-semibold hover:bg-rf-surface-2"
                        >
                            Entrar
                        </Link>
                        <Link
                            :href="register()"
                            class="hidden rounded-full border-2 border-rf-ink px-3 py-1 text-sm font-semibold hover:bg-rf-surface-2 sm:inline-block"
                            title="Crea una cuenta para guardar tu progreso en cualquier dispositivo"
                        >
                            Guardar progreso
                        </Link>
                    </template>
                </div>
            </nav>
        </header>

        <main id="contenido" class="flex-1" tabindex="-1">
            <slot />
        </main>
    </div>
</template>
